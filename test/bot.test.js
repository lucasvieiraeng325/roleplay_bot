import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { roll, DiceError, criticalNote } from '../src/dice.js'
import { RpgBot, parseItem, parseAttributes } from '../src/commands.js'
import { Storage } from '../src/storage.js'

const G = '123@g.us'
const GM = '111@s.whatsapp.net'
const P1 = '222@s.whatsapp.net'
const P2 = '333@s.whatsapp.net'

function setup () {
  const dir = mkdtempSync(join(tmpdir(), 'rpg-'))
  const storage = new Storage(dir)
  const bot = new RpgBot(storage)
  const send = (sender, text, mentions = [], admin = false) =>
    bot.handle({ chatId: G, isGroup: true, sender, text, mentions, pushName: 'X', isAdmin: async () => admin })
  return { bot, storage, send, dir }
}

test('dados permitidos e expressões', () => {
  for (const s of [4, 6, 8, 10, 12, 20, 100]) {
    for (let i = 0; i < 200; i++) {
      const r = roll(`d${s}`)
      assert.ok(r.total >= 1 && r.total <= s)
    }
  }
  const r = roll('2d6+3', { rng: () => 4 })
  assert.equal(r.total, 11)
  assert.equal(roll('1d20 - 1d4 + 2', { rng: s => s }).total, 18)
  assert.equal(roll('d%', { rng: () => 42 }).total, 42)
  assert.throws(() => roll('d7'), DiceError)
  assert.throws(() => roll('101d6'), DiceError)
  assert.throws(() => roll('5'), DiceError)
  assert.throws(() => roll('abc'), DiceError)
  assert.match(criticalNote(roll('d20', { rng: () => 20 })), /CRÍTICO/)
})

test('parsers', () => {
  assert.deepEqual(parseItem('Poção de cura x3'), { name: 'Poção de cura', qty: 3 })
  assert.deepEqual(parseItem('2 Tochas'), { name: 'Tochas', qty: 2 })
  assert.deepEqual(parseItem('Espada'), { name: 'Espada', qty: 1 })
  assert.deepEqual(parseAttributes('Força 15, Destreza: 12\nPV=30').attrs,
    [['Força', '15'], ['Destreza', '12'], ['PV', '30']])
})

test('fluxo completo de GM e jogadores', async () => {
  const { send, storage } = setup()

  assert.match((await send(P1, '!r d20')).text, /rolou/)
  assert.match((await send(P1, '!atributo @222 Força 10', [P1])).text, /não tem GM/)

  assert.match((await send(GM, '!mestre assumir')).text, /agora é o GM/)
  assert.match((await send(P1, '!mestre assumir')).text, /admin/)

  assert.match((await send(P1, '!nome Aragorn')).text, /Aragorn/)
  assert.match((await send(P2, '!nome Gimli')).text, /Gimli/)
  // jogador não pode renomear outro
  assert.match((await send(P1, '!nome @333 Legolas', [P2])).text, /próprio personagem/)
  // jogador não define atributos
  assert.match((await send(P1, '!atributo @222 Força 18', [P1])).text, /Apenas o GM/)

  const r = await send(GM, '!ficha @222\nForça: 15\nDestreza: 12\nClasse: Guardião\nPV: 30', [P1])
  assert.match(r.text, /Força: 15/)
  assert.match((await send(GM, '!atributo @222 PV -7', [P1])).text, /30 → 23/)

  // rolagem com atributo (prefixo sem acento)
  const rr = await send(P1, '!r d20+for ataque')
  assert.match(rr.text, /Força\(15\)/)
  assert.match(rr.text, /ataque/)

  assert.match((await send(P1, '!inv add Poção de cura x3, Espada longa')).text, /Poção de cura x3/)
  assert.match((await send(P1, '!inv add poção de cura')).text, /Poção de cura x4/)
  assert.match((await send(P1, '!inv rem poção x2')).text, /Poção de cura x2/)
  assert.match((await send(P2, '!inv add Machado @222', [P1])).text, /próprio personagem/)
  assert.match((await send(GM, '!inv add Anel @222', [P1])).text, /Anel/)

  const sheet = (await send(P2, '!ficha @222', [P1])).text
  assert.match(sheet, /Aragorn/)
  assert.match(sheet, /Classe: Guardião/)
  assert.match(sheet, /Espada longa/)

  assert.match((await send(P1, '!fichas')).text, /Gimli/)
  assert.match((await send(GM, '!mestre @333', [P2])).text, /333 agora é o GM/)
  assert.match((await send(GM, '!atributo @222 Força 1', [P1])).text, /Apenas o GM/)

  // persistência em disco
  const reloaded = new Storage(storage.dir).get(G)
  assert.equal(reloaded.characters[P1].attributes.PV, 23)
  assert.equal(reloaded.gm, P2)
})

test('atalhos e comandos desconhecidos', async () => {
  const { send } = setup()
  assert.match((await send(P1, '!3d6')).text, /3d6\[/)
  assert.match((await send(P1, '!d7')).text, /não suportado/)
  assert.equal(await send(P1, '!blabla'), null)
  assert.equal(await send(P1, 'oi'), null)
})

test('aliases LID / número', async () => {
  const { bot } = setup()
  const LID = '999@lid'
  const base = { chatId: G, isGroup: true, pushName: 'X', isAdmin: async () => false }
  await bot.handle({ ...base, sender: LID, senderAlt: P1, text: '!nome Frodo' })
  const r = await bot.handle({ ...base, sender: P2, text: '!ficha @222', mentions: [P1] })
  assert.match(r.text, /Frodo/)
})
