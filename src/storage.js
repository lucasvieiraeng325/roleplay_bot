import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'

/** Guarda os dados de cada grupo em um arquivo JSON separado. */
export class Storage {
  constructor (dir) {
    this.dir = dir
    this.cache = new Map()
    mkdirSync(dir, { recursive: true })
  }

  file (groupId) {
    return join(this.dir, groupId.replace(/[^a-zA-Z0-9_.-]/g, '_') + '.json')
  }

  get (groupId) {
    if (this.cache.has(groupId)) return this.cache.get(groupId)
    const path = this.file(groupId)
    let data = { gm: null, characters: {}, aliases: {} }
    if (existsSync(path)) {
      data = { ...data, ...JSON.parse(readFileSync(path, 'utf8')) }
    }
    this.cache.set(groupId, data)
    return data
  }

  /** Salva a imagem do avatar e retorna o nome do arquivo. */
  saveImage (groupId, userId, buffer) {
    const dir = join(this.dir, 'avatars')
    mkdirSync(dir, { recursive: true })
    // um arquivo por versão, para o !desfazer poder voltar à imagem anterior
    const name = `${groupId}_${userId}_${Date.now()}`.replace(/[^a-zA-Z0-9_.-]/g, '_') + '.jpg'
    writeFileSync(join(dir, name), buffer)
    return name
  }

  imagePath (name) {
    return join(this.dir, 'avatars', name)
  }

  removeImage (name) {
    rmSync(this.imagePath(name), { force: true })
  }

  save (groupId) {
    const data = this.get(groupId)
    const path = this.file(groupId)
    const tmp = path + '.tmp'
    writeFileSync(tmp, JSON.stringify(data, null, 2))
    renameSync(tmp, path)
  }
}
