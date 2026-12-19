import { contextBridge, ipcRenderer } from 'electron'
import type {
  AiProvider,
  DashboardNav,
  DashboardPage,
  DraftStatus,
  PetApi,
  PetEvent
} from '../shared/types'

const api: PetApi = {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  hasApiKey: (provider?: AiProvider) => ipcRenderer.invoke('secrets:has', provider),
  saveApiKey: (provider, key, baseUrl) => ipcRenderer.invoke('secrets:save', provider, key, baseUrl),
  clearApiKey: (provider) => ipcRenderer.invoke('secrets:clear', provider),
  listModels: (provider, key, baseUrl) => ipcRenderer.invoke('ai:listModels', provider, key, baseUrl),
  testAi: (provider, model, key, baseUrl) => ipcRenderer.invoke('ai:test', provider, model, key, baseUrl),

  trackerStatus: () => ipcRenderer.invoke('tracker:status'),
  setTrackingPaused: (paused) => ipcRenderer.invoke('tracker:pause', paused),
  getToday: () => ipcRenderer.invoke('data:today'),
  getRange: (days) => ipcRenderer.invoke('data:range', days),
  generateDigest: (date) => ipcRenderer.invoke('digest:generate', date),
  getDigest: (date) => ipcRenderer.invoke('digest:get', date),

  getLatestSkills: () => ipcRenderer.invoke('skills:latest'),
  getSkillsHistory: () => ipcRenderer.invoke('skills:history'),
  generateSkills: () => ipcRenderer.invoke('skills:generate'),

  getDrafts: () => ipcRenderer.invoke('linkedin:get'),
  generateLinkedin: (mode) => ipcRenderer.invoke('linkedin:generate', mode),
  updateDraft: (id, patch: { content?: string; status?: DraftStatus }) =>
    ipcRenderer.invoke('linkedin:update', id, patch),

  getChat: () => ipcRenderer.invoke('chat:get'),
  sendChat: (text) => ipcRenderer.invoke('chat:send', text),
  clearChat: () => ipcRenderer.invoke('chat:clear'),

  openDashboard: (page?: DashboardPage) => ipcRenderer.invoke('app:openDashboard', page),
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  setAutostart: (on) => ipcRenderer.invoke('app:autostart-set', on),
  getAutostart: () => ipcRenderer.invoke('app:autostart-get'),
  quitApp: () => ipcRenderer.invoke('app:quit'),

  onPetEvent: (cb: (e: PetEvent) => void) => {
    const listener = (_ev: unknown, e: PetEvent): void => cb(e)
    ipcRenderer.on('pet:event', listener)
    return () => ipcRenderer.removeListener('pet:event', listener)
  },
  onPetCursor: (cb: (point: { x: number; y: number }) => void) => {
    const listener = (_ev: unknown, point: { x: number; y: number }): void => cb(point)
    ipcRenderer.on('pet:cursor', listener)
    return () => ipcRenderer.removeListener('pet:cursor', listener)
  },
  onDataChanged: (cb: (what: string) => void) => {
    const listener = (_ev: unknown, what: string): void => cb(what)
    ipcRenderer.on('data-changed', listener)
    return () => ipcRenderer.removeListener('data-changed', listener)
  },
  onNavigate: (cb: (nav: DashboardNav) => void) => {
    const listener = (_ev: unknown, nav: DashboardNav): void => cb(nav)
    ipcRenderer.on('navigate', listener)
    return () => ipcRenderer.removeListener('navigate', listener)
  },

  petSetInteractive: (interactive: boolean) => ipcRenderer.send('pet:interactive', interactive),
  petSetInputMode: (active: boolean, focus?: boolean) =>
    ipcRenderer.invoke('pet:input-mode', active, focus),
  petAction: (action: 'open-dashboard' | 'open-chat' | 'start-chat' | 'context-menu' | 'dismiss-bubble') =>
    ipcRenderer.send('pet:action', action),
  dashboardMinimize: () => ipcRenderer.send('dashboard:minimize')
}

contextBridge.exposeInMainWorld('api', api)
