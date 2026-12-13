import makeWASocket, {
  Browsers,
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  isJidGroup,
  jidNormalizedUser,
  normalizeMessageContent,
  useMultiFileAuthState
} from '@whiskeysockets/baileys'
import pino from 'pino'
import qrcode from 'qrcode-terminal'
import { join } from 'node:path'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Storage } from './storage.js'
import { RpgBot } from './commands.js'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const AUTH_DIR = process.env.AUTH_DIR || join(ROOT, 'auth')
const DATA_DIR = process.env.DATA_DIR || join(ROOT, 'data')
const DEBUG = !!process.env.DEBUG
const PAIRING_NUMBER = (process.env.PAIRING_NUMBER || '').replace(/\D/g, '')

const logger = pino({ level: process.env.LOG_LEVEL || 'warn' })
const bot = new RpgBot(new Storage(DATA_DIR))

// cache curto dos metadados do grupo (para saber quem é admin)
const metaCache = new Map()
async function groupMeta (sock, jid) {
  const hit = metaCache.get(jid)
  if (hit && Date.now() - hit.at < 60_000) return hit.meta
  const meta = await sock.groupMetadata(jid)
  metaCache.set(jid, { meta, at: Date.now() })
  return meta
}

// mensagens enviadas pelo bot, para reenviar quando alguém do grupo pedir
// (sem isso a resposta pode aparecer como "Aguardando mensagem" no celular)
const sentMessages = new Map()
function rememberSent (msg) {
  if (!msg?.key?.id) return
  sentMessages.set(msg.key.id, msg.message)
  if (sentMessages.size > 500) sentMessages.delete(sentMessages.keys().next().value)
}

const startedAt = Math.floor(Date.now() / 1000)

function extractText (message) {
  const m = normalizeMessageContent(message)
  if (!m) return { text: '', mentions: [] }
  const text = m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption || ''
  const ctxInfo = m.extendedTextMessage?.contextInfo || m.imageMessage?.contextInfo || m.videoMessage?.contextInfo
  const mentions = (ctxInfo?.mentionedJid || []).map(j => jidNormalizedUser(j))
  // imagem da própria mensagem ou da mensagem respondida (para o !avatar)
  let image = null
  if (m.imageMessage) image = { own: true }
  else if (ctxInfo?.quotedMessage) {
    const quoted = normalizeMessageContent(ctxInfo.quotedMessage)
    if (quoted?.imageMessage) image = { quoted: { message: quoted, stanzaId: ctxInfo.stanzaId, participant: ctxInfo.participant } }
  }
  return { text, mentions, image }
}

async function downloadImage (sock, msg, image) {
  if (!image) return null
  const target = image.own
    ? msg
    : { key: { remoteJid: msg.key.remoteJid, id: image.quoted.stanzaId, participant: image.quoted.participant }, message: image.quoted.message }
  return downloadMediaMessage(target, 'buffer', {}, { logger, reuploadRequest: sock.updateMediaMessage })
}

async function start () {
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR)
  const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }))

  const sock = makeWASocket({
    version,
    auth: state,
    logger,
    browser: Browsers.ubuntu('RPG Bot'),
    markOnlineOnConnect: false,
    syncFullHistory: false,
    getMessage: async key => sentMessages.get(key.id),
    cachedGroupMetadata: async jid => metaCache.get(jid)?.meta
  })

  sock.ev.on('creds.update', saveCreds)

  if (PAIRING_NUMBER && !sock.authState.creds.registered) {
    setTimeout(async () => {
      try {
        const code = await sock.requestPairingCode(PAIRING_NUMBER)
        console.log(`\n🔑 Código de pareamento: ${code}\nNo WhatsApp: Aparelhos conectados > Conectar com número de telefone\n`)
      } catch (err) {
        console.error('Falha ao pedir código de pareamento:', err.message)
      }
    }, 3000)
  }

  sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
    if (qr && !PAIRING_NUMBER) {
      console.log('\nEscaneie o QR code abaixo no WhatsApp (Aparelhos conectados):\n')
      qrcode.generate(qr, { small: true })
    }
    if (connection === 'open') console.log('✅ Bot conectado ao WhatsApp!')
    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode
      if (code === DisconnectReason.loggedOut) {
        console.log('❌ Sessão encerrada (logout). Apague a pasta "auth" e conecte novamente.')
        process.exit(2) // código 2: o serviço do systemd não reinicia (precisa de novo QR)
      }
      console.log(`Conexão fechada (código ${code}). Reconectando...`)
      setTimeout(start, 2000)
    }
  })

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    for (const msg of messages) {
      // 'append' também chega com mensagens novas recebidas logo após (re)conectar;
      // ignoramos só as que são de antes do bot iniciar
      const ts = Number(msg.messageTimestamp || 0)
      if (type !== 'notify' && ts < startedAt - 30) continue
      try {
        await onMessage(sock, msg)
      } catch (err) {
        console.error('❌ Erro ao processar mensagem:', err)
      }
    }
  })
}

async function onMessage (sock, msg) {
  if (msg.key.remoteJid === 'status@broadcast') return
  if (sentMessages.has(msg.key.id)) return // resposta do próprio bot
  if (!msg.message) {
    if (msg.messageStubType === 2) { // CIPHERTEXT: não foi possível descriptografar
      console.log(`⚠️ Não consegui ler uma mensagem de ${msg.key.participant || msg.key.remoteJid} (erro de criptografia; ela costuma chegar certo nas próximas).`)
    }
    return
  }
  const { text, mentions, image } = extractText(msg.message)
  if (!text) return
  if (DEBUG || /^[!/]/.test(text.trim())) {
    console.log(`📩 [${msg.key.remoteJid}] ${msg.pushName || msg.key.participant || ''}: ${text.slice(0, 80)}`)
  }

  const chatId = msg.key.remoteJid
  const isGroup = !!isJidGroup(chatId)
  const senderRaw = isGroup ? msg.key.participant : chatId
  // mensagens enviadas pelo próprio número do bot também podem ser comandos
  const sender = jidNormalizedUser(msg.key.fromMe ? (isGroup && senderRaw ? senderRaw : sock.user.id) : senderRaw)
  const altRaw = isGroup ? msg.key.participantAlt : msg.key.remoteJidAlt
  const senderAlt = altRaw ? jidNormalizedUser(altRaw) : undefined

  const reply = await bot.handle({
    chatId,
    isGroup,
    sender,
    senderAlt,
    pushName: msg.pushName,
    text,
    mentions,
    getImage: () => downloadImage(sock, msg, image),
    isAdmin: async () => {
      if (!isGroup) return false
      const meta = await groupMeta(sock, chatId)
      const ids = new Set([sender, senderAlt].filter(Boolean))
      return meta.participants.some(p =>
        p.admin && [p.id, p.lid, p.phoneNumber].filter(Boolean).map(j => jidNormalizedUser(j)).some(j => ids.has(j)))
    }
  })

  if (reply) {
    if (reply.image && existsSync(reply.image)) {
      rememberSent(await sock.sendMessage(chatId, { image: { url: reply.image } }, { quoted: msg }))
    }
    const sent = await sock.sendMessage(chatId, { text: reply.text, mentions: reply.mentions || [] }, { quoted: msg })
    rememberSent(sent)
    console.log('   ↳ respondido')
  }
}

start().catch(err => {
  console.error(err)
  process.exit(1)
})
