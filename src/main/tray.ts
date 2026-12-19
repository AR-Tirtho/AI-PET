import { Menu, Tray, nativeImage } from 'electron'
import { resourcePath } from './paths'

export interface TrayActions {
  openDashboard: () => void
  openChat: () => void
  openSettings: () => void
  togglePause: () => void
  generateDigest: () => void
  draftLinkedin: () => void
  isPaused: () => boolean
  quit: () => void
}

let tray: Tray | null = null
let actions: TrayActions | null = null

function buildTemplate(a: TrayActions): Electron.MenuItemConstructorOptions[] {
  const paused = a.isPaused()
  return [
    { label: 'Open Dashboard', click: () => a.openDashboard() },
    { label: 'Chat with Pet', click: () => a.openChat() },
    { label: paused ? 'Resume Tracking' : 'Pause Tracking', click: () => a.togglePause() },
    { type: 'separator' },
    { label: "Generate Today's Digest", click: () => a.generateDigest() },
    { label: 'Draft a LinkedIn Post', click: () => a.draftLinkedin() },
    { label: 'Settings…', click: () => a.openSettings() },
    { type: 'separator' },
    { label: 'Quit AI Pet', click: () => a.quit() }
  ]
}

export function setupTray(a: TrayActions): void {
  actions = a
  const image = nativeImage.createFromPath(resourcePath('tray.png'))
  tray = new Tray(image.isEmpty() ? nativeImage.createEmpty() : image)
  tray.setToolTip('AI Pet')
  tray.on('click', () => a.openDashboard())
  refreshTray()
}

export function refreshTray(): void {
  if (!tray || !actions) return
  tray.setContextMenu(Menu.buildFromTemplate(buildTemplate(actions)))
}

export function popupPetMenu(): void {
  if (!actions) return
  Menu.buildFromTemplate(buildTemplate(actions)).popup()
}
