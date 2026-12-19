import { app, BrowserWindow, powerMonitor, screen } from 'electron'
import { join } from 'path'
import { resourcePath } from './paths'
import type { DashboardPage, PetEvent } from '../shared/types'

let petWin: BrowserWindow | null = null
let dashWin: BrowserWindow | null = null
let quitting = false
let cursorTimer: NodeJS.Timeout | null = null
let recoveryTimer: NodeJS.Timeout | null = null
let powerHooked = false
let lastCursorKey = ''
let lastCursorSentAt = 0
let lastCursorX: number | null = null
let lastCursorY: number | null = null
let lastCursorMoveAt = 0
let lastRecoveryAt = 0

const CURSOR_POLL_MS = 50
const CURSOR_HEARTBEAT_MS = 500
const CURSOR_RECOVERY_GAP_MS = 60000
const RECOVERY_DELAY_MS = 300

function stopCursorWatch(): void {
  if (cursorTimer) clearInterval(cursorTimer)
  cursorTimer = null
}

function sendCursorToPet(force = false, detectGap = false): void {
  if (!petWin || petWin.isDestroyed() || petWin.webContents.isDestroyed()) return
  try {
    const cursor = screen.getCursorScreenPoint()
    const now = Date.now()
    const moved =
      lastCursorX === null ||
      lastCursorY === null ||
      cursor.x !== lastCursorX ||
      cursor.y !== lastCursorY
    if (moved) {
      const gap = now - lastCursorMoveAt
      lastCursorX = cursor.x
      lastCursorY = cursor.y
      lastCursorMoveAt = now
      if (detectGap && gap >= CURSOR_RECOVERY_GAP_MS) schedulePetRecovery(0)
    }

    const bounds = petWin.getBounds()
    const key = `${bounds.x},${bounds.y},${cursor.x},${cursor.y}`
    if (!force && key === lastCursorKey && now - lastCursorSentAt < CURSOR_HEARTBEAT_MS) return
    lastCursorKey = key
    lastCursorSentAt = now
    petWin.webContents.send('pet:cursor', {
      x: cursor.x - bounds.x,
      y: cursor.y - bounds.y
    })
  } catch {
    /* display/cursor can be briefly unavailable while displays reconfigure */
  }
}

function startCursorWatch(): void {
  stopCursorWatch()
  lastCursorKey = ''
  lastCursorSentAt = 0
  lastCursorX = null
  lastCursorY = null
  lastCursorMoveAt = Date.now()
  cursorTimer = setInterval(() => sendCursorToPet(false, true), CURSOR_POLL_MS)
}

function nudgePetWindow(): void {
  if (!petWin || petWin.isDestroyed()) return
  const bounds = petWin.getBounds()
  if (bounds.width <= 1) return
  petWin.setBounds({ ...bounds, width: bounds.width - 1 })
  petWin.setBounds(bounds)
}

function recoverPetWindow(): void {
  if (!petWin || petWin.isDestroyed()) return
  try {
    const now = Date.now()
    if (now - lastRecoveryAt < 1000) return
    lastRecoveryAt = now
    const area = screen.getPrimaryDisplay().workArea
    const bounds = petWin.getBounds()
    if (
      bounds.x !== area.x ||
      bounds.y !== area.y ||
      bounds.width !== area.width ||
      bounds.height !== area.height
    ) {
      petWin.setBounds(area)
    }
    petWin.setAlwaysOnTop(true, 'pop-up-menu')
    if (!petWin.isVisible()) petWin.showInactive()
    // Work around Electron #56379: resizing reveals the renderer child HWND again.
    nudgePetWindow()
    lastCursorKey = ''
    lastCursorSentAt = 0
    sendCursorToPet(true)
  } catch {
    /* display/cursor can be briefly unavailable while displays reconfigure */
  }
}

function schedulePetRecovery(delayMs: number): void {
  if (!petWin || petWin.isDestroyed() || recoveryTimer) return
  recoveryTimer = setTimeout(() => {
    recoveryTimer = null
    recoverPetWindow()
  }, delayMs)
}

function hookPowerRecovery(): void {
  if (powerHooked) return
  powerHooked = true
  powerMonitor.on('resume', () => schedulePetRecovery(RECOVERY_DELAY_MS))
  powerMonitor.on('unlock-screen', () => schedulePetRecovery(RECOVERY_DELAY_MS))
}

function isDev(): boolean {
  return !app.isPackaged && !!process.env['ELECTRON_RENDERER_URL']
}

function preloadPath(): string {
  return join(__dirname, '../preload/index.js')
}

function loadRenderer(win: BrowserWindow, page: 'pet' | 'dashboard'): void {
  if (isDev()) {
    void win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/${page}/index.html`)
  } else {
    void win.loadFile(join(__dirname, `../renderer/${page}/index.html`))
  }
}

export function createPetWindow(): BrowserWindow {
  const area = screen.getPrimaryDisplay().workArea
  petWin = new BrowserWindow({
    x: area.x,
    y: area.y,
    width: area.width,
    height: area.height,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    focusable: false,
    show: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: preloadPath(),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  petWin.setAlwaysOnTop(true, 'pop-up-menu')
  petWin.setIgnoreMouseEvents(true, { forward: true })
  petWin.once('ready-to-show', () => petWin?.showInactive())
  petWin.on('closed', () => {
    stopCursorWatch()
    if (recoveryTimer) {
      clearTimeout(recoveryTimer)
      recoveryTimer = null
    }
    petWin = null
  })
  loadRenderer(petWin, 'pet')
  startCursorWatch()
  hookPowerRecovery()

  const refit = (): void => {
    recoverPetWindow()
  }
  screen.on('display-metrics-changed', refit)
  screen.on('display-added', refit)
  screen.on('display-removed', refit)

  return petWin
}

export function getPetWindow(): BrowserWindow | null {
  return petWin
}

export function getDashboardWindow(): BrowserWindow | null {
  return dashWin
}

export function showDashboard(page?: DashboardPage): void {
  if (!dashWin || dashWin.isDestroyed()) {
    dashWin = new BrowserWindow({
      width: 1240,
      height: 820,
      minWidth: 1000,
      minHeight: 660,
      show: false,
      title: 'AI Pet',
      backgroundColor: '#0b1120',
      autoHideMenuBar: true,
      icon: resourcePath('icon.png'),
      webPreferences: {
        preload: preloadPath(),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false
      }
    })
    dashWin.once('ready-to-show', () => dashWin?.show())
    dashWin.on('close', (e) => {
      if (!quitting) {
        e.preventDefault()
        dashWin?.hide()
      }
    })
    dashWin.on('closed', () => {
      dashWin = null
    })
    loadRenderer(dashWin, 'dashboard')
  }

  if (dashWin.isMinimized()) dashWin.restore()
  dashWin.show()
  dashWin.focus()

  if (page) {
    const win = dashWin
    const send = (): void => {
      if (!win.isDestroyed()) win.webContents.send('navigate', { page })
    }
    if (win.webContents.isLoading()) win.webContents.once('did-finish-load', send)
    else send()
  }
}

export function setPetInteractive(interactive: boolean): void {
  if (!petWin || petWin.isDestroyed()) return
  petWin.setIgnoreMouseEvents(!interactive, { forward: true })
}

export function setPetInputMode(active: boolean, focus = false): void {
  if (!petWin || petWin.isDestroyed()) return
  if (active) {
    petWin.setFocusable(true)
    if (focus) {
      petWin.focus()
      petWin.webContents.focus()
    }
  } else {
    petWin.blur()
    petWin.setFocusable(false)
  }
}

export function sendPetEvent(event: PetEvent): void {
  if (petWin && !petWin.isDestroyed()) {
    petWin.webContents.send('pet:event', event)
  }
}

export function notifyPet(
  message: string,
  opts?: { celebrate?: boolean; chatPrompt?: boolean; chatFocus?: boolean }
): void {
  sendPetEvent({
    message,
    celebrate: opts?.celebrate,
    chatPrompt: opts?.chatPrompt,
    chatFocus: opts?.chatFocus
  })
}

export function broadcastData(what: string): void {
  if (dashWin && !dashWin.isDestroyed()) {
    dashWin.webContents.send('data-changed', what)
  }
}

export function markQuitting(): void {
  quitting = true
}
