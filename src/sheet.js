// Modelo da ficha do Acampamento Meio-Sangue: campos, leitura e formatação.

export const MAX_PONTOS = 10
export const MAX_BASE = 5 // deus + pontos; só o talento passa disso
export const MIN_HISTORIA_LINHAS = 10

export const SOBRE = [
  ['idade', 'Idade'],
  ['nacionalidade', 'Nacionalidade'],
  ['filiacao', 'Filiação'],
  ['talento', 'Talento'],
  ['avatar', 'Avatar']
]

export const ATRIBUTOS = ['Força', 'Armas', 'Precisão', 'Magia', 'Agilidade', 'Resistência', 'Percepção',
  'Inteligência', 'Persuasão', 'Furtividade', 'Medicina', 'Feitiços', 'Alquimia', 'Forja']

export const RECURSOS = ['HP', 'SP', 'MP', 'Slots de feitiço']

export class SheetError extends Error {}

/** Normaliza para comparação: minúsculas, sem acentos, espaços simples. */
export function norm (s) {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

// ---------- campos ----------

const FIELDS = [
  { kind: 'nome', label: 'Nome', gm: false },
  ...SOBRE.map(([key, label]) => ({ kind: 'sobre', key, label, gm: false })),
  ...ATRIBUTOS.map(label => ({ kind: 'atributo', key: label, label, gm: true })),
  ...RECURSOS.map(label => ({ kind: 'recurso', key: label, label, gm: true })),
  { kind: 'dracmas', label: 'Dracmas', gm: true },
  { kind: 'inventario', label: 'Inventário', gm: false },
  { kind: 'reputacao', label: 'Reputação', gm: true },
  { kind: 'historia', label: 'História', gm: false }
]

const FIELD_ALIASES = { slots: 'Slots de feitiço', filiacao: 'Filiação', pv: 'HP', vida: 'HP' }

function exactField (name) {
  let n = norm(name)
  if (FIELD_ALIASES[n]) n = norm(FIELD_ALIASES[n])
  return FIELDS.find(f => norm(f.label) === n) || null
}

/** Encontra um campo pelo nome (sem acento, maiúsculas ou só o começo do nome). */
export function resolveField (name, { only } = {}) {
  let n = norm(name)
  if (FIELD_ALIASES[n]) n = norm(FIELD_ALIASES[n])
  const pool = only ? FIELDS.filter(f => only.includes(f.kind)) : FIELDS
  const exact = pool.find(f => norm(f.label) === n)
  if (exact) return exact
  if (n.length < 3) return null
  const pref = pool.filter(f => norm(f.label).startsWith(n))
  if (pref.length === 1) return pref[0]
  if (pref.length > 1) throw new SheetError(`"${name}" pode ser ${pref.map(f => f.label).join(' ou ')}. Escreva o nome completo.`)
  return null
}

// ---------- personagem ----------

export function newCharacter (player) {
  return {
    name: null,
    player: player || null,
    sobre: {},
    atributos: {},
    recursos: {},
    dracmas: 0,
    reputacao: 0,
    inventory: {},
    historia: '',
    avatarImage: null
  }
}

/** Atualiza fichas salvas no formato antigo (atributos livres). */
export function migrate (c) {
  const base = newCharacter(c.player)
  for (const k of Object.keys(base)) if (c[k] === undefined) c[k] = base[k]
  if (c.attributes) {
    for (const [k, v] of Object.entries(c.attributes)) {
      let f = null
      try { f = resolveField(k) } catch {}
      if (f?.kind === 'atributo' && typeof v === 'number') c.atributos[f.key] = { deus: 0, pontos: v, talento: 0 }
      else if (f?.kind === 'recurso') c.recursos[f.key] = String(v)
      else if ((f?.kind === 'dracmas' || f?.kind === 'reputacao') && typeof v === 'number') c[f.kind] = v
      else if (f?.kind === 'sobre') c.sobre[f.key] = String(v)
      else (c.extras ||= {})[k] = v
    }
    delete c.attributes
  }
  return c
}

/** Entrada da tabela de deuses: { atributos: { Força: 3 }, habilidade: 'texto' } */
export function normalizeGod (v) {
  if (!v) return { atributos: {}, habilidade: '' }
  if (v.atributos === undefined && v.habilidade === undefined) return { atributos: { ...v }, habilidade: '' }
  return { atributos: v.atributos || {}, habilidade: v.habilidade || '' }
}

/** Encontra o deus da filiação na tabela: "Atena" ou "Atena, deusa da sabedoria". */
export function findGod (filiacao, table) {
  if (!filiacao) return null
  const f = norm(filiacao)
  for (const [name, entry] of Object.entries(table || {})) {
    const n = norm(name)
    if (f === n || f.startsWith(n + ' ') || f.startsWith(n + ',') || f.startsWith(n + ' (')) {
      const g = normalizeGod(entry)
      return { name, bonus: g.atributos, habilidade: g.habilidade }
    }
  }
  return null
}

/** Atributo com o bônus do deus aplicado (o deus da tabela tem prioridade sobre o valor manual). */
export function effectiveAttr (c, key, god) {
  const a = c.atributos[key]
  const deus = god ? (god.bonus[key] || 0) : (a?.deus || 0)
  if (!a && !deus) return null
  return { deus, pontos: a?.pontos || 0, talento: a?.talento || 0 }
}

export function attrTotal (a) {
  return a ? (a.deus || 0) + (a.pontos || 0) + (a.talento || 0) : 0
}

/**
 * Lê o valor de um atributo:
 *   "2"                          -> 2 pontos
 *   "3+2"                        -> 3 do deus + 2 pontos
 *   "3+2+1"                      -> 3 do deus + 2 pontos + 1 do talento
 *   "5 (3 do deus + 2 pontos)"   -> igual a "3+2"
 *   "2+t"                        -> 2 pontos + 1 do talento
 *   "+1" / "-1"                  -> soma/subtrai dos pontos
 * Retorna null para campo vazio ("", "_", "-").
 */
export function parseAttrValue (raw) {
  let v = raw.trim()
  if (/^[_\-—–.]*$/.test(v)) return null
  // "2+t" ou "2 + talento": pontos + 1 do talento
  const t = v.match(/^(.*?)\s*\+\s*t(?:alento)?$/i)
  if (t && /^\d+$/.test(t[1].trim())) return { deus: 0, pontos: parseInt(t[1], 10), talento: 1 }
  if (/^[+-]\s*\d+$/.test(v)) return { relative: parseInt(v.replace(/\s/g, ''), 10) }
  if (/deus|ponto|talento/i.test(v)) {
    const get = re => { const m = v.match(re); return m ? parseInt(m[1], 10) : 0 }
    const r = {
      deus: get(/(\d+)\s*(?:do|de|da)?\s*deus/i),
      pontos: get(/(\d+)\s*pontos?/i),
      talento: get(/(\d+)\s*(?:do|de|da)?\s*talento/i)
    }
    if (r.deus + r.pontos + r.talento === 0 && /[1-9]/.test(v)) throw new SheetError(`Não entendi o valor "${v}".`)
    return r
  }
  const m = v.match(/^(\d+)(?:\s*\+\s*(\d+))?(?:\s*\+\s*(\d+))?$/)
  if (!m) throw new SheetError(`Não entendi o valor "${v}". Use \`2\` (pontos), \`3+2\` (deus + pontos) ou \`3+2+1\` (deus + pontos + talento).`)
  const [a, b, c] = [m[1], m[2], m[3]].map(x => x === undefined ? undefined : parseInt(x, 10))
  if (b === undefined) return { deus: 0, pontos: a, talento: 0 }
  return { deus: a, pontos: b, talento: c || 0 }
}

/** Aplica "+5"/"-5" a um recurso no formato "18/20" ou "18" (limitado ao máximo). */
export function applyResource (current, raw) {
  const v = raw.trim()
  const rel = v.match(/^([+-])\s*(\d+)$/)
  if (!rel) return v
  const delta = (rel[1] === '-' ? -1 : 1) * parseInt(rel[2], 10)
  const m = String(current ?? '').match(/^(-?\d+)\s*(?:\/\s*(\d+))?$/)
  if (!m) throw new SheetError(`Não dá para somar a "${current ?? 'vazio'}". Defina um valor primeiro, ex.: \`HP: 20/20\`.`)
  let cur = parseInt(m[1], 10) + delta
  if (m[2] !== undefined) {
    cur = Math.min(cur, parseInt(m[2], 10))
    return `${cur}/${m[2]}`
  }
  return String(cur)
}

/** Avisos sobre as regras de distribuição de pontos (não bloqueiam). */
export function validate (c, god) {
  const warnings = []
  const attrs = ATRIBUTOS.map(k => [k, effectiveAttr(c, k, god)]).filter(([, a]) => a)
  const pontos = attrs.reduce((s, [, a]) => s + (a.pontos || 0), 0)
  if (pontos > MAX_PONTOS) warnings.push(`foram distribuídos ${pontos} pontos (o máximo é ${MAX_PONTOS})`)
  for (const [k, a] of attrs) {
    if ((a.deus || 0) + (a.pontos || 0) > MAX_BASE) warnings.push(`${k} passa de ${MAX_BASE} sem contar o talento`)
    if ((a.talento || 0) > 1) warnings.push(`${k} tem +${a.talento} do talento (o talento dá só +1)`)
  }
  const comTalento = attrs.filter(([, a]) => a.talento > 0).map(([k]) => k)
  if (comTalento.length > 1) warnings.push(`o +1 do talento aparece em mais de um atributo (${comTalento.join(', ')})`)
  return warnings
}

export function historiaLinhas (texto) {
  return String(texto || '').split('\n').filter(l => l.trim()).length
}

// ---------- leitura da ficha colada ----------

const SECTIONS = ['sobre o personagem', 'atributos', 'recursos', 'pertences', 'historia']
const INSTRUCTIONS = ['10 pontos', 'mostre a conta', 'use a formula', 'simples, minimo', 'ficha de personagem', 'jogador']

function cleanLine (line) {
  // remove marcadores, emojis e formatação do começo da linha e os * _ ~ do WhatsApp
  return line.replace(/^[\s>•◦▸›‣·*_~\-–—|┄━═🏛️⚔️✨🎒📜⚡👤️]+/u, '').replace(/[*_~]/g, '').trim()
}

/**
 * Lê uma ficha inteira colada no WhatsApp (o modelo do grupo ou a própria ficha do bot).
 * Retorna uma lista de [campo, valor].
 */
export function parseSheet (text) {
  const entries = []
  const historia = []
  let section = null
  let inInventory = false
  for (const rawLine of text.split('\n')) {
    const line = cleanLine(rawLine)
    const n = norm(line)
    const header = !line.includes(':') && SECTIONS.find(s => n.startsWith(s))
    if (header) { section = header; inInventory = false; continue }

    if (/^\s*[┄━─═]{3,}/.test(rawLine)) { section = null; inInventory = false; continue }
    if (section === 'historia') {
      if (rawLine.trim() && !INSTRUCTIONS.some(i => n.startsWith(i)) && !n.includes('ainda nao escrita')) {
        historia.push(rawLine.replace(/^\s*>\s?/, '').trimEnd())
      }
      continue
    }
    if (!line) continue

    if (inInventory && /^\s*[•◦\-–*]/.test(rawLine) && !line.includes(':')) {
      entries.push([resolveField('Inventário'), line, { append: true }])
      continue
    }
    inInventory = false

    const m = line.match(/^([^:]{1,40}):\s*(.*)$/)
    if (!m) continue
    // na ficha colada só vale o nome exato do campo (ignora instruções do modelo)
    const field = exactField(m[1])
    if (!field) continue
    if (field.kind === 'historia') {
      if (m[2].trim()) historia.push(m[2].trim())
      section = 'historia'
      continue
    }
    if (field.kind === 'inventario') inInventory = true
    entries.push([field, m[2].trim()])
  }
  if (historia.length) entries.push([resolveField('História'), historia.join('\n').trim()])
  return entries
}

/** "Espada, Poção de cura x3" -> [{ name, qty }] */
export function parseItems (text) {
  const out = []
  for (const piece of String(text).split(/[,;\n]+/)) {
    const p = piece.trim()
    if (!p || /^[_\-—–.]+$/.test(p)) continue
    out.push(parseItem(p))
  }
  return out
}

export function parseItem (text) {
  let t = text.trim()
  let qty = 1
  let m = t.match(/^(.+?)\s+x?(\d+)$/i)
  if (m) { t = m[1]; qty = parseInt(m[2], 10) } else if ((m = t.match(/^(\d+)\s*x?\s+(.+)$/i))) { qty = parseInt(m[1], 10); t = m[2] }
  return { name: t.trim(), qty }
}

// ---------- formatação ----------

const SEP = '┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄'
const EMPTY = '—'

export function formatAttr (a) {
  if (!a) return EMPTY
  const total = attrTotal(a)
  const parts = []
  if (a.deus) parts.push(`${a.deus} do deus`)
  if (a.pontos || (a.deus && !a.talento)) parts.push(`${a.pontos || 0} ${a.pontos === 1 ? 'ponto' : 'pontos'}`)
  if (a.talento) parts.push(`${a.talento} do talento`)
  return (a.deus || a.talento) ? `${total} _(${parts.join(' + ')})_` : String(total)
}

export function formatInventory (c, indent = '') {
  const items = Object.entries(c.inventory)
  return items.length ? items.map(([k, q]) => `${indent}◦ ${k}${q > 1 ? ` x${q}` : ''}`).join('\n') : `${indent}_vazio_`
}

/** Ficha completa, formatada para o WhatsApp. `tag` é a marcação do jogador (@número). */
export function formatSheet (c, tag, god) {
  const line = (label, value) => `› *${label}:* ${value === undefined || value === null || value === '' ? EMPTY : value}`
  const pontos = Object.values(c.atributos).reduce((s, a) => s + (a.pontos || 0), 0)
  const out = []

  out.push(`⚡ *${(c.name || 'Personagem sem nome').toUpperCase()}* ⚡`)
  if (c.sobre.filiacao) out.push(`_Filho(a) de ${c.sobre.filiacao}_`)
  out.push(SEP, '')

  out.push('🏛️ *SOBRE O PERSONAGEM*')
  out.push(line('Nome', c.name))
  for (const [key, label] of SOBRE) {
    let v = c.sobre[key]
    if (key === 'avatar' && c.avatarImage && !v) v = '_(imagem)_'
    out.push(line(label, v))
  }
  out.push('')

  if (god) {
    const bonus = Object.entries(god.bonus).map(([k, v]) => `${k} +${v}`).join(', ')
    out.push(`🔱 *HERANÇA DE ${god.name.toUpperCase()}*`)
    out.push(`› *Bônus:* ${bonus || EMPTY}`)
    if (god.habilidade) out.push(`› *Habilidade:* ${god.habilidade}`)
    out.push('')
  }

  out.push(`⚔️ *ATRIBUTOS*  ·  _${pontos}/${MAX_PONTOS} pontos${god ? ` + bônus de ${god.name}` : ''}_`)
  for (const k of ATRIBUTOS) out.push(line(k, formatAttr(effectiveAttr(c, k, god))))
  out.push('')

  out.push('✨ *RECURSOS*')
  for (const k of RECURSOS) out.push(line(k, c.recursos[k]))
  out.push('')

  out.push('🎒 *PERTENCES*')
  out.push(line('Dracmas', c.dracmas))
  out.push(`› *Inventário:*${Object.keys(c.inventory).length ? '' : ' ' + EMPTY}`)
  if (Object.keys(c.inventory).length) out.push(formatInventory(c, '   '))
  out.push(line('Reputação', c.reputacao))

  if (c.extras && Object.keys(c.extras).length) {
    out.push('', '📌 *OUTROS*')
    for (const [k, v] of Object.entries(c.extras)) out.push(line(k, v))
  }
  out.push('')

  out.push('📜 *HISTÓRIA*')
  out.push(c.historia ? c.historia.split('\n').map(l => `> ${l}`).join('\n') : `_${EMPTY} ainda não escrita_`)

  out.push('', SEP)
  out.push(`👤 Jogador: ${tag}`)

  const warnings = validate(c, god)
  if (warnings.length) out.push('', '⚠️ _Atenção: ' + warnings.join('; ') + '._')
  return out.join('\n')
}

/** Modelo em branco para os jogadores copiarem. */
export const TEMPLATE = `!ficha
— SOBRE O PERSONAGEM —
Nome:
Idade:
Nacionalidade:
Filiação:
Talento:
Avatar:

— ATRIBUTOS —
Força:
Armas:
Precisão:
Magia:
Agilidade:
Resistência:
Percepção:
Inteligência:
Persuasão:
Furtividade:
Medicina:
Feitiços:
Alquimia:
Forja:

— RECURSOS —
HP:
SP:
MP:
Slots de feitiço:

— PERTENCES —
Dracmas: 0
Inventário: -
Reputação: 0

— HISTÓRIA —
`
