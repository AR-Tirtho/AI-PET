import { getDb } from './db'
import type { AppSettings } from '../shared/types'

export const DEFAULT_SETTINGS: AppSettings = {
  aiProvider: 'gemini',
  aiModel: '',
  aiBaseUrl: '',
  petName: 'Pet',
  petSpecies: 'cat',
  autostart: true,
  trackingPaused: false,
  extraBlocklist: [],
  retentionDays: 90,
  linkedinEnabled: true,
  linkedinTone: 'professional',
  digestEnabled: true,
  digestHour: 21,
  sanitize: true,
  sendRawTitles: false
}

let cache: AppSettings | null = null
const listeners = new Set<(s: AppSettings) => void>()

export function initSettings(): AppSettings {
  const row = getDb().prepare("SELECT value FROM settings WHERE key = 'app'").get() as { value: string } | undefined
  if (row) {
    try {
      cache = { ...DEFAULT_SETTINGS, ...(JSON.parse(row.value) as Partial<AppSettings>) }
    } catch {
      cache = { ...DEFAULT_SETTINGS }
    }
  } else {
    cache = { ...DEFAULT_SETTINGS }
  }
  return cache
}

export function getSettings(): AppSettings {
  if (!cache) return initSettings()
  return cache
}

export function updateSettings(patch: Partial<AppSettings>): AppSettings {
  const next = { ...getSettings(), ...patch }
  cache = next
  getDb()
    .prepare("INSERT INTO settings (key, value) VALUES ('app', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .run(JSON.stringify(next))
  for (const l of listeners) {
    try {
      l(next)
    } catch (err) {
      console.error('[settings] listener error', err)
    }
  }
  return next
}

export function onSettingsChanged(cb: (s: AppSettings) => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export function getSettingJson<T>(key: string): T | null {
  const row = getDb().prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined
  if (!row) return null
  try {
    return JSON.parse(row.value) as T
  } catch {
    return null
  }
}

export function setSettingJson(key: string, value: unknown): void {
  getDb()
    .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, JSON.stringify(value))
}
