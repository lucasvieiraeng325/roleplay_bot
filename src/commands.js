import { roll, criticalNote, DiceError, ALLOWED_DICE } from './dice.js'
import {
  norm, resolveField, newCharacter, migrate, parseAttrValue, applyResource, validate, attrTotal,
  parseSheet, parseItems, parseItem, formatSheet, formatAttr, formatInventory, historiaLinhas,
  SheetError, TEMPLATE, SOBRE, MIN_HISTORIA_LINHAS, MAX_PONTOS, findGod, effectiveAttr, normalizeGod
} from './sheet.js'
import { DEUSES } from './deuses.js'

export { norm, parseItem }
export const PREFIXES = ['!', '/']

const HELP = `⚡ *BOT DO ACAMPAMENTO MEIO-SANGUE* ⚡
_Todos os comandos começam com_ \`!\` _(ou_ \`/\`_). Onde aparece_ \`@jogador\`_, marque a pessoa no grupo._
┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄

🎲 *DADOS*
_Dados aceitos: ${ALLOWED_DICE.map(d => 'd' + d).join(', ')} (até 100 dados por rolagem)._

› \`!r <dados>\` — rola uma expressão de dados, com números e mais de um tipo de dado.
   Ex.: \`!r 2d6+3\` · \`!r 1d20+1d4-1\`
› \`!r <dados> <motivo>\` — rola e mostra o motivo da rolagem.
   Ex.: \`!r d20+2 ataque com a espada\`
› \`!r d20+<atributo>\` — soma um atributo da sua ficha (com o bônus do deus). Pode escrever sem acento.
   Ex.: \`!r d20+forca\` · \`!r d20+furtividade fugir dos guardas\`
› \`!d20\`, \`!3d6\`, \`!d100\`, \`!d%\` — atalhos para rolar direto.
_Num d20 sozinho, o bot avisa 20 natural (crítico) e 1 natural (falha crítica)._
_Outros nomes:_ \`!rolar\`, \`!roll\`

📜 *FICHA*
› \`!modelo\` — envia o modelo da ficha em branco. Copie, preencha e mande de volta começando com \`!ficha\`.
› \`!ficha\` + ficha preenchida — salva todos os campos de uma vez. Aceita o modelo do grupo e também a ficha que o bot mostra, copiada e editada.
   Ex.: \`!ficha\` _(na linha de baixo)_ \`Nome: Kai\` _(e assim por diante)_
› \`!ficha\` — mostra a sua ficha.
› \`!ficha @jogador\` — mostra a ficha de outro jogador.
› \`!fichas\` — lista todos os personagens do grupo, com o deus de cada um.
› \`!historico\` — mostra as últimas alterações da sua ficha: quem mudou, quando e o comando usado.
   Ex.: \`!historico @jogador\` _(ficha de outro jogador)_
   _Outro nome:_ \`!alteracoes\`

🏛️ *SOBRE O PERSONAGEM*
› \`!nome <nome>\` — nome do personagem. Ex.: \`!nome Kai Monteiro\`
› \`!idade <idade>\` — Ex.: \`!idade 16\`
› \`!nacionalidade <país>\` — Ex.: \`!nacionalidade Brasileira\`
› \`!filiacao <deus>\` — deus pai ou mãe. Se o deus estiver na tabela (\`!deuses\`), o bônus e a habilidade entram sozinhos na ficha. Ex.: \`!filiacao Ares\`
› \`!talento <talento>\` — Ex.: \`!talento Lutador nato\`
› \`!avatar <texto>\` — avatar em texto. Ex.: \`!avatar Tom Holland\`
› \`!avatar\` _(com foto)_ — mande uma foto com a legenda \`!avatar\`, ou responda a uma foto com \`!avatar\`. A foto aparece junto da ficha.
› \`!historia <texto>\` — história do personagem, com no mínimo ${MIN_HISTORIA_LINHAS} linhas: quem era antes do acampamento, como descobriu que era semideus e como chegou ao Acampamento Meio-Sangue.
   Ex.: \`!historia\` _(e o texto nas linhas de baixo)_

⚔️ *ATRIBUTOS E RECURSOS*
_São ${MAX_PONTOS} pontos para distribuir, mais o bônus do deus. Nenhum atributo passa de 5; só o +1 do talento passa disso. A ficha mostra a conta e avisa quando alguma regra é quebrada._

› \`!atributo <atributo> <pontos>\` — pontos distribuídos num atributo. O bônus do deus não precisa ser escrito.
   Ex.: \`!atributo Força 2, Agilidade 3\`
› \`!atributo <atributo> <pontos>+t\` — o \`+t\` soma o +1 do talento.
   Ex.: \`!atributo Armas 1+t\`
› \`!atributo <recurso> <valor>\` — HP, SP, MP e Slots de feitiço (pela fórmula do seu chalé).
   Ex.: \`!atributo HP 25/25, SP 10/10, MP 5/5, Slots 1\`
› \`!atributo <campo> +N\` ou \`-N\` — soma ou subtrai. O HP não passa do máximo e as dracmas não ficam negativas.
   Ex.: \`!atributo HP -5\` · \`!atributo Dracmas +50, Reputação +1\`
› \`!rmatributo <campo>\` — apaga um campo da ficha. Ex.: \`!rmatributo Forja\`
_Atributos:_ Força, Armas, Precisão, Magia, Agilidade, Resistência, Percepção, Inteligência, Persuasão, Furtividade, Medicina, Feitiços, Alquimia, Forja
_Outros nomes:_ \`!atributos\`, \`!attr\`, \`!rmattr\`

🎒 *INVENTÁRIO*
› \`!inv\` — mostra o seu inventário e as suas dracmas.
› \`!inv add <itens>\` — adiciona itens, separados por vírgula. Use \`x3\` para a quantidade.
   Ex.: \`!inv add Ambrosia x3, Espada de bronze celestial\`
› \`!inv rem <item>\` — remove itens. Ex.: \`!inv rem Ambrosia x1\`
› \`!inv limpar\` — esvazia o inventário.
_Outros nomes:_ \`!inventario\` · \`adicionar\` · \`remover\`, \`usar\`, \`tirar\` · \`esvaziar\`

👑 *MESTRE (GM)*
› \`!mestre\` — mostra quem é o GM do grupo.
› \`!mestre assumir\` — um admin do grupo vira o GM.
› \`!mestre @jogador\` — nomeia o GM. Só um admin do grupo ou o GM atual pode usar.
› \`!mestre sair\` — deixa o grupo sem GM.
› \`!desfazer @jogador\` — desfaz a última alteração na ficha do jogador e mostra como ela ficou.
   Ex.: \`!desfazer @jogador 3\` _(desfaz as 3 últimas; veja quais com_ \`!historico @jogador\`_)_
   _Outro nome:_ \`!reverter\`
› \`!deus <deus> <atributo> <bônus>\` — bônus que o deus dá aos filhos.
   Ex.: \`!deus Ares Força 3, Armas 2\`
› \`!deus <deus> Habilidade: <texto>\` — habilidade dada pelo deus. Pode vir na mesma mensagem, na última linha.
   Ex.: \`!deus Ares Habilidade: Fúria de Ares — dobra o dano uma vez por missão\`
› \`!deus <deus>\` — mostra os bônus e a habilidade de um deus. Ex.: \`!deus Ares\`
› \`!deuses\` — mostra a tabela com todos os deuses.
› \`!rmdeus <deus>\` — apaga o bônus de um deus. Ex.: \`!rmdeus Ares\`
› \`!excluir @jogador\` — apaga a ficha do jogador. Também pode ser desfeito com \`!desfazer\`.
_Outro nome:_ \`!gm\`

┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄
_Cada jogador edita a própria ficha. Toda alteração fica no histórico, e o GM pode desfazê-la. Quando um jogador muda atributos, recursos, dracmas ou reputação, o bot avisa o GM. O GM também pode editar a ficha de qualquer jogador marcando-o nos comandos (ex.:_ \`!inv add Escudo @jogador\`_)._
_Outros nomes deste comando:_ \`!help\`, \`!comandos\``

function userTag (jid) {
  return '@' + jid.split('@')[0].split(':')[0]
}

/** "Força 3+2, Destreza: 2\nHP=20/20" -> [['Força', '3+2'], ...] */
export function parseAttributes (text) {
  const out = []
  for (const piece of text.split(/[,;\n]+/)) {
    const p = piece.trim()
    if (!p) continue
    let m = p.match(/^(.+?)\s*[:=]\s*(.*)$/)
    if (!m) m = p.match(/^(.+?)\s+([+-]?\s*\d.*)$/)
    if (!m) return { error: `Não entendi "${p}". Use \`Campo valor\` ou \`Campo: valor\`.` }
    out.push([m[1].trim(), m[2].trim()])
  }
  return { attrs: out }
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

const SOBRE_COMMANDS = Object.fromEntries(SOBRE.map(([key]) => [key, key]))

/** Comandos que mudam fichas: ficam no histórico e o GM pode desfazer. */
const TRACKED = ['nome', 'ficha', 'atributo', 'atributos', 'attr', 'rmatributo', 'rmattr', 'excluir', 'inv',
  'inventario', 'historia', ...Object.keys(SOBRE_COMMANDS)]
const GM_FIELDS = ['atributos', 'recursos', 'dracmas', 'reputacao']
const MAX_HISTORICO = 30
const NO_GM_HINT = 'Um admin do grupo pode assumir com `!mestre assumir` ou nomear alguém com `!mestre @jogador`.'
const TIMEZONE = process.env.TIMEZONE || 'America/Sao_Paulo'

function clone (obj) {
  return JSON.parse(JSON.stringify(obj))
}

function summarizeCommand (text) {
  const first = text.split('\n')[0].trim()
  const lines = text.split('\n').length
  const short = first.length > 60 ? first.slice(0, 57) + '…' : first
  return lines > 1 ? `${short} (+${lines - 1} linhas)` : short
}

function formatDate (ms) {
  return new Date(ms).toLocaleString('pt-BR', { timeZone: TIMEZONE, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export class RpgBot {
  constructor (storage) {
    this.storage = storage
  }

  /**
   * ctx: { chatId, isGroup, sender, senderAlt, pushName, text, mentions, isAdmin: async () => bool,
   *        getImage?: async () => Buffer|null }
   * Retorna { text, mentions, image? } ou null.
   */
  async handle (ctx) {
    const raw = (ctx.text || '').trim()
    const prefix = PREFIXES.find(p => raw.startsWith(p))
    if (!prefix) return null
    const body = raw.slice(prefix.length).trim()
    const [, cmdRaw = '', rest = ''] = body.match(/^(\S+)\s*([\s\S]*)$/) || []
    const cmd = norm(cmdRaw)
    // remove as marcações (@numero) do texto, mantendo as quebras de linha
    const args = rest.replace(/@\d+/g, ' ').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim()
    const mentions = ctx.mentions || []

    try {
      if (/^\d*d(\d+|%)/.test(cmd)) return this.cmdRoll(ctx, (cmd + ' ' + args).trim())

      switch (cmd) {
        case 'ajuda': case 'help': case 'comandos':
          return { text: HELP }
        case 'modelo':
          return { text: '📋 Copie a mensagem abaixo, preencha e envie de volta:' + '\n\n' + TEMPLATE }
        case 'r': case 'rolar': case 'roll':
          return this.cmdRoll(ctx, args)
      }

      const sheetCommands = ['mestre', 'gm', 'fichas', 'deus', 'deuses', 'rmdeus', 'historico', 'alteracoes',
        'desfazer', 'reverter', ...TRACKED]
      if (!sheetCommands.includes(cmd)) return null
      if (!ctx.isGroup) return { text: 'As fichas só funcionam dentro de um grupo.' }

      const data = this.storage.get(ctx.chatId)
      for (const c of Object.values(data.characters)) migrate(c)
      data.deuses ||= {}
      this.rememberAlias(ctx, data)

      if (!TRACKED.includes(cmd)) return await this.dispatch(cmd, ctx, data, rest, args, mentions)

      // comandos que mudam fichas: guarda o estado anterior para o GM poder desfazer
      const before = clone(data.characters)
      let reply
      try {
        reply = await this.dispatch(cmd, ctx, data, rest, args, mentions)
      } catch (err) {
        data.characters = before // não deixa a ficha pela metade se der erro
        throw err
      }
      this.recordChanges(ctx, data, before, raw, reply)
      return reply
    } catch (err) {
      if (err instanceof DiceError || err instanceof UserError || err instanceof SheetError) return { text: '⚠️ ' + err.message }
      throw err
    }
  }

  async dispatch (cmd, ctx, data, rest, args, mentions) {
    {
      switch (cmd) {
        case 'mestre': case 'gm': return await this.cmdGm(ctx, data, args, mentions)
        case 'ficha': return this.cmdSheet(ctx, data, rest, args, mentions)
        case 'fichas': return this.cmdList(ctx, data)
        case 'atributo': case 'atributos': case 'attr': return this.cmdAttr(ctx, data, args, mentions)
        case 'rmatributo': case 'rmattr': return this.cmdRmAttr(ctx, data, args, mentions)
        case 'excluir': return this.cmdDelete(ctx, data, mentions)
        case 'inv': case 'inventario': return this.cmdInv(ctx, data, args, mentions)
        case 'nome': return this.cmdText(ctx, data, 'Nome', args, mentions)
        case 'historia': return this.cmdText(ctx, data, 'História', args, mentions)
        case 'avatar': return await this.cmdAvatar(ctx, data, args, mentions)
        case 'deus': return this.cmdGod(ctx, data, args)
        case 'deuses': return this.cmdGods(data)
        case 'rmdeus': return this.cmdRmGod(ctx, data, args)
        case 'historico': case 'alteracoes': return this.cmdHistory(ctx, data, args, mentions)
        case 'desfazer': case 'reverter': return this.cmdUndo(ctx, data, args, mentions)
        default: return this.cmdText(ctx, data, SOBRE.find(([k]) => k === cmd)[1], args, mentions)
      }
    }
  }

  // ---------- histórico ----------

  /** Registra, para cada ficha que mudou, o estado anterior e quem mudou. */
  recordChanges (ctx, data, before, rawText, reply) {
    const after = data.characters
    data.historico ||= {}
    let changed = false
    let gmFieldsChanged = false
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      const a = before[key]
      const b = after[key]
      if (JSON.stringify(a ?? null) === JSON.stringify(b ?? null)) continue
      changed = true
      const list = (data.historico[key] ||= [])
      list.push({ em: Date.now(), por: ctx.sender, comando: summarizeCommand(rawText), antes: a ?? null })
      if (list.length > MAX_HISTORICO) list.splice(0, list.length - MAX_HISTORICO)
      if (GM_FIELDS.some(f => JSON.stringify(a?.[f] ?? null) !== JSON.stringify(b?.[f] ?? null))) gmFieldsChanged = true
    }
    if (!changed) return
    this.storage.save(ctx.chatId)
    if (reply && gmFieldsChanged && !this.isGm(ctx, data) && data.gm) {
      reply.text += `\n\n↩️ _${userTag(data.gm)}, se precisar, desfaça com \`!desfazer @jogador\`._`
      reply.mentions = [...(reply.mentions || []), data.gm]
    }
  }

  histKey (data, id) {
    for (const k of this.idsOf(data, id)) if (data.historico?.[k]?.length) return k
    return this.charKey(data, id)
  }

  /** !historico [@jogador] */
  cmdHistory (ctx, data, args, mentions) {
    const id = mentions[0] || ctx.sender
    const key = this.histKey(data, id)
    const list = (key && data.historico?.[key]) || []
    if (!list.length) return { text: `📜 Nenhuma alteração registrada na ficha de ${this.label(data, id)}.`, mentions: [id] }
    const shown = list.slice(-10).reverse()
    const lines = shown.map((e, i) => `*${i + 1}.* ${formatDate(e.em)} · ${userTag(e.por)}\n     \`${e.comando}\``)
    const more = list.length > shown.length ? `\n_…e mais ${list.length - shown.length} alterações antigas._` : ''
    return {
      text: `📜 *Alterações na ficha de ${this.label(data, id)}*\n_(da mais recente para a mais antiga)_\n\n${lines.join('\n')}${more}\n\n` +
        `↩️ _O GM desfaz com \`!desfazer @jogador\` (a última) ou \`!desfazer @jogador 3\` (as 3 últimas)._`,
      mentions: [id, ...new Set(shown.map(e => e.por))]
    }
  }

  /** !desfazer @jogador [quantidade]  (GM) */
  cmdUndo (ctx, data, args, mentions) {
    this.requireGm(ctx, data)
    const id = mentions[0] || ctx.sender
    const key = this.histKey(data, id)
    const list = (key && data.historico?.[key]) || []
    if (!list.length) throw new UserError(`Não há alterações para desfazer na ficha de ${userTag(id)}.`)
    const n = args ? parseInt(args, 10) : 1
    if (!Number.isInteger(n) || n < 1) throw new UserError('Use `!desfazer @jogador` ou `!desfazer @jogador 3` (quantidade de alterações).')
    const count = Math.min(n, list.length)
    const target = list[list.length - count]
    const undone = list.splice(list.length - count, count)

    if (target.antes) data.characters[key] = clone(target.antes)
    else delete data.characters[key]
    this.storage.save(ctx.chatId)

    const desc = undone.reverse().map(e => `› \`${e.comando}\` _(${userTag(e.por)})_`).join('\n')
    const head = `↩️ ${count === 1 ? 'Alteração desfeita' : `${count} alterações desfeitas`} na ficha de ${this.label(data, id)}:\n${desc}`
    const c = data.characters[key]
    return {
      text: c ? `${head}\n\n${formatSheet(c, userTag(key), this.godOf(data, c))}` : `${head}\n\n_A ficha voltou a não existir._`,
      mentions: [id, ...new Set(undone.map(e => e.por))],
      image: c?.avatarImage ? this.storage.imagePath(c.avatarImage) : undefined
    }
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
    data.characters[id] = newCharacter(pushName)
    return data.characters[id]
  }

  isGm (ctx, data) {
    return this.sameUser(data, data.gm, ctx.sender)
  }

  requireGm (ctx, data) {
    if (!data.gm) throw new UserError(`Este grupo ainda não tem GM. ${NO_GM_HINT}`)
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

  /** Tabela de bônus do grupo (a padrão de src/deuses.js + as mudanças feitas com !deus). */
  gods (data) {
    const table = { ...DEUSES }
    for (const [name, bonus] of Object.entries(data.deuses || {})) {
      for (const k of Object.keys(table)) if (norm(k) === norm(name)) delete table[k]
      if (bonus) table[name] = bonus
    }
    return table
  }

  godOf (data, c) {
    return findGod(c?.sobre?.filiacao, this.gods(data))
  }

  label (data, id) {
    const c = data.characters[this.charKey(data, id)]
    return c?.name ? `*${c.name}* (${userTag(id)})` : userTag(id)
  }

  // ---------- dados ----------

  cmdRoll (ctx, args) {
    const [expr, reason] = splitRollArgs(args)
    let resolveName
    if (ctx.isGroup) {
      const data = this.storage.get(ctx.chatId)
      const c = data.characters[this.charKey(data, ctx.sender)]
      if (c) {
        migrate(c)
        resolveName = name => {
          const f = resolveField(name, { only: ['atributo'] })
          return f ? { name: f.label, value: attrTotal(effectiveAttr(c, f.key, this.godOf(data, c))) } : undefined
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

  // ---------- mestre ----------

  /**
   * Só um admin do grupo ou o GM atual pode nomear um GM.
   *   !mestre                mostra o GM
   *   !mestre @jogador       nomeia o GM (admin ou GM atual)
   *   !mestre assumir        o próprio admin vira GM
   *   !mestre sair           o GM deixa o posto
   */
  async cmdGm (ctx, data, args, mentions) {
    const sub = norm(args)
    if (mentions.length) {
      if (!this.isGm(ctx, data) && !(await ctx.isAdmin())) throw new UserError('Apenas um admin do grupo ou o GM atual pode definir o GM.')
      if (this.sameUser(data, data.gm, mentions[0])) return { text: `${userTag(mentions[0])} já é o GM.`, mentions: [mentions[0]] }
      data.gm = mentions[0]
      this.storage.save(ctx.chatId)
      return { text: `👑 ${userTag(data.gm)} agora é o GM do grupo!`, mentions: [data.gm] }
    }
    if (sub === 'assumir') {
      if (this.isGm(ctx, data)) return { text: 'Você já é o GM.' }
      if (!(await ctx.isAdmin())) {
        throw new UserError(data.gm
          ? `O GM atual é ${userTag(data.gm)}. Só um admin do grupo pode assumir no lugar dele, ou o GM pode passar o posto com \`!mestre @jogador\`.`
          : 'Só um admin do grupo pode assumir como GM. Peça a um admin para usar `!mestre assumir` ou `!mestre @jogador`.')
      }
      data.gm = ctx.sender
      this.storage.save(ctx.chatId)
      return { text: `👑 ${userTag(ctx.sender)} agora é o GM do grupo!`, mentions: [ctx.sender] }
    }
    if (sub === 'sair') {
      this.requireGm(ctx, data)
      data.gm = null
      this.storage.save(ctx.chatId)
      return { text: `O grupo está sem GM. ${NO_GM_HINT}` }
    }
    if (!data.gm) return { text: `Este grupo ainda não tem GM. ${NO_GM_HINT}` }
    return { text: `👑 O GM do grupo é ${userTag(data.gm)}.`, mentions: [data.gm] }
  }


  // ---------- ficha ----------

  /** Aplica um valor a um campo. Retorna a descrição da mudança. */
  applyField (c, field, value, { append = false, god } = {}) {
    switch (field.kind) {
      case 'nome': {
        const v = value.replace(/\n/g, ' ').trim()
        if (v.length > 60) throw new UserError('Nome muito longo (máx. 60 caracteres).')
        c.name = v || null
        return `Nome: ${v || '—'}`
      }
      case 'sobre': {
        const v = value.replace(/\n/g, ' ').trim()
        if (v.length > 200) throw new UserError(`${field.label} muito longo (máx. 200 caracteres).`)
        if (v) c.sobre[field.key] = v
        else delete c.sobre[field.key]
        return `${field.label}: ${v || '—'}`
      }
      case 'historia': {
        const v = value.trim()
        if (v.length > 4000) throw new UserError('História muito longa (máx. 4000 caracteres).')
        c.historia = v
        return `História: ${historiaLinhas(v)} linhas`
      }
      case 'atributo': {
        const parsed = parseAttrValue(value)
        if (!parsed) return null
        const before = effectiveAttr(c, field.key, god)
        if (parsed.relative !== undefined) {
          const a = { deus: 0, pontos: 0, talento: 0, ...c.atributos[field.key] }
          a.pontos += parsed.relative
          if (a.pontos < 0) throw new UserError(`${field.label} ficaria com pontos negativos.`)
          c.atributos[field.key] = a
        } else {
          c.atributos[field.key] = parsed
        }
        const now = formatAttr(effectiveAttr(c, field.key, god))
        return before ? `${field.label}: ${formatAttr(before)} → ${now}` : `${field.label}: ${now}`
      }
      case 'recurso': {
        if (/^[_\-—–.]*$/.test(value.trim())) return null
        const before = c.recursos[field.key]
        c.recursos[field.key] = applyResource(before, value)
        return before ? `${field.label}: ${before} → ${c.recursos[field.key]}` : `${field.label}: ${c.recursos[field.key]}`
      }
      case 'dracmas': case 'reputacao': {
        const v = value.trim()
        if (!/^[+-]?\s*\d+$/.test(v)) throw new UserError(`${field.label} precisa ser um número (ou +N / -N).`)
        const n = parseInt(v.replace(/\s/g, ''), 10)
        const before = c[field.kind]
        const after = /^[+-]/.test(v) ? before + n : n
        if (field.kind === 'dracmas' && after < 0) throw new UserError(`Dracmas insuficientes (tem ${before}).`)
        c[field.kind] = after
        return before !== after ? `${field.label}: ${before} → ${after}` : `${field.label}: ${after}`
      }
      case 'inventario': {
        if (!append) c.inventory = {}
        for (const { name, qty } of parseItems(value)) {
          if (!name) continue
          const key = Object.keys(c.inventory).find(k => norm(k) === norm(name)) ?? name
          c.inventory[key] = (c.inventory[key] || 0) + qty
        }
        return append ? null : `Inventário: ${Object.keys(c.inventory).length} itens`
      }
    }
    return null
  }

  /** !nome, !idade, !nacionalidade, !filiacao, !talento, !historia */
  cmdText (ctx, data, label, args, mentions) {
    const id = this.target(ctx, data, mentions)
    const field = resolveField(label)
    if (!args) {
      throw new UserError(field.kind === 'historia'
        ? `Escreva a história depois do comando (mínimo de ${MIN_HISTORIA_LINHAS} linhas). Ex:\n!historia\nAntes do acampamento...`
        : `Informe o valor. Ex: \`!${norm(label).split(' ')[0]} ...\``)
    }
    const c = this.getOrCreateChar(data, id, id === ctx.sender ? ctx.pushName : null)
    this.applyField(c, field, args)
    this.storage.save(ctx.chatId)
    if (field.kind === 'historia') {
      const n = historiaLinhas(c.historia)
      const aviso = n < MIN_HISTORIA_LINHAS ? `\n⚠️ _A história tem ${n} linhas; o mínimo é ${MIN_HISTORIA_LINHAS}._` : ''
      return { text: `📜 História de ${this.label(data, id)} salva (${n} linhas).${aviso}`, mentions: [id] }
    }
    return { text: `✅ ${field.label} de ${this.label(data, id)}: *${field.kind === 'nome' ? c.name : c.sobre[field.key]}*`, mentions: [id] }
  }

  async cmdAvatar (ctx, data, args, mentions) {
    const id = this.target(ctx, data, mentions)
    const image = ctx.getImage ? await ctx.getImage() : null
    if (!image && !args) throw new UserError('Envie uma foto com a legenda `!avatar`, responda a uma foto com `!avatar`, ou escreva o avatar em texto: `!avatar Zendaya`.')
    const c = this.getOrCreateChar(data, id, id === ctx.sender ? ctx.pushName : null)
    if (args) this.applyField(c, resolveField('Avatar'), args)
    if (image) c.avatarImage = this.storage.saveImage(ctx.chatId, this.charKey(data, id), image)
    this.storage.save(ctx.chatId)
    return { text: `🖼️ Avatar de ${this.label(data, id)} atualizado${args ? `: *${args}*` : ''}.`, mentions: [id] }
  }

  cmdSheet (ctx, data, rawRest, args, mentions) {
    // ficha colada: "!ficha [@jogador]\nNome: ...\nForça: 3+2\n..."
    if (/[:\n]/.test(args)) return this.cmdPasteSheet(ctx, data, rawRest, mentions)

    const id = mentions[0] || ctx.sender
    const key = this.charKey(data, id)
    if (!key) {
      return {
        text: id === ctx.sender
          ? 'Você ainda não tem ficha. Use `!modelo` para receber o modelo, preencha e envie com `!ficha`.'
          : `${userTag(id)} ainda não tem ficha.`,
        mentions: [id]
      }
    }
    const c = data.characters[key]
    return {
      text: formatSheet(c, userTag(key), this.godOf(data, c)),
      mentions: [key],
      image: c.avatarImage ? this.storage.imagePath(c.avatarImage) : undefined
    }
  }

  cmdPasteSheet (ctx, data, rawRest, mentions) {
    const id = this.target(ctx, data, mentions)
    // usa o texto original (sem remover marcações) para não estragar a história
    const entries = parseSheet(rawRest.replace(/^\s*@\d+\s*/, ''))
    if (!entries.length) throw new UserError('Não encontrei nenhum campo na ficha. Use `!modelo` para ver o formato.')

    const c = this.getOrCreateChar(data, id, id === ctx.sender ? ctx.pushName : null)
    const changed = []
    for (const [field, value, opts] of entries) {
      const r = this.applyField(c, field, value, { ...opts, god: this.godOf(data, c) })
      if (r) changed.push(r)
    }
    this.storage.save(ctx.chatId)

    const notes = []
    const n = historiaLinhas(c.historia)
    if (c.historia && n < MIN_HISTORIA_LINHAS) notes.push(`⚠️ _A história tem ${n} linhas; o mínimo é ${MIN_HISTORIA_LINHAS}._`)
    const key = this.charKey(data, id)
    return {
      text: `📝 Ficha de ${this.label(data, id)} salva (${changed.length} campos).` +
        (notes.length ? '\n' + notes.join('\n') : '') + '\n\n' + formatSheet(c, userTag(key), this.godOf(data, c)),
      mentions: [id],
      image: c.avatarImage ? this.storage.imagePath(c.avatarImage) : undefined
    }
  }

  cmdList (ctx, data) {
    const keys = Object.keys(data.characters)
    const gm = data.gm ? `👑 GM: ${userTag(data.gm)}\n\n` : ''
    if (!keys.length) return { text: gm + 'Nenhum personagem criado ainda. Use `!modelo` para começar.', mentions: data.gm ? [data.gm] : [] }
    const lines = keys.map(k => {
      const c = data.characters[k]
      const fil = c.sobre?.filiacao ? ` _(${c.sobre.filiacao})_` : ''
      return `› *${c.name || 'sem nome'}*${fil} — ${userTag(k)}`
    })
    return { text: `${gm}⚡ *Semideuses do grupo*\n${lines.join('\n')}`, mentions: [...keys, ...(data.gm ? [data.gm] : [])] }
  }

  cmdAttr (ctx, data, args, mentions) {
    const id = this.target(ctx, data, mentions)
    const { attrs, error } = parseAttributes(args)
    if (error) throw new UserError(error)
    if (!attrs.length) throw new UserError('Informe os campos. Ex: `!atributo @fulano Força 3+2, HP 20/20`')
    const c = this.getOrCreateChar(data, id, id === ctx.sender ? ctx.pushName : null)
    const changes = []
    for (const [name, raw] of attrs) {
      const field = resolveField(name)
      if (!field) throw new UserError(`Campo "${name}" não existe na ficha.`)
      const r = this.applyField(c, field, raw, { god: this.godOf(data, c) })
      if (r) changes.push('› ' + r)
    }
    this.storage.save(ctx.chatId)
    const warnings = validate(c, this.godOf(data, c))
    const aviso = warnings.length ? `\n\n⚠️ _Atenção: ${warnings.join('; ')}._` : ''
    return { text: `📝 Ficha de ${this.label(data, id)} atualizada:\n${changes.join('\n')}${aviso}`, mentions: [id] }
  }

  formatGod (name, entry, { full = false } = {}) {
    const g = normalizeGod(entry)
    const items = Object.entries(g.atributos).map(([k, v]) => `${k} +${v}`)
    let out = `› *${name}:* ${items.length ? items.join(', ') : '_sem bônus de atributo_'}`
    if (g.habilidade) out += full ? `\n   ✦ _Habilidade:_ ${g.habilidade}` : '  ✦'
    return out
  }

  /**
   * !deus Ares Força 3, Armas 2           (GM) define os bônus de atributo
   * !deus Ares Habilidade: Fúria de...    (GM) define a habilidade (pode vir junto, no fim)
   * !deus Ares                            mostra
   */
  cmdGod (ctx, data, args) {
    if (!args) return this.cmdGods(data)
    const [, nameRaw, restRaw = ''] = args.match(/^([^\s:,]+)\s*:?\s*([\s\S]*)$/) || []
    const table = this.gods(data)
    const existing = Object.keys(table).find(k => norm(k) === norm(nameRaw))
    if (!restRaw.trim()) {
      if (!existing) throw new UserError(`${nameRaw} ainda não tem bônus definido. O GM define com \`!deus ${nameRaw} Força 3, Armas 2\`.`)
      return { text: `⚡ *Bônus de ${existing}*\n${this.formatGod(existing, table[existing], { full: true })}` }
    }
    this.requireGm(ctx, data)
    const name = existing || nameRaw.charAt(0).toUpperCase() + nameRaw.slice(1)
    const entry = normalizeGod(existing ? table[existing] : null)

    // a habilidade é texto livre (pode ter vírgulas), então vem por último
    let rest = restRaw
    const hab = rest.match(/(?:^|[\n,;])\s*habilidade\s*:\s*([\s\S]*)$/i)
    if (hab) {
      entry.habilidade = hab[1].trim()
      if (entry.habilidade.length > 1000) throw new UserError('Habilidade muito longa (máx. 1000 caracteres).')
      rest = rest.slice(0, hab.index)
    }
    if (rest.trim()) {
      const { attrs, error } = parseAttributes(rest)
      if (error) throw new UserError(error)
      const bonus = {}
      for (const [attr, raw] of attrs) {
        const f = resolveField(attr, { only: ['atributo'] })
        if (!f) throw new UserError(`"${attr}" não é um atributo da ficha.`)
        const v = raw.replace(/^\+/, '').trim()
        if (!/^\d+$/.test(v) || Number(v) > 5) throw new UserError(`Bônus inválido para ${f.label}: "${raw}". Use um número de 0 a 5.`)
        if (Number(v) > 0) bonus[f.key] = Number(v)
      }
      entry.atributos = bonus
    }

    for (const k of Object.keys(data.deuses)) if (norm(k) === norm(name)) delete data.deuses[k]
    data.deuses[name] = entry
    this.storage.save(ctx.chatId)
    const filhos = Object.values(data.characters).filter(c => findGod(c.sobre.filiacao, this.gods(data))?.name === name).map(c => c.name || 'sem nome')
    const aviso = filhos.length ? `\n\nFichas atualizadas: ${filhos.join(', ')}` : ''
    return { text: `⚡ Bônus de *${name}* definido:\n${this.formatGod(name, entry, { full: true })}${aviso}` }
  }

  cmdGods (data) {
    const table = this.gods(data)
    const names = Object.keys(table).sort((a, b) => a.localeCompare(b, 'pt'))
    if (!names.length) return { text: 'Nenhum deus tem bônus definido ainda. O GM define com `!deus Ares Força 3, Armas 2`.' }
    const temHab = names.some(n => normalizeGod(table[n]).habilidade)
    return {
      text: `🏛️ *Bônus dos deuses*\n${names.map(n => this.formatGod(n, table[n])).join('\n')}` +
        (temHab ? '\n\n_✦ = tem habilidade. Veja com `!deus <nome>`._' : '')
    }
  }

  cmdRmGod (ctx, data, args) {
    this.requireGm(ctx, data)
    const name = args.trim()
    if (!name) throw new UserError('Informe o deus. Ex: `!rmdeus Ares`')
    const table = this.gods(data)
    const existing = Object.keys(table).find(k => norm(k) === norm(name))
    if (!existing) throw new UserError(`${name} não está na tabela.`)
    for (const k of Object.keys(data.deuses)) if (norm(k) === norm(existing)) delete data.deuses[k]
    if (Object.keys(DEUSES).some(k => norm(k) === norm(existing))) data.deuses[existing] = null
    this.storage.save(ctx.chatId)
    return { text: `🗑️ Bônus de *${existing}* apagado.` }
  }

  cmdRmAttr (ctx, data, args, mentions) {
    const id = this.target(ctx, data, mentions)
    const key = this.charKey(data, id)
    if (!key) throw new UserError(`${userTag(id)} não tem ficha.`)
    const c = data.characters[key]
    const names = args.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean)
    if (!names.length) throw new UserError('Informe o campo. Ex: `!rmatributo @fulano Força`')
    const removed = []
    for (const n of names) {
      const f = resolveField(n)
      if (!f) throw new UserError(`Campo "${n}" não existe na ficha.`)
      if (f.kind === 'atributo') delete c.atributos[f.key]
      else if (f.kind === 'recurso') delete c.recursos[f.key]
      else if (f.kind === 'sobre') { delete c.sobre[f.key]; if (f.key === 'avatar') c.avatarImage = null }
      else if (f.kind === 'dracmas' || f.kind === 'reputacao') c[f.kind] = 0
      else if (f.kind === 'historia') c.historia = ''
      else if (f.kind === 'inventario') c.inventory = {}
      else if (f.kind === 'nome') c.name = null
      removed.push(f.label)
    }
    this.storage.save(ctx.chatId)
    return { text: `🗑️ Apagado da ficha de ${this.label(data, id)}: ${removed.join(', ')}`, mentions: [id] }
  }

  cmdDelete (ctx, data, mentions) {
    const id = this.target(ctx, data, mentions, { gmOnly: true })
    const key = this.charKey(data, id)
    if (!key) throw new UserError(`${userTag(id)} não tem ficha.`)
    const { name } = data.characters[key]
    delete data.characters[key] // a imagem do avatar fica guardada para o !desfazer
    this.storage.save(ctx.chatId)
    return { text: `🗑️ Ficha${name ? ` de *${name}*` : ''} (${userTag(id)}) excluída.`, mentions: [id] }
  }

  cmdInv (ctx, data, args, mentions) {
    const id = this.target(ctx, data, mentions)
    const [, subRaw = '', itemText = ''] = args.match(/^(\S+)\s*([\s\S]*)$/) || []
    const sub = norm(subRaw)

    if (!sub) {
      const key = this.charKey(data, id)
      if (!key) throw new UserError(`${id === ctx.sender ? 'Você ainda não tem' : userTag(id) + ' não tem'} ficha. Use \`!modelo\` para começar.`)
      const c = data.characters[key]
      return { text: `🎒 *Inventário de ${c.name || userTag(key)}*\n${formatInventory(c)}\n\n💰 Dracmas: ${c.dracmas}`, mentions: [key] }
    }

    const c = this.getOrCreateChar(data, id, id === ctx.sender ? ctx.pushName : null)
    const who = this.label(data, id)

    if (['add', 'adicionar', '+'].includes(sub)) {
      const added = []
      for (const { name, qty } of parseItems(itemText)) {
        if (!name) continue
        if (qty < 1 || qty > 9999) throw new UserError('Quantidade inválida.')
        const key = Object.keys(c.inventory).find(k => norm(k) === norm(name)) ?? name
        c.inventory[key] = (c.inventory[key] || 0) + qty
        added.push(`${key} x${qty}`)
      }
      if (!added.length) throw new UserError('Informe o item. Ex: `!inv add Espada de bronze celestial` ou `!inv add Ambrosia x3`')
      this.storage.save(ctx.chatId)
      return { text: `🎒 ${who} recebeu: ${added.join(', ')}\n\n${formatInventory(c)}`, mentions: [id] }
    }

    if (['rem', 'remover', 'usar', 'tirar', '-'].includes(sub)) {
      const removed = []
      for (const line of itemText.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean)) {
        let { name, qty } = parseItem(line)
        let key = findItem(c.inventory, name)
        if (key === undefined) {
          // talvez o número faça parte do nome do item
          key = findItem(c.inventory, line)
          qty = 1
        }
        if (key === undefined) throw new UserError(`Item "${name}" não está no inventário.`)
        const take = Math.min(qty, c.inventory[key])
        c.inventory[key] -= take
        if (c.inventory[key] <= 0) delete c.inventory[key]
        removed.push(`${key} x${take}`)
      }
      if (!removed.length) throw new UserError('Informe o item. Ex: `!inv rem Ambrosia x1`')
      this.storage.save(ctx.chatId)
      return { text: `🎒 ${who} perdeu: ${removed.join(', ')}\n\n${formatInventory(c)}`, mentions: [id] }
    }

    if (['limpar', 'esvaziar'].includes(sub)) {
      c.inventory = {}
      this.storage.save(ctx.chatId)
      return { text: `🎒 Inventário de ${who} esvaziado.`, mentions: [id] }
    }

    throw new UserError('Use `!inv`, `!inv add <item> [xQtd]`, `!inv rem <item> [xQtd]` ou `!inv limpar`.')
  }
}

/** Encontra um item pelo nome (exato ou começo único com 3+ letras). */
function findItem (inv, name) {
  const n = norm(name)
  const keys = Object.keys(inv)
  const exact = keys.find(k => norm(k) === n)
  if (exact) return exact
  if (n.length < 3) return undefined
  const pref = keys.filter(k => norm(k).startsWith(n))
  return pref.length === 1 ? pref[0] : undefined
}

export class UserError extends Error {}
