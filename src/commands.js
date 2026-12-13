import { roll, criticalNote, DiceError, ALLOWED_DICE } from './dice.js'

export const PREFIXES = ['!', '/']

const HELP = `🎲 *Bot de RPG — comandos*

*Dados* (${ALLOWED_DICE.map(d => 'd' + d).join(', ')})
• \`!r 2d6+3\` — rola uma expressão (pode ter motivo: \`!r d20+2 ataque\`)
• \`!d20\`, \`!3d6\`, \`!d100\` — atalhos
• \`!r d20+for\` — soma um atributo numérico da sua ficha

*Mestre (GM)*
• \`!mestre\` — mostra quem é o GM
• \`!mestre assumir\` — vira GM (se não houver um, ou se for admin do grupo)
• \`!mestre @jogador\` — passa o posto de GM
• \`!atributo @jogador Força 15, Destreza 12, PV 30\` — define atributos
  (também aceita uma linha por atributo: \`Força: 15\`)
• \`!atributo @jogador PV -5\` — soma/subtrai de um atributo numérico
• \`!rmatributo @jogador Força\` — remove um atributo
• \`!excluir @jogador\` — apaga a ficha do jogador

*Jogadores*
• \`!nome Aragorn\` — define o nome do seu personagem
• \`!ficha\` / \`!ficha @jogador\` — mostra a ficha
• \`!fichas\` — lista os personagens do grupo
• \`!inv\` — mostra seu inventário
• \`!inv add Poção de cura x3\` — adiciona item(ns)
• \`!inv rem Poção de cura x1\` — remove item(ns)
• \`!inv limpar\` — esvazia o inventário

_O GM pode usar \`!nome\` e \`!inv\` marcando um jogador para editar a ficha dele._`

/** Normaliza para comparação: minúsculas, sem acentos, espaços simples. */
export function norm (s) {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

function userTag (jid) {
  return '@' + jid.split('@')[0].split(':')[0]
}

function parseValue (raw) {
  const v = raw.trim()
  return /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v
}

/** "Força 15, Destreza: 12\nPV=30" -> [['Força', '15'], ...] */
export function parseAttributes (text) {
  const out = []
  for (const piece of text.split(/[,;\n]+/)) {
    const p = piece.trim()
    if (!p) continue
    let m = p.match(/^(.+?)\s*[:=]\s*(.+)$/)
    if (!m) m = p.match(/^(.+?)\s+([+-]?\d+(?:\.\d+)?)$/)
    if (!m) return { error: `Não entendi "${p}". Use \`Nome valor\` ou \`Nome: valor\`.` }
    out.push([m[1].trim(), m[2].trim()])
  }
  return { attrs: out }
}

/** "Poção de cura x3" | "3 Poção" | "3x Poção" -> { name, qty } */
export function parseItem (text) {
  let t = text.trim()
  let qty = 1
  let m = t.match(/^(.+?)\s+x?(\d+)$/i)
  if (m) { t = m[1]; qty = parseInt(m[2], 10) } else if ((m = t.match(/^(\d+)\s*x?\s+(.+)$/i))) { qty = parseInt(m[1], 10); t = m[2] }
  return { name: t.trim(), qty }
}

/** Encontra uma chave em um objeto por nome normalizado (exato ou prefixo único com 3+ letras). */
function findKey (obj, name) {
  const n = norm(name)
  const keys = Object.keys(obj)
  const exact = keys.find(k => norm(k) === n)
  if (exact) return exact
  if (n.length < 3) return undefined
  const pref = keys.filter(k => norm(k).startsWith(n))
  return pref.length === 1 ? pref[0] : undefined
}

/** Separa a expressão de dados do motivo: "2d6 + 3 ataque forte" -> ["2d6+3", "ataque forte"] */
function splitRollArgs (args) {
  const words = args.split(/\s+/).filter(Boolean)
  let expr = ''
  let i = 0
  for (; i < words.length; i++) {
    const w = words[i]
    if (i === 0 || /^[+-]/.test(w) || /[+-]$/.test(expr)) expr += w
    else break
  }
  return [expr, words.slice(i).join(' ')]
}

export class RpgBot {
  constructor (storage) {
    this.storage = storage
  }

  /**
   * ctx: { chatId, isGroup, sender, senderAlt, pushName, text, mentions, isAdmin: async () => bool }
   * Retorna { text, mentions } ou null.
   */
  async handle (ctx) {
    const raw = (ctx.text || '').trim()
    const prefix = PREFIXES.find(p => raw.startsWith(p))
    if (!prefix) return null
    const body = raw.slice(prefix.length).trim()
    const [, cmdRaw = '', rest = ''] = body.match(/^(\S+)\s*([\s\S]*)$/) || []
    const cmd = norm(cmdRaw)
    // remove as marcações (@numero) do texto dos argumentos
    const args = rest.replace(/@\d+/g, ' ').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim()
    const mentions = ctx.mentions || []

    try {
      if (/^\d*d(\d+|%)/.test(cmd)) return this.cmdRoll(ctx, (cmd + ' ' + args).trim())

      switch (cmd) {
        case 'ajuda': case 'help': case 'comandos':
          return { text: HELP }
        case 'r': case 'rolar': case 'roll':
          return this.cmdRoll(ctx, args)
      }

      const sheetCommands = ['mestre', 'gm', 'nome', 'ficha', 'fichas', 'atributo', 'atributos', 'attr',
        'rmatributo', 'rmattr', 'excluir', 'inv', 'inventario']
      if (!sheetCommands.includes(cmd)) return null
      if (!ctx.isGroup) return { text: 'As fichas só funcionam dentro de um grupo.' }

      const data = this.storage.get(ctx.chatId)
      this.rememberAlias(ctx, data)

      switch (cmd) {
        case 'mestre': case 'gm': return await this.cmdGm(ctx, data, args, mentions)
        case 'nome': return this.cmdName(ctx, data, args, mentions)
        case 'ficha': return this.cmdSheet(ctx, data, args, mentions)
        case 'fichas': return this.cmdList(ctx, data)
        case 'atributo': case 'atributos': case 'attr': return this.cmdAttr(ctx, data, args, mentions)
        case 'rmatributo': case 'rmattr': return this.cmdRmAttr(ctx, data, args, mentions)
        case 'excluir': return this.cmdDelete(ctx, data, mentions)
        case 'inv': case 'inventario': return this.cmdInv(ctx, data, args, mentions)
      }
    } catch (err) {
      if (err instanceof DiceError || err instanceof UserError) return { text: '⚠️ ' + err.message }
      throw err
    }
    return null
  }

  // ---------- identidade ----------

  rememberAlias (ctx, data) {
    if (ctx.senderAlt && ctx.senderAlt !== ctx.sender && data.aliases[ctx.senderAlt] !== ctx.sender) {
      data.aliases[ctx.senderAlt] = ctx.sender
      this.storage.save(ctx.chatId)
    }
  }

  /** Todos os ids conhecidos de uma pessoa (LID e número de telefone). */
  idsOf (data, id) {
    const ids = new Set([id])
    if (data.aliases[id]) ids.add(data.aliases[id])
    for (const [alt, main] of Object.entries(data.aliases)) if (main === id) ids.add(alt)
    return ids
  }

  sameUser (data, a, b) {
    return !!a && !!b && this.idsOf(data, a).has(b)
  }

  charKey (data, id) {
    for (const k of this.idsOf(data, id)) if (data.characters[k]) return k
    return null
  }

  getOrCreateChar (data, id, pushName) {
    const key = this.charKey(data, id)
    if (key) return data.characters[key]
    data.characters[id] = { name: null, player: pushName || null, attributes: {}, inventory: {} }
    return data.characters[id]
  }

  isGm (ctx, data) {
    return this.sameUser(data, data.gm, ctx.sender)
  }

  requireGm (ctx, data) {
    if (!data.gm) throw new UserError('Este grupo ainda não tem GM. Use `!mestre assumir`.')
    if (!this.isGm(ctx, data)) throw new UserError('Apenas o GM pode fazer isso.')
  }

  /** Alvo do comando: o jogador marcado (apenas GM pode mexer em outros) ou o próprio remetente. */
  target (ctx, data, mentions, { gmOnly = false } = {}) {
    const t = mentions[0]
    if (gmOnly) {
      this.requireGm(ctx, data)
      if (!t) throw new UserError('Marque o jogador. Ex: `@fulano`')
      return t
    }
    if (t && !this.sameUser(data, t, ctx.sender)) {
      if (!this.isGm(ctx, data)) throw new UserError('Você só pode mexer na ficha do seu próprio personagem.')
      return t
    }
    return ctx.sender
  }

  label (data, id) {
    const c = data.characters[this.charKey(data, id)]
    return c?.name ? `*${c.name}* (${userTag(id)})` : userTag(id)
  }

  // ---------- comandos ----------

  cmdRoll (ctx, args) {
    const [expr, reason] = splitRollArgs(args)
    let resolveName
    if (ctx.isGroup) {
      const data = this.storage.get(ctx.chatId)
      const c = data.characters[this.charKey(data, ctx.sender)]
      if (c) {
        resolveName = name => {
          const k = findKey(c.attributes, name)
          return k !== undefined && typeof c.attributes[k] === 'number' ? { name: k, value: c.attributes[k] } : undefined
        }
      }
    }
    const result = roll(expr, { resolveName })
    const who = ctx.isGroup ? this.label(this.storage.get(ctx.chatId), ctx.sender) : (ctx.pushName || 'Você')
    const lines = [`🎲 ${who} rolou${reason ? ` _${reason}_` : ''}`]
    lines.push(result.parts.length === 1 && result.parts[0].count === 1
      ? `${result.text.replace(/\[.*\]/, '')} → *${result.total}*`
      : `${result.text} = *${result.total}*`)
    return { text: lines.join('\n') + criticalNote(result), mentions: [ctx.sender] }
  }

  async cmdGm (ctx, data, args, mentions) {
    const sub = norm(args)
    if (mentions.length) {
      if (!this.isGm(ctx, data) && !(await ctx.isAdmin())) throw new UserError('Apenas o GM atual ou um admin do grupo pode definir o GM.')
      data.gm = mentions[0]
      this.storage.save(ctx.chatId)
      return { text: `👑 ${userTag(data.gm)} agora é o GM do grupo!`, mentions: [data.gm] }
    }
    if (sub === 'assumir') {
      if (this.isGm(ctx, data)) return { text: 'Você já é o GM.' }
      if (data.gm && !(await ctx.isAdmin())) throw new UserError(`O GM atual é ${userTag(data.gm)}. Só um admin do grupo pode assumir no lugar dele.`)
      data.gm = ctx.sender
      this.storage.save(ctx.chatId)
      return { text: `👑 ${userTag(ctx.sender)} agora é o GM do grupo!`, mentions: [ctx.sender] }
    }
    if (sub === 'sair') {
      this.requireGm(ctx, data)
      data.gm = null
      this.storage.save(ctx.chatId)
      return { text: 'O grupo está sem GM. Use `!mestre assumir` para assumir.' }
    }
    if (!data.gm) return { text: 'Este grupo ainda não tem GM. Use `!mestre assumir`.' }
    return { text: `👑 O GM do grupo é ${userTag(data.gm)}.`, mentions: [data.gm] }
  }

  cmdName (ctx, data, args, mentions) {
    const id = this.target(ctx, data, mentions)
    const name = args.replace(/\n/g, ' ').trim()
    if (!name) throw new UserError('Informe o nome. Ex: `!nome Aragorn`')
    if (name.length > 60) throw new UserError('Nome muito longo (máx. 60 caracteres).')
    const c = this.getOrCreateChar(data, id, id === ctx.sender ? ctx.pushName : null)
    c.name = name
    this.storage.save(ctx.chatId)
    return { text: `✅ Personagem de ${userTag(id)} agora se chama *${name}*.`, mentions: [id] }
  }

  cmdSheet (ctx, data, args, mentions) {
    // GM enviando a ficha completa: "!ficha @jogador\nForça: 15\n..."
    if (args && mentions.length) return this.cmdAttr(ctx, data, args, mentions)
    const id = mentions[0] || ctx.sender
    const key = this.charKey(data, id)
    if (!key) {
      return {
        text: id === ctx.sender
          ? 'Você ainda não tem ficha. Use `!nome <nome do personagem>` para criar.'
          : `${userTag(id)} ainda não tem ficha.`,
        mentions: [id]
      }
    }
    return { text: this.formatSheet(data, key), mentions: [key] }
  }

  formatSheet (data, key) {
    const c = data.characters[key]
    const lines = [`📜 *${c.name || 'Personagem sem nome'}*`, `Jogador: ${userTag(key)}`, '']
    const attrs = Object.entries(c.attributes)
    lines.push('*Atributos*')
    lines.push(attrs.length ? attrs.map(([k, v]) => `• ${k}: ${v}`).join('\n') : '_nenhum (o GM define com `!atributo`)_')
    lines.push('')
    lines.push('*Inventário*')
    lines.push(this.formatInv(c))
    return lines.join('\n')
  }

  formatInv (c) {
    const items = Object.entries(c.inventory)
    return items.length ? items.map(([k, q]) => `• ${k}${q > 1 ? ` x${q}` : ''}`).join('\n') : '_vazio_'
  }

  cmdList (ctx, data) {
    const keys = Object.keys(data.characters)
    const gm = data.gm ? `👑 GM: ${userTag(data.gm)}\n\n` : ''
    if (!keys.length) return { text: gm + 'Nenhum personagem criado ainda. Use `!nome <nome>`.', mentions: data.gm ? [data.gm] : [] }
    const lines = keys.map(k => `• *${data.characters[k].name || 'sem nome'}* — ${userTag(k)}`)
    return { text: `${gm}🧙 *Personagens do grupo*\n${lines.join('\n')}`, mentions: [...keys, ...(data.gm ? [data.gm] : [])] }
  }

  cmdAttr (ctx, data, args, mentions) {
    const id = this.target(ctx, data, mentions, { gmOnly: true })
    const { attrs, error } = parseAttributes(args)
    if (error) throw new UserError(error)
    if (!attrs.length) throw new UserError('Informe os atributos. Ex: `!atributo @fulano Força 15, Destreza 12`')
    const c = this.getOrCreateChar(data, id)
    const changes = []
    for (const [name, raw] of attrs) {
      const existing = findKey(c.attributes, name)
      if (/^[+-]\d+(\.\d+)?$/.test(raw) && existing !== undefined && typeof c.attributes[existing] === 'number') {
        const before = c.attributes[existing]
        c.attributes[existing] = before + Number(raw)
        changes.push(`• ${existing}: ${before} → ${c.attributes[existing]}`)
      } else {
        const key = existing ?? name
        c.attributes[key] = parseValue(raw)
        changes.push(`• ${key}: ${c.attributes[key]}`)
      }
    }
    this.storage.save(ctx.chatId)
    return { text: `📝 Ficha de ${this.label(data, id)} atualizada:\n${changes.join('\n')}`, mentions: [id] }
  }

  cmdRmAttr (ctx, data, args, mentions) {
    const id = this.target(ctx, data, mentions, { gmOnly: true })
    const key = this.charKey(data, id)
    const c = key && data.characters[key]
    const names = args.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean)
    if (!names.length) throw new UserError('Informe o atributo. Ex: `!rmatributo @fulano Força`')
    const removed = []
    for (const n of names) {
      const k = c && findKey(c.attributes, n)
      if (k === undefined || !c) throw new UserError(`Atributo "${n}" não encontrado.`)
      delete c.attributes[k]
      removed.push(k)
    }
    this.storage.save(ctx.chatId)
    return { text: `🗑️ Removido de ${this.label(data, id)}: ${removed.join(', ')}`, mentions: [id] }
  }

  cmdDelete (ctx, data, mentions) {
    const id = this.target(ctx, data, mentions, { gmOnly: true })
    const key = this.charKey(data, id)
    if (!key) throw new UserError(`${userTag(id)} não tem ficha.`)
    const name = data.characters[key].name
    delete data.characters[key]
    this.storage.save(ctx.chatId)
    return { text: `🗑️ Ficha${name ? ` de *${name}*` : ''} (${userTag(id)}) excluída.`, mentions: [id] }
  }

  cmdInv (ctx, data, args, mentions) {
    const id = this.target(ctx, data, mentions)
    const [, subRaw = '', itemText = ''] = args.match(/^(\S+)\s*([\s\S]*)$/) || []
    const sub = norm(subRaw)

    if (!sub) {
      const key = this.charKey(data, id)
      if (!key) throw new UserError(`${id === ctx.sender ? 'Você ainda não tem' : userTag(id) + ' não tem'} ficha. Use \`!nome <nome>\`.`)
      const c = data.characters[key]
      return { text: `🎒 *Inventário de ${c.name || userTag(key)}*\n${this.formatInv(c)}`, mentions: [key] }
    }

    const c = this.getOrCreateChar(data, id, id === ctx.sender ? ctx.pushName : null)
    const who = this.label(data, id)

    if (['add', 'adicionar', '+'].includes(sub)) {
      const added = []
      for (const line of itemText.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean)) {
        const { name, qty } = parseItem(line)
        if (!name) continue
        if (qty < 1 || qty > 9999) throw new UserError('Quantidade inválida.')
        const key = findExact(c.inventory, name) ?? name
        c.inventory[key] = (c.inventory[key] || 0) + qty
        added.push(`${key} x${qty}`)
      }
      if (!added.length) throw new UserError('Informe o item. Ex: `!inv add Espada longa` ou `!inv add Poção x3`')
      this.storage.save(ctx.chatId)
      return { text: `🎒 ${who} recebeu: ${added.join(', ')}\n\n${this.formatInv(c)}`, mentions: [id] }
    }

    if (['rem', 'remover', 'usar', 'tirar', '-'].includes(sub)) {
      const removed = []
      for (const line of itemText.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean)) {
        let { name, qty } = parseItem(line)
        let key = findKey(c.inventory, name)
        if (key === undefined) {
          // talvez o número faça parte do nome do item
          key = findKey(c.inventory, line)
          qty = 1
        }
        if (key === undefined) throw new UserError(`Item "${name}" não está no inventário.`)
        const take = Math.min(qty, c.inventory[key])
        c.inventory[key] -= take
        if (c.inventory[key] <= 0) delete c.inventory[key]
        removed.push(`${key} x${take}`)
      }
      if (!removed.length) throw new UserError('Informe o item. Ex: `!inv rem Poção x1`')
      this.storage.save(ctx.chatId)
      return { text: `🎒 ${who} perdeu: ${removed.join(', ')}\n\n${this.formatInv(c)}`, mentions: [id] }
    }

    if (['limpar', 'esvaziar'].includes(sub)) {
      c.inventory = {}
      this.storage.save(ctx.chatId)
      return { text: `🎒 Inventário de ${who} esvaziado.`, mentions: [id] }
    }

    throw new UserError('Use `!inv`, `!inv add <item> [xQtd]`, `!inv rem <item> [xQtd]` ou `!inv limpar`.')
  }
}

function findExact (obj, name) {
  const n = norm(name)
  return Object.keys(obj).find(k => norm(k) === n)
}

export class UserError extends Error {}
