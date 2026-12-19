import { app, Menu, powerMonitor } from 'electron'
import { join } from 'path'
import { closeDb, initDb } from './db'
import { getSettings, initSettings, onSettingsChanged, updateSettings } from './settings'
import {
  broadcastData,
  createPetWindow,
  markQuitting,
  notifyPet,
  sendPetEvent,
  showDashboard
} from './windows'
import { refreshTray, setupTray } from './tray'
import { applyAutostart } from './autostart'
import { registerIpc } from './ipc'
import { startTracker, stopTracker, getTrackerStatus } from './tracker'
import { startScheduler, stopScheduler } from './scheduler'
import { hasKey } from './secrets'
import { insertChatMessage } from './db/queries'
import { generateDigest } from './ai/digest'
import { generateLinkedinDrafts } from './ai/linkedin'
import { AiError } from './ai/client'
import { ymd } from './util/dates'
import type { TrackerStatus } from '../shared/types'

if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
  app.setPath('userData', join(app.getPath('appData'), 'ai-pet-dev'))
}

const isHidden = process.argv.includes('--hidden')
let quitting = false

function errMsg(err: unknown): string {
  if (err instanceof AiError) return err.message
  return err instanceof Error ? err.message : String(err)
}

function shortMsg(err: unknown): string {
  const m = errMsg(err)
  return m.length > 140 ? m.slice(0, 137) + '...' : m
}

function quitApp(): void {
  if (quitting) return
  quitting = true
  markQuitting()
  try {
    stopTracker()
  } catch {
    /* ignore */
  }
  try {
    stopScheduler()
  } catch {
    /* ignore */
  }
  closeDb()
  app.quit()
}

let lastActivity: 'active' | 'idle' | null = null
let stretchStart: number | null = null
let breakNotified = false

const IDLE_CHAT_SEC = 300
const IDLE_CHAT_COOLDOWN_MS = 30 * 60 * 1000
const SESSION_STARTED_AT = Date.now()
let idleChatNudged = false
let idleChatPending = false
let lastIdleChatAt = 0
let suspendedAt = 0

function aiReadyForChat(): boolean {
  const settings = getSettings()
  if (!settings.aiModel || !hasKey(settings.aiProvider)) return false
  if (settings.aiProvider === 'openai' && !settings.aiBaseUrl.trim()) return false
  return true
}

function conversationStarter(): string {
  const hour = new Date().getHours()
  const morning = [
    "Morning! What's the main thing you want to move forward today?",
    "You've been quiet for a bit. What are you planning to work on next?",
    'If you could finish one task today, which one would make the day feel like a win?'
  ]
  const afternoon = [
    "Taking a break? What's next on your list?",
    "You've been away for a moment. How's the work going today?",
    "What's one thing you'd like to make progress on after this pause?"
  ]
  const evening = [
    'Winding down? What went well today?',
    "You've been away for a little while. Want to plan tomorrow's first step?",
    "What's one thing you're glad you got done today?"
  ]
  const pool = hour < 12 ? morning : hour < 18 ? afternoon : evening
  return pool[Math.floor(Math.random() * pool.length)]
}

function queueIdleCheckIn(): void {
  if (idleChatNudged || getSettings().trackingPaused) return
  const now = Date.now()
  if (now - SESSION_STARTED_AT < IDLE_CHAT_SEC * 1000) return
  if (now - lastIdleChatAt < IDLE_CHAT_COOLDOWN_MS) return
  idleChatNudged = true
  if (!aiReadyForChat()) return
  idleChatPending = true
}

function queueIdleConversation(status: TrackerStatus): void {
  if (status.paused || status.idleSeconds < IDLE_CHAT_SEC) return
  queueIdleCheckIn()
}

function askIdleCheckIn(): void {
  if (!idleChatPending) return
  idleChatPending = false
  const now = Date.now()
  if (now - lastIdleChatAt < IDLE_CHAT_COOLDOWN_MS || !aiReadyForChat()) return
  const question = conversationStarter()
  insertChatMessage('assistant', question)
  broadcastData('chat')
  notifyPet(question, { chatPrompt: true })
  lastIdleChatAt = now
}

function startConversation(): void {
  if (!aiReadyForChat()) {
    notifyPet('Finish AI setup in the dashboard first, then double-click my legs to chat here.')
    return
  }
  idleChatPending = false
  lastIdleChatAt = Date.now()
  const question = conversationStarter()
  insertChatMessage('assistant', question)
  broadcastData('chat')
  notifyPet(question, { chatPrompt: true, chatFocus: true })
}

function handleTracker(status: TrackerStatus): void {
  const idle = status.paused || status.idleSeconds >= 120 || !status.currentApp
  const activity: 'active' | 'idle' = idle ? 'idle' : 'active'
  if (activity !== lastActivity) {
    lastActivity = activity
    sendPetEvent({ activity })
  }

  if (activity === 'active') {
    idleChatNudged = false
    askIdleCheckIn()
  } else {
    queueIdleConversation(status)
  }

  if (status.paused || status.idleSeconds >= 300) {
    stretchStart = null
    breakNotified = false
    return
  }
  if (status.idleSeconds >= 120) return

  if (stretchStart === null) stretchStart = Date.now()
  if (!breakNotified && Date.now() - stretchStart >= 90 * 60 * 1000) {
    breakNotified = true
    notifyPet(
      "You've been at it for 90 minutes straight. Stretch, drink some water, and look away from the screen for a minute."
    )
  }
}

async function manualDigest(): Promise<void> {
  const today = ymd(new Date())
  try {
    const digest = await generateDigest(today)
    broadcastData('digest')
    notifyPet('Daily digest is ready — click me to read it.', { celebrate: true })
    if (getSettings().linkedinEnabled && digest.topics.length) {
      try {
        const res = await generateLinkedinDrafts('auto', today)
        if (res.drafts.length) {
          broadcastData('linkedin')
          notifyPet(`New LinkedIn draft on "${res.drafts[0].topic}". Review it in the dashboard.`)
        }
      } catch {
        /* the digest itself succeeded; drafting is best-effort */
      }
    }
  } catch (err) {
    notifyPet(`Couldn't make the digest: ${shortMsg(err)}`)
  }
}

async function manualLinkedin(): Promise<void> {
  try {
    const res = await generateLinkedinDrafts('manual')
    if (res.drafts.length) {
      broadcastData('linkedin')
      notifyPet(`Drafted a LinkedIn post on "${res.drafts[0].topic}". Review it in the dashboard.`)
    } else {
      notifyPet(res.note || 'No new work topic to draft from yet.')
    }
  } catch (err) {
    notifyPet(`Couldn't draft a post: ${shortMsg(err)}`)
  }
}

async function bootstrap(): Promise<void> {
  app.setAppUserModelId('com.aipet.app')
  Menu.setApplicationMenu(null)

  const dbPath = join(app.getPath('userData'), 'ai-pet.db')
  initDb(dbPath)
  initSettings()

  powerMonitor.on('suspend', () => {
    suspendedAt = Date.now()
  })
  powerMonitor.on('resume', () => {
    const away = suspendedAt ? Date.now() - suspendedAt : 0
    suspendedAt = 0
    if (away >= IDLE_CHAT_SEC * 1000) queueIdleCheckIn()
  })

  const pet = createPetWindow()
  pet.webContents.once('did-finish-load', () => {
    setTimeout(() => {
      const name = getSettings().petName || 'Pet'
      const configured = hasKey('gemini') || hasKey('openai')
      const greeting = configured
        ? `Hi! I'm ${name}. Right-click me to chat — I'll keep track quietly.`
        : `Hi! I'm ${name}. Open the dashboard to finish setup.`
      const st = getTrackerStatus()
      const idleNow = st.paused || st.idleSeconds >= 120 || !st.currentApp
      lastActivity = idleNow ? 'idle' : 'active'
      sendPetEvent({ activity: lastActivity, message: greeting })
    }, 1800)
  })

  registerIpc({
    quit: quitApp,
    onChatSent: () => {
      idleChatPending = false
    },
    startConversation
  })

  setupTray({
    openDashboard: () => showDashboard('overview'),
    openChat: () => showDashboard('chat'),
    openSettings: () => showDashboard('settings'),
    togglePause: () => updateSettings({ trackingPaused: !getSettings().trackingPaused }),
    generateDigest: () => void manualDigest(),
    draftLinkedin: () => void manualLinkedin(),
    isPaused: () => getSettings().trackingPaused,
    quit: quitApp
  })

  let lastAutostart = getSettings().autostart
  let lastSpecies = getSettings().petSpecies
  applyAutostart(lastAutostart)
  onSettingsChanged((s) => {
    refreshTray()
    if (s.petSpecies !== lastSpecies) {
      lastSpecies = s.petSpecies
      sendPetEvent({ species: s.petSpecies })
    }
    if (s.autostart !== lastAutostart) {
      lastAutostart = s.autostart
      applyAutostart(s.autostart)
    }
    broadcastData('settings')
  })

  startTracker(handleTracker)
  startScheduler()

  if (!isHidden) showDashboard('overview')
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    showDashboard('overview')
  })
  app.on('before-quit', () => {
    quitting = true
    markQuitting()
    try {
      stopTracker()
    } catch {
      /* ignore */
    }
    try {
      stopScheduler()
    } catch {
      /* ignore */
    }
    closeDb()
  })
  app.on('window-all-closed', () => {
    /* stay alive in the tray */
  })
  app
    .whenReady()
    .then(bootstrap)
    .catch((err) => {
      console.error('[main] startup failed:', err)
      app.quit()
    })
}
