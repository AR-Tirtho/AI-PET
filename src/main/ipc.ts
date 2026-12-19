import { app, ipcMain } from 'electron'
import { applyAutostart, getAutostartEnabled } from './autostart'
import { listModels, testAiConnection, AiError } from './ai/client'
import { generateDigest } from './ai/digest'
import { generateWeeklyReport } from './ai/skills'
import { generateLinkedinDrafts } from './ai/linkedin'
import { sendChatMessage } from './ai/chat'
import {
  clearChatMessages,
  getChatMessages,
  getDigest,
  getReports,
  listDrafts,
  updateDraft
} from './db/queries'
import { getDbPath } from './db'
import { collectDay, collectRange } from './insights/aggregate'
import { getTrackerStatus } from './tracker'
import { getSettings, updateSettings } from './settings'
import { clearKey, getKey, hasKey, saveKey } from './secrets'
import {
  broadcastData,
  getDashboardWindow,
  notifyPet,
  sendPetEvent,
  setPetInputMode,
  setPetInteractive,
  showDashboard
} from './windows'
import { popupPetMenu } from './tray'
import { addDays, endOfDay, startOfDay, ymd } from './util/dates'
import { PET_SPECIES } from '../shared/types'
import type {
  ActivityEvent,
  AiProvider,
  AppInfo,
  AppSettings,
  Category,
  DashboardPage,
  DayActivity,
  DraftStatus,
  ModelInfo
} from '../shared/types'

function errMsg(err: unknown): string {
  if (err instanceof AiError) return err.message
  return err instanceof Error ? err.message : String(err)
}

async function withAiBusy<T>(fn: () => Promise<T>): Promise<T> {
  sendPetEvent({ aiBusy: true })
  try {
    return await fn()
  } finally {
    sendPetEvent({ aiBusy: false })
  }
}

export function registerIpc(deps: {
  quit: () => void
  onChatSent?: () => void
  startConversation?: () => void
}): void {
  ipcMain.handle('settings:get', () => getSettings())

  ipcMain.handle('settings:update', (_e, patch: Partial<AppSettings>) => {
    const allowed: (keyof AppSettings)[] = [
      'aiProvider', 'aiModel', 'aiBaseUrl', 'petName', 'petSpecies', 'autostart', 'trackingPaused',
      'extraBlocklist', 'retentionDays', 'linkedinEnabled', 'linkedinTone', 'digestEnabled',
      'digestHour', 'sanitize', 'sendRawTitles'
    ]
    const clean: Partial<AppSettings> = {}
    for (const k of allowed) {
      if (patch && k in patch) {
        ;(clean as Record<string, unknown>)[k] = (patch as Record<string, unknown>)[k]
      }
    }
    if (
      clean.petSpecies !== undefined &&
      !PET_SPECIES.some((species) => species.id === clean.petSpecies)
    ) {
      delete clean.petSpecies
    }
    if (typeof clean.digestHour === 'number') {
      clean.digestHour = Math.min(23, Math.max(0, Math.round(clean.digestHour)))
    }
    if (typeof clean.retentionDays === 'number') {
      clean.retentionDays = Math.min(365, Math.max(7, Math.round(clean.retentionDays)))
    }
    return updateSettings(clean)
  })

  ipcMain.handle('secrets:has', (_e, provider?: AiProvider) => {
    if (provider) return hasKey(provider)
    return hasKey('gemini') || hasKey('openai')
  })

  ipcMain.handle('secrets:save', (_e, provider: AiProvider, key: string, baseUrl?: string) => {
    try {
      if (provider !== 'gemini' && provider !== 'openai') throw new Error('Unknown provider')
      const trimmed = (key || '').trim()
      if (!trimmed) throw new Error('API key is empty')
      saveKey(provider, trimmed)
      const patch: Partial<AppSettings> = { aiProvider: provider }
      if (baseUrl !== undefined) patch.aiBaseUrl = baseUrl.trim()
      updateSettings(patch)
      return { ok: true }
    } catch (err) {
      return { ok: false, error: errMsg(err) }
    }
  })

  ipcMain.handle('secrets:clear', (_e, provider?: AiProvider) => {
    clearKey(provider)
  })

  ipcMain.handle(
    'ai:listModels',
    async (_e, provider: AiProvider, key?: string, baseUrl?: string) => {
      try {
        const k = (key || '').trim() || getKey(provider)
        const url = (baseUrl ?? getSettings().aiBaseUrl ?? '').trim()
        const models: ModelInfo[] = await listModels(provider, k, url)
        return { ok: true, models }
      } catch (err) {
        return { ok: false, error: errMsg(err) }
      }
    }
  )

  ipcMain.handle(
    'ai:test',
    async (_e, provider: AiProvider, model: string, key?: string, baseUrl?: string) => {
      try {
        const k = (key || '').trim() || getKey(provider)
        const url = (baseUrl ?? getSettings().aiBaseUrl ?? '').trim()
        await testAiConnection(provider, model, k, url)
        return { ok: true }
      } catch (err) {
        return { ok: false, error: errMsg(err) }
      }
    }
  )

  ipcMain.handle('tracker:status', () => getTrackerStatus())

  ipcMain.handle('tracker:pause', (_e, paused: boolean) => {
    updateSettings({ trackingPaused: !!paused })
  })

  ipcMain.handle('data:today', () => {
    const dateStr = ymd(new Date())
    const day = collectDay(dateStr)
    return { events: day.events, summary: day.summary, digest: getDigest(dateStr) }
  })

  ipcMain.handle('data:range', (_e, days: number) => {
    const n = Math.min(90, Math.max(1, Math.round(days || 7)))
    const now = new Date()
    const startMs = startOfDay(addDays(now, -(n - 1)))
    const endMs = endOfDay(now)
    const range = collectRange(startMs, endMs)
    const map = new Map<string, DayActivity>()
    for (let i = n - 1; i >= 0; i--) {
      const d = ymd(addDays(now, -i))
      map.set(d, { date: d, minutes: 0, byCategory: {} })
    }
    for (const e of range.events as ActivityEvent[]) {
      const ms = Math.max(0, e.endTs - e.startTs)
      if (ms < 1000) continue
      const key = ymd(new Date(e.startTs))
      const entry = map.get(key)
      if (!entry) continue
      entry.minutes = Math.round((entry.minutes + ms / 60000) * 10) / 10
      const cat = e.category as Category
      entry.byCategory[cat] = Math.round(((entry.byCategory[cat] || 0) + ms / 60000) * 10) / 10
    }
    return [...map.values()]
  })

  ipcMain.handle('digest:get', (_e, date: string) => getDigest(date))

  ipcMain.handle('digest:generate', async (_e, date?: string) => {
    const dateStr = date || ymd(new Date())
    try {
      const digest = await generateDigest(dateStr)
      broadcastData('digest')
      if (dateStr === ymd(new Date())) {
        notifyPet('Daily digest is ready — click me to read it.', { celebrate: true })
      }
      return { ok: true, digest }
    } catch (err) {
      return { ok: false, error: errMsg(err) }
    }
  })

  ipcMain.handle('skills:latest', () => {
    return getReports()[0] || null
  })

  ipcMain.handle('skills:history', () => getReports())

  ipcMain.handle('skills:generate', async () => {
    try {
      const report = await withAiBusy(() => generateWeeklyReport())
      broadcastData('skills')
      notifyPet('Weekly skills report is ready.', { celebrate: true })
      return { ok: true, report }
    } catch (err) {
      return { ok: false, error: errMsg(err) }
    }
  })

  ipcMain.handle('linkedin:get', () => listDrafts())

  ipcMain.handle('linkedin:generate', async (_e, mode: 'manual' | 'weekly') => {
    try {
      const res = await generateLinkedinDrafts(mode === 'weekly' ? 'weekly' : 'manual')
      if (res.drafts.length) broadcastData('linkedin')
      return { ok: true, drafts: res.drafts, note: res.note }
    } catch (err) {
      return { ok: false, error: errMsg(err) }
    }
  })

  ipcMain.handle('linkedin:update', (_e, id: number, patch: { content?: string; status?: DraftStatus }) => {
    updateDraft(id, patch)
    broadcastData('linkedin')
  })

  ipcMain.handle('chat:get', () => getChatMessages())

  ipcMain.handle('chat:send', async (_e, text: string) => {
    deps.onChatSent?.()
    try {
      const reply = await withAiBusy(() => sendChatMessage(text))
      broadcastData('chat')
      return { ok: true, reply }
    } catch (err) {
      broadcastData('chat')
      return { ok: false, error: errMsg(err) }
    }
  })

  ipcMain.handle('chat:clear', () => {
    clearChatMessages()
    broadcastData('chat')
  })

  ipcMain.handle('app:openDashboard', (_e, page?: DashboardPage) => {
    showDashboard(page)
  })

  ipcMain.handle('app:info', (): AppInfo => {
    return {
      version: app.getVersion(),
      platform: process.platform,
      dbPath: getDbPath(),
      userData: app.getPath('userData')
    }
  })

  ipcMain.handle('app:autostart-get', () => {
    return app.isPackaged ? getAutostartEnabled() : getSettings().autostart
  })

  ipcMain.handle('app:autostart-set', (_e, on: boolean) => {
    const value = !!on
    updateSettings({ autostart: value })
    applyAutostart(value)
    return value
  })

  ipcMain.handle('app:quit', () => {
    deps.quit()
  })

  ipcMain.on('pet:interactive', (_e, interactive: boolean) => {
    setPetInteractive(!!interactive)
  })

  ipcMain.handle('pet:input-mode', (_e, active: boolean, focus?: boolean) => {
    setPetInputMode(!!active, !!focus)
  })

  ipcMain.on('pet:action', (_e, action: string) => {
    if (action === 'context-menu') popupPetMenu()
    else if (action === 'open-dashboard') showDashboard()
    else if (action === 'open-chat') showDashboard('chat')
    else if (action === 'start-chat') deps.startConversation?.()
  })

  ipcMain.on('dashboard:minimize', () => {
    getDashboardWindow()?.minimize()
  })
}
