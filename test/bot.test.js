import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { roll, DiceError, criticalNote } from '../src/dice.js'
import { RpgBot, parseItem, parseAttributes } from '../src/commands.js'
import { parseAttrValue, applyResource, parseSheet, formatSheet, newCharacter, validate, migrate, TEMPLATE } from '../src/sheet.js'
import { Storage } from '../src/storage.js'

const G = '123@g.us'
const GM = '111@s.whatsapp.net'
const P1 = '222@s.whatsapp.net'
const P2 = '333@s.whatsapp.net'

function setup () {
  const dir = mkdtempSync(join(tmpdir(), 'rpg-'))
  const storage = new Storage(dir)
  const bot = new RpgBot(storage)
  const send = (sender, text, mentions = [], extra = {}) =>
    // nos testes, o GM também é admin do grupo
    bot.handle({ chatId: G, isGroup: true, sender, text, mentions, pushName: 'X', isAdmin: async () => sender === GM, ...extra })
  return { bot, storage, send, dir }
}

const HISTORIA = Array.from({ length: 10 }, (_, i) => `Linha ${i + 1} da história.`).join('\n')

test('dados permitidos e expressões', () => {
  for (const s of [4, 6, 8, 10, 12, 20, 100]) {
    for (let i = 0; i < 200; i++) {
      const r = roll(`d${s}`)
      assert.ok(r.total >= 1 && r.total <= s)
    }
  }
  assert.equal(roll('2d6+3', { rng: () => 4 }).total, 11)
  assert.equal(roll('1d20 - 1d4 + 2', { rng: s => s }).total, 18)
  assert.equal(roll('d%', { rng: () => 42 }).total, 42)
  assert.throws(() => roll('d7'), DiceError)
  assert.throws(() => roll('101d6'), DiceError)
  assert.throws(() => roll('5'), DiceError)
  assert.throws(() => roll('abc'), DiceError)
  assert.match(criticalNote(roll('d20', { rng: () => 20 })), /CRÍTICO/)
})

test('valores de atributo e recursos', () => {
  assert.deepEqual(parseAttrValue('2'), { deus: 0, pontos: 2, talento: 0 })
  assert.deepEqual(parseAttrValue('3+2'), { deus: 3, pontos: 2, talento: 0 })
  assert.deepEqual(parseAttrValue('3 + 2 + 1'), { deus: 3, pontos: 2, talento: 1 })
  assert.deepEqual(parseAttrValue('5 (3 do deus + 2 pontos)'), { deus: 3, pontos: 2, talento: 0 })
  assert.deepEqual(parseAttrValue('6 (3 do deus + 2 pontos + 1 do talento)'), { deus: 3, pontos: 2, talento: 1 })
  assert.deepEqual(parseAttrValue('+1'), { relative: 1 })
  assert.deepEqual(parseAttrValue('2+t'), { deus: 0, pontos: 2, talento: 1 })
  assert.deepEqual(parseAttrValue('2 + talento'), { deus: 0, pontos: 2, talento: 1 })
  assert.equal(parseAttrValue('_'), null)
  assert.equal(parseAttrValue(''), null)
  assert.throws(() => parseAttrValue('muito'))
  assert.equal(applyResource('18/20', '-5'), '13/20')
  assert.equal(applyResource('18/20', '+5'), '20/20')
  assert.equal(applyResource('7', '+2'), '9')
  assert.equal(applyResource('x', '20/20'), '20/20')
  assert.deepEqual(parseItem('Ambrosia x3'), { name: 'Ambrosia', qty: 3 })
  assert.deepEqual(parseAttributes('Força 3+2, Slots de feitiço 2\nHP: 20/20').attrs,
    [['Força', '3+2'], ['Slots de feitiço', '2'], ['HP', '20/20']])
})

test('regras de pontos geram avisos', () => {
  const c = newCharacter()
  c.atributos = { Força: { deus: 3, pontos: 2, talento: 0 }, Magia: { deus: 0, pontos: 5, talento: 1 } }
  assert.deepEqual(validate(c), [])
  c.atributos.Armas = { deus: 0, pontos: 4, talento: 1 }
  const w = validate(c).join(' | ')
  assert.match(w, /11 pontos/)
  assert.match(w, /mais de um atributo/)
  c.atributos.Forja = { deus: 3, pontos: 3, talento: 0 }
  assert.match(validate(c).join(' | '), /Forja passa de 5/)
})

test('ficha colada: modelo do grupo e a própria ficha formatada', () => {
  const entries = parseSheet(TEMPLATE.replace('Nome:', 'Nome: Lia').replace('Força:', 'Força: 5 (3 do deus + 2 pontos)') +
    'Simples, mínimo de 10 linhas: quem ele era\n' + HISTORIA)
  const map = Object.fromEntries(entries.map(([f, v]) => [f.label, v]))
  assert.equal(map.Nome, 'Lia')
  assert.equal(map['Força'], '5 (3 do deus + 2 pontos)')
  assert.equal(map['História'], HISTORIA)

  // a ficha que o bot mostra pode ser copiada, editada e colada de volta
  const c = newCharacter()
  c.name = 'Lia'
  c.sobre = { idade: '15', filiacao: 'Atena' }
  c.atributos = { Inteligência: { deus: 3, pontos: 2, talento: 1 } }
  c.recursos = { HP: '20/20' }
  c.inventory = { Ambrosia: 2, Adaga: 1 }
  c.historia = HISTORIA
  const back = Object.fromEntries(parseSheet(formatSheet(c, '@222')).map(([f, v]) => [f.label, v]))
  assert.equal(back.Nome, 'Lia')
  assert.equal(back['Filiação'], 'Atena')
  assert.deepEqual(parseAttrValue(back['Inteligência']), { deus: 3, pontos: 2, talento: 1 })
  assert.equal(back.HP, '20/20')
  assert.equal(back['História'], HISTORIA)
})

test('fluxo completo de GM e jogadores', async () => {
  const { send, storage } = setup()

  assert.match((await send(P1, '!r d20')).text, /rolou/)
  assert.match((await send(P1, '!modelo')).text, /SOBRE O PERSONAGEM/)
  assert.match((await send(GM, '!mestre assumir')).text, /agora é o GM/)

  // jogador cola a ficha inteira, inclusive atributos; o GM é avisado
  const pasted = await send(P1, TEMPLATE
    .replace('Nome:', 'Nome: Lia Castro')
    .replace('Idade:', 'Idade: 15')
    .replace('Filiação:', 'Filiação: Atena')
    .replace('Força:', 'Força: 3+2')
    .replace('Inventário: -', 'Inventário: Adaga, Ambrosia x2') + HISTORIA)
  assert.match(pasted.text, /Ficha de \*Lia Castro\*/)
  assert.match(pasted.text, /Força:\* 5 _\(3 do deus \+ 2 pontos\)_/)
  assert.match(pasted.text, /@111, se precisar, desfaça com `!desfazer @jogador`/)
  assert.ok(pasted.mentions.includes(GM))
  assert.match(pasted.text, /Filho\(a\) de Atena/)
  assert.match(pasted.text, /◦ Ambrosia x2/)

  // campos individuais
  assert.match((await send(P1, '!nacionalidade Brasileira')).text, /Brasileira/)
  assert.match((await send(P1, '!talento Estrategista')).text, /Estrategista/)
  assert.match((await send(P1, '!historia Era uma vez.')).text, /mínimo é 10/)
  assert.match((await send(P1, '!historia\n' + HISTORIA)).text, /10 linhas\)\.$/)
  assert.match((await send(P2, '!nome @222 Outro', [P1])).text, /próprio personagem/)
  assert.match((await send(P1, '!atributo Força 3+1')).text, /Força: 5 .* → 4 .*[\s\S]*!desfazer/)
  assert.match((await send(P2, '!atributo @222 Força 5', [P1])).text, /próprio personagem/)
  assert.doesNotMatch((await send(P1, '!inv add Corda')).text, /desfazer/) // inventário não chama o GM

  // GM define atributos e recursos
  const r = await send(GM, '!atributo @222 Força 3+2, Inteligência 0+4+1, HP 20/20, Slots 2', [P1])
  assert.match(r.text, /Força: 4 _\(3 do deus \+ 1 ponto\)_ → 5 _\(3 do deus \+ 2 pontos\)_/)
  assert.doesNotMatch(r.text, /desfazer/) // mudança feita pelo GM não gera aviso
  assert.match(r.text, /Inteligência: 5 _\(4 pontos \+ 1 do talento\)_/)
  assert.match((await send(GM, '!atributo @222 HP -7, Dracmas +50, Reputação +1', [P1])).text, /20\/20 → 13\/20[\s\S]*0 → 50[\s\S]*0 → 1/)
  assert.match((await send(GM, '!atributo @222 Dracmas -100', [P1])).text, /insuficientes/)
  assert.match((await send(GM, '!atributo @222 Força 5+3', [P1])).text, /Força passa de 5/)
  assert.match((await send(GM, '!atributo @222 For 1', [P1])).text, /Força ou Forja/)
  assert.match((await send(GM, '!atributo @222 Carisma 2', [P1])).text, /não existe/)
  await send(GM, '!atributo @222 Força 3+2', [P1])

  // GM cola a ficha de um jogador
  const gmPaste = await send(GM, '!ficha @333\nNome: Teo\nAgilidade: 2+3\nHP: 15/15\nDracmas: 10', [P2])
  assert.match(gmPaste.text, /Agilidade:\* 5 _\(2 do deus \+ 3 pontos\)_/)
  assert.match(gmPaste.text, /Dracmas:\* 10/)

  // rolagem com atributo
  const rr = await send(P1, '!r d20+forca ataque')
  assert.match(rr.text, /Força\(5\)/)

  // inventário
  assert.match((await send(P1, '!inv add Ambrosia x3')).text, /Ambrosia x5/)
  assert.match((await send(P1, '!inv rem ambro x2')).text, /Ambrosia x3/)
  assert.match((await send(P1, '!inv')).text, /Dracmas: 50/)

  const sheet = (await send(P2, '!ficha @222', [P1])).text
  for (const s of [/LIA CASTRO/, /Nacionalidade:\* Brasileira/, /HP:\* 13\/20/, /Slots de feitiço:\* 2/,
    /Reputação:\* 1/, /> Linha 10/, /6\/10 pontos/]) assert.match(sheet, s)

  assert.match((await send(P1, '!fichas')).text, /Lia Castro\* _\(Atena\)_/)
  assert.match((await send(GM, '!rmatributo @222 HP, Inteligência', [P1])).text, /HP, Inteligência/)

  const reloaded = new Storage(storage.dir).get(G)
  assert.equal(reloaded.characters[P1].recursos.HP, undefined)
  assert.equal(reloaded.characters[P1].dracmas, 50)
  assert.equal(reloaded.characters[P2].name, 'Teo')
})

test('avatar com imagem', async () => {
  const { send, storage } = setup()
  const img = Buffer.from('fake-jpg')
  assert.match((await send(P1, '!avatar', [], { getImage: async () => img })).text, /Avatar/)
  const r = await send(P1, '!ficha')
  assert.ok(r.image && existsSync(r.image))
  assert.match(r.text, /Avatar:\* _\(imagem\)_/)
  assert.match((await send(P1, '!avatar Zendaya')).text, /Zendaya/)
  assert.match((await send(P1, '!avatar')).text, /Envie uma foto/)
  assert.ok(storage)
})

test('fichas antigas são convertidas', async () => {
  const { send, dir } = setup()
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, '123_g.us.json'), JSON.stringify({
    gm: GM,
    aliases: {},
    characters: { [P1]: { name: 'Velho', player: 'X', attributes: { Força: 3, PV: 30, Classe: 'Mago' }, inventory: { Corda: 1 } } }
  }))
  const r = (await send(P1, '!ficha')).text
  assert.match(r, /Força:\* 3/)
  assert.match(r, /HP:\* 30/)
  assert.match(r, /Classe:\* Mago/)
  assert.match(r, /◦ Corda/)
  const c = migrate({ name: 'a', attributes: { Agilidade: 2 } })
  assert.equal(c.atributos.Agilidade.pontos, 2)
})

test('atalhos e comandos desconhecidos', async () => {
  const { send } = setup()
  assert.match((await send(P1, '!3d6')).text, /3d6\[/)
  assert.match((await send(P1, '!d7')).text, /não suportado/)
  assert.equal(await send(P1, '!blabla'), null)
  assert.equal(await send(P1, 'oi'), null)
  assert.match((await send(P1, '!ajuda')).text, /Acampamento/)
})

test('aliases LID / número', async () => {
  const { bot } = setup()
  const LID = '999@lid'
  const base = { chatId: G, isGroup: true, pushName: 'X', isAdmin: async () => false }
  await bot.handle({ ...base, sender: LID, senderAlt: P1, text: '!nome Frodo' })
  const r = await bot.handle({ ...base, sender: P2, text: '!ficha @222', mentions: [P1] })
  assert.match(r.text, /FRODO/)
})

test('bônus e habilidade dos deuses', async () => {
  const { send, storage } = setup()
  await send(GM, '!mestre assumir')
  assert.match((await send(P1, '!deus Ares Força 3')).text, /Apenas o GM/)
  assert.match((await send(P1, '!deuses')).text, /Nenhum deus/)

  const set = await send(GM, '!deus Ares Força 3, Armas 2\nHabilidade: Fúria de batalha: uma vez por combate, +2 no dano, com vantagem.')
  assert.match(set.text, /Ares:\* Força \+3, Armas \+2/)
  assert.match(set.text, /Habilidade:_ Fúria de batalha: uma vez por combate, \+2 no dano, com vantagem\./)
  assert.match((await send(GM, '!deus Atena Inteligência 3, Persuasão 1')).text, /Atena/)
  assert.match((await send(GM, '!deus Ares Carisma 2')).text, /não é um atributo/)
  assert.match((await send(GM, '!deus Ares Força 9')).text, /0 a 5/)

  // jogador escolhe a filiação; o bônus entra sozinho
  await send(P1, '!nome Kai')
  await send(P1, '!filiacao Ares')
  const r = await send(GM, '!atributo @222 Força 2, Armas 1+t', [P1])
  assert.match(r.text, /Força: 3 _\(3 do deus \+ 0 pontos\)_ → 5 _\(3 do deus \+ 2 pontos\)_/)
  assert.match(r.text, /Armas: .* → 4 _\(2 do deus \+ 1 ponto \+ 1 do talento\)_/)

  let sheet = (await send(P1, '!ficha')).text
  assert.match(sheet, /HERANÇA DE ARES/)
  assert.match(sheet, /Bônus:\* Força \+3, Armas \+2/)
  assert.match(sheet, /Habilidade:\* Fúria de batalha/)
  assert.match(sheet, /3\/10 pontos \+ bônus de Ares/)
  assert.match((await send(P1, '!r d20+armas')).text, /Armas\(4\)/)

  // só a habilidade muda, os atributos continuam
  await send(GM, '!deus ares Habilidade: Sede de sangue.')
  sheet = (await send(P1, '!ficha')).text
  assert.match(sheet, /Bônus:\* Força \+3, Armas \+2/)
  assert.match(sheet, /Habilidade:\* Sede de sangue\./)

  // a ficha formatada colada de volta não estraga nada
  const again = await send(P1, '!ficha\n' + sheet)
  assert.match(again.text, /Ficha de \*Kai\* \(@222\) salva/)

  // trocar a filiação troca o bônus
  await send(P1, '!filiacao Atena')
  sheet = (await send(P1, '!ficha')).text
  assert.match(sheet, /HERANÇA DE ATENA/)
  assert.match(sheet, /Força:\* 2\n/)
  assert.match(sheet, /Inteligência:\* 3 _\(3 do deus \+ 0 pontos\)_/)

  assert.match((await send(P1, '!deuses')).text, /Ares:\* Força \+3, Armas \+2  ✦[\s\S]*Atena/)
  assert.match((await send(P2, '!deus Ares')).text, /Sede de sangue/)
  assert.match((await send(GM, '!rmdeus Atena')).text, /apagado/)
  assert.doesNotMatch((await send(P1, '!ficha')).text, /HERANÇA/)
  assert.ok(new Storage(storage.dir).get(G).deuses.Ares.habilidade)
})

test('histórico e desfazer', async () => {
  const { send, storage } = setup()
  await send(GM, '!mestre assumir')
  await send(P1, '!nome Lia')
  await send(P1, '!atributo Força 2, HP 20/20, Dracmas 10')
  await send(P1, '!atributo Força 5, Dracmas 9999')
  await send(P1, '!inv add Ambrosia x2')

  const hist = await send(P2, '!historico @222', [P1])
  assert.match(hist.text, /\*1\.\* .* @222\n {5}`!inv add Ambrosia x2`/)
  assert.match(hist.text, /\*4\.\* .*\n {5}`!nome Lia`/)

  // só o GM desfaz
  assert.match((await send(P1, '!desfazer')).text, /Apenas o GM/)
  assert.match((await send(GM, '!desfazer @333', [P2])).text, /Não há alterações/)

  let r = await send(GM, '!desfazer @222', [P1])
  assert.match(r.text, /Alteração desfeita[\s\S]*!inv add Ambrosia x2/)
  assert.match(r.text, /Inventário:\* —/)

  r = await send(GM, '!desfazer @222', [P1])
  assert.match(r.text, /Força:\* 2\n/)
  assert.match(r.text, /Dracmas:\* 10\n/)

  // erro no meio do comando não deixa a ficha pela metade nem entra no histórico
  assert.match((await send(P1, '!atributo Força 4, Carisma 2')).text, /não existe/)
  assert.match((await send(P1, '!ficha')).text, /Força:\* 2\n/)
  assert.equal(storage.get(G).historico[P1].length, 2)

  // GM apaga a ficha e desfaz
  await send(GM, '!excluir @222', [P1])
  assert.match((await send(P1, '!ficha')).text, /ainda não tem ficha/)
  r = await send(GM, '!desfazer @222', [P1])
  assert.match(r.text, /LIA/)

  // desfazer várias de uma vez até antes de a ficha existir
  r = await send(GM, '!desfazer @222 10', [P1])
  assert.match(r.text, /2 alterações desfeitas[\s\S]*voltou a não existir/)
  assert.match((await send(P1, '!historico')).text, /Nenhuma alteração/)
  assert.match((await send(GM, '!desfazer @222 x', [P1])).text, /Não há alterações/)
})

test('só admin do grupo ou o GM atual nomeia o GM', async () => {
  const { send } = setup()
  // sem GM: jogador comum não assume nem se nomeia
  assert.match((await send(P1, '!mestre assumir')).text, /Só um admin do grupo pode assumir/)
  assert.match((await send(P1, '!mestre @222', [P1])).text, /Apenas um admin do grupo ou o GM atual/)
  assert.match((await send(P1, '!mestre')).text, /ainda não tem GM\. Um admin/)

  // admin nomeia um jogador que não é admin
  assert.match((await send(GM, '!mestre @222', [P1])).text, /@222 agora é o GM/)
  assert.match((await send(GM, '!mestre @222', [P1])).text, /já é o GM/)
  // outro jogador não toma o posto
  assert.match((await send(P2, '!mestre assumir')).text, /O GM atual é @222/)
  assert.match((await send(P2, '!mestre @333', [P2])).text, /Apenas um admin/)
  // o GM atual passa o posto
  assert.match((await send(P1, '!mestre @333', [P2])).text, /@333 agora é o GM/)
  assert.match((await send(P1, '!mestre @222', [P1])).text, /Apenas um admin/)
  // o admin pode assumir a qualquer momento
  assert.match((await send(GM, '!mestre assumir')).text, /@111 agora é o GM/)
  assert.match((await send(GM, '!mestre sair')).text, /sem GM/)
})
