import { powerMonitor } from 'electron'
import { deleteEvent, insertEvent, updateEventEnd } from '../db/queries'
import { getSettings } from '../settings'
import { isBlocked } from './blocklist'
import { categorize } from './categorize'
import { sanitizeTitle } from './sanitize'
import type { Category, TrackerStatus } from '../../shared/types'

const POLL_MS = 5000
const IDLE_THRESHOLD_SEC = 120

interface WindowInfo {
  title?: string
  owner?: { name?: string; processId?: number }
}
type ActiveWindowFn = () => Promise<WindowInfo | null | undefined>

interface CurrentSession {
  app: string
  title: string
  category: Category
  startTs: number
  endTs: number
  dbId: number
}

let timer: NodeJS.Timeout | null = null
let current: CurrentSession | null = null
let busy = false
let onTick: ((s: TrackerStatus) => void) | null = null
let activeWindowFn: ActiveWindowFn | null = null
let loadErrorLogged = false

let lastStatus: TrackerStatus = {
  paused: false,
  idleSeconds: 0,
  currentApp: '',
  currentTitle: '',
  currentCategory: null,
  sessionMinutes: 0
}

async function resolveActiveWindow(): Promise<ActiveWindowFn | null> {
  if (activeWindowFn) return activeWindowFn
  try {
    const mod = await import('get-windows')
    activeWindowFn = async () => mod.activeWindow()
    return activeWindowFn
  } catch (err) {
    if (!loadErrorLogged) {
      loadErrorLogged = true
      console.error('[tracker] get-windows unavailable on this system:', err)
    }
    return null
  }
}

function emit(status: TrackerStatus): void {
  lastStatus = status
  try {
    onTick?.(status)
  } catch (err) {
    console.error('[tracker] onTick listener error', err)
  }
}

function buildStatus(idleSeconds: number): TrackerStatus {
  if (!current) {
    return {
      paused: false,
      idleSeconds,
      currentApp: '',
      currentTitle: '',
      currentCategory: null,
      sessionMinutes: 0
    }
  }
  const now = Date.now()
  const end = Math.max(current.endTs, now)
  return {
    paused: false,
    idleSeconds,
    currentApp: current.app,
    currentTitle: current.title,
    currentCategory: current.category,
    sessionMinutes: Math.round(((end - current.startTs) / 60000) * 10) / 10
  }
}

async function tick(): Promise<void> {
  if (busy) return
  busy = true
  try {
    const settings = getSettings()
    const idleSeconds = powerMonitor.getSystemIdleTime()

    if (settings.trackingPaused) {
      current = null
      emit({ paused: true, idleSeconds, currentApp: '', currentTitle: '', currentCategory: null, sessionMinutes: 0 })
      return
    }

    if (idleSeconds >= IDLE_THRESHOLD_SEC) {
      current = null
      emit({ paused: false, idleSeconds, currentApp: '', currentTitle: '', currentCategory: null, sessionMinutes: 0 })
      return
    }

    const fn = await resolveActiveWindow()
    if (!fn) {
      emit({ paused: false, idleSeconds, currentApp: '', currentTitle: '', currentCategory: null, sessionMinutes: 0 })
      return
    }

    const win = await fn()
    if (!win) return

    if (win.owner?.processId === process.pid) {
      emit(buildStatus(idleSeconds))
      return
    }

    const app = (win.owner?.name || 'unknown').replace(/\.exe$/i, '')
    const rawTitle = win.title || ''
    const now = Date.now()

    const blocked = isBlocked(app, rawTitle, settings.extraBlocklist)
    const title = blocked
      ? '[private]'
      : settings.sanitize
        ? sanitizeTitle(rawTitle)
        : rawTitle.slice(0, 180)
    const category: Category = blocked ? 'other' : categorize(app, rawTitle)

    if (current && current.app === app && current.title === title && current.category === category) {
      current.endTs = now
      updateEventEnd(current.dbId, now)
    } else {
      if (current && current.endTs - current.startTs < 1000) {
        deleteEvent(current.dbId)
      }
      const dbId = insertEvent(app, title, category, now, now)
      current = { app, title, category, startTs: now, endTs: now, dbId }
    }

    emit(buildStatus(idleSeconds))
  } catch (err) {
    console.error('[tracker] tick error:', err)
  } finally {
    busy = false
  }
}

export function startTracker(cb: (s: TrackerStatus) => void): void {
  onTick = cb
  if (timer) clearInterval(timer)
  timer = setInterval(() => void tick(), POLL_MS)
  void tick()
}

export function stopTracker(): void {
  if (timer) clearInterval(timer)
  timer = null
  current = null
}

export function getTrackerStatus(): TrackerStatus {
  try {
    const idleSeconds = powerMonitor.getSystemIdleTime()
    return { ...lastStatus, idleSeconds }
  } catch {
    return lastStatus
  }
}
