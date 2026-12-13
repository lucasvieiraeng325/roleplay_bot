import { randomInt } from 'node:crypto'

export const ALLOWED_DICE = [4, 6, 8, 10, 12, 20, 100]
const MAX_DICE = 100

export class DiceError extends Error {}

export function rollDie (sides) {
  return randomInt(1, sides + 1)
}

/**
 * Rola uma expressão como "d20", "2d6+3", "1d20+1d4-1" ou "d20+for".
 * Termos que não são dados nem números são resolvidos por `resolveName`
 * (usado para somar atributos da ficha). Retorna { total, parts, text }.
 */
export function roll (expression, { resolveName, rng = rollDie } = {}) {
  const expr = String(expression || '').replace(/\s+/g, '').toLowerCase()
  if (!expr) throw new DiceError('Informe os dados. Ex: `!r d20` ou `!r 2d6+3`')

  const tokens = expr.match(/[+-]?[^+-]+/g)
  if (!tokens || tokens.join('') !== expr) throw new DiceError(`Expressão inválida: ${expression}`)

  let total = 0
  let diceCount = 0
  const parts = []

  for (const token of tokens) {
    const sign = token.startsWith('-') ? -1 : 1
    const body = token.replace(/^[+-]/, '')
    if (!body) throw new DiceError(`Expressão inválida: ${expression}`)
    const signStr = sign < 0 ? '-' : '+'

    const dice = body.match(/^(\d*)d(\d+|%)$/)
    if (dice) {
      const count = dice[1] === '' ? 1 : parseInt(dice[1], 10)
      const sides = dice[2] === '%' ? 100 : parseInt(dice[2], 10)
      if (!ALLOWED_DICE.includes(sides)) {
        throw new DiceError(`Dado d${sides} não suportado. Use: ${ALLOWED_DICE.map(d => 'd' + d).join(', ')}`)
      }
      if (count < 1) throw new DiceError('A quantidade de dados deve ser pelo menos 1.')
      diceCount += count
      if (diceCount > MAX_DICE) throw new DiceError(`Máximo de ${MAX_DICE} dados por rolagem.`)
      const rolls = Array.from({ length: count }, () => rng(sides))
      const sum = rolls.reduce((a, b) => a + b, 0)
      total += sign * sum
      parts.push({ type: 'dice', sign: signStr, count, sides, rolls, sum })
      continue
    }

    if (/^\d+$/.test(body)) {
      const value = parseInt(body, 10)
      total += sign * value
      parts.push({ type: 'number', sign: signStr, value })
      continue
    }

    const resolved = resolveName ? resolveName(body) : undefined
    if (resolved && Number.isFinite(resolved.value)) {
      total += sign * resolved.value
      parts.push({ type: 'attr', sign: signStr, name: resolved.name, value: resolved.value })
      continue
    }
    throw new DiceError(resolveName
      ? `"${body}" não é um dado nem um atributo numérico da sua ficha.`
      : `Termo inválido: ${body}`)
  }

  if (diceCount === 0) throw new DiceError('A expressão precisa ter pelo menos um dado.')

  return { total, parts, text: formatParts(parts) }
}

function formatParts (parts) {
  return parts.map((p, i) => {
    const prefix = i === 0 ? (p.sign === '-' ? '-' : '') : ` ${p.sign} `
    if (p.type === 'dice') {
      const label = `${p.count}d${p.sides}`
      const rolls = p.rolls.map(r => (r === p.sides || r === 1) && p.count <= 20 ? `*${r}*` : String(r))
      return `${prefix}${label}[${rolls.join(', ')}]`
    }
    if (p.type === 'attr') return `${prefix}${p.name}(${p.value})`
    return `${prefix}${p.value}`
  }).join('')
}

/** Indica crítico/falha crítica quando a rolagem é um único d20 */
export function criticalNote (result) {
  const dice = result.parts.filter(p => p.type === 'dice')
  if (dice.length !== 1 || dice[0].count !== 1 || dice[0].sides !== 20) return ''
  if (dice[0].rolls[0] === 20) return '\n🌟 *CRÍTICO!*'
  if (dice[0].rolls[0] === 1) return '\n💀 *Falha crítica!*'
  return ''
}
