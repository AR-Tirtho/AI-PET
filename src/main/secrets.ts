import { app, safeStorage } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { AiProvider } from '../shared/types'

interface SecretFile {
  keys: Partial<Record<AiProvider, string>>
}

function filePath(): string {
  return join(app.getPath('userData'), 'secrets.json')
}

function readFile(): SecretFile {
  try {
    if (!existsSync(filePath())) return { keys: {} }
    const parsed = JSON.parse(readFileSync(filePath(), 'utf8')) as SecretFile
    return { keys: parsed.keys || {} }
  } catch {
    return { keys: {} }
  }
}

function writeFile(data: SecretFile): void {
  writeFileSync(filePath(), JSON.stringify(data), { encoding: 'utf8', mode: 0o600 })
}

function encrypt(text: string): string {
  try {
    if (safeStorage.isEncryptionAvailable()) {
      return 'enc:' + safeStorage.encryptString(text).toString('base64')
    }
  } catch {
    /* fall through */
  }
  return 'b64:' + Buffer.from(text, 'utf8').toString('base64')
}

function decrypt(value: string): string {
  try {
    if (value.startsWith('enc:')) {
      return safeStorage.decryptString(Buffer.from(value.slice(4), 'base64'))
    }
    if (value.startsWith('b64:')) {
      return Buffer.from(value.slice(3), 'base64').toString('utf8')
    }
  } catch {
    return ''
  }
  return ''
}

export function hasKey(provider: AiProvider): boolean {
  const k = readFile().keys[provider]
  return !!k && decrypt(k).length > 0
}

export function saveKey(provider: AiProvider, key: string): void {
  const trimmed = key.trim()
  if (!trimmed) return
  const data = readFile()
  data.keys[provider] = encrypt(trimmed)
  writeFile(data)
}

export function getKey(provider: AiProvider): string {
  const k = readFile().keys[provider]
  return k ? decrypt(k) : ''
}

export function clearKey(provider?: AiProvider): void {
  if (!provider) {
    writeFile({ keys: {} })
    return
  }
  const data = readFile()
  delete data.keys[provider]
  writeFile(data)
}
