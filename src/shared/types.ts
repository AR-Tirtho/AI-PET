export type Category =
  | 'network-ops'
  | 'troubleshooting'
  | 'monitoring'
  | 'coding'
  | 'learning'
  | 'documentation'
  | 'communication'
  | 'meetings'
  | 'browsing'
  | 'entertainment'
  | 'other'

export const CATEGORY_LABELS: Record<Category, string> = {
  'network-ops': 'Network Ops',
  troubleshooting: 'Troubleshooting',
  monitoring: 'Monitoring',
  coding: 'Coding / Automation',
  learning: 'Learning',
  documentation: 'Documentation',
  communication: 'Communication',
  meetings: 'Meetings',
  browsing: 'Browsing',
  entertainment: 'Entertainment',
  other: 'Other'
}

export const CATEGORY_COLORS: Record<Category, string> = {
  'network-ops': '#38bdf8',
  troubleshooting: '#f87171',
  monitoring: '#a78bfa',
  coding: '#34d399',
  learning: '#fbbf24',
  documentation: '#94a3b8',
  communication: '#fb923c',
  meetings: '#f472b6',
  browsing: '#60a5fa',
  entertainment: '#f43f5e',
  other: '#64748b'
}

export type AiProvider = 'gemini' | 'openai'

export type PetSpecies = 'cat' | 'dog' | 'bird' | 'bunny'

export const PET_SPECIES: { id: PetSpecies; label: string; description: string }[] = [
  { id: 'cat', label: 'Cat', description: 'Curious, cozy and a little dramatic.' },
  { id: 'dog', label: 'Dog', description: 'Happy, loyal and always ready to help.' },
  { id: 'bird', label: 'Bird', description: 'Bright, chatty and quick on its feet.' },
  { id: 'bunny', label: 'Bunny', description: 'Soft, calm and quietly encouraging.' }
]

export interface AppSettings {
  aiProvider: AiProvider
  aiModel: string
  aiBaseUrl: string
  petName: string
  petSpecies: PetSpecies
  autostart: boolean
  trackingPaused: boolean
  extraBlocklist: string[]
  retentionDays: number
  linkedinEnabled: boolean
  linkedinTone: 'professional' | 'casual' | 'story'
  digestEnabled: boolean
  digestHour: number
  sanitize: boolean
  sendRawTitles: boolean
}

export interface ModelInfo {
  id: string
  displayName: string
}

export interface ActivityEvent {
  id: number
  app: string
  title: string
  category: Category
  startTs: number
  endTs: number
}

export interface TrackerStatus {
  paused: boolean
  idleSeconds: number
  currentApp: string
  currentTitle: string
  currentCategory: Category | null
  sessionMinutes: number
}

export interface CategoryMinutes {
  category: Category
  minutes: number
}

export interface AppMinutes {
  app: string
  minutes: number
}

export interface DaySummary {
  date: string
  totalMinutes: number
  categories: CategoryMinutes[]
  topApps: AppMinutes[]
  topKeywords: { word: string; count: number }[]
  sessions: number
  longestFocusMinutes: number
  switches: number
}

export interface DailyDigest {
  date: string
  generatedAt: number
  headline: string
  summary: string
  workMood: string
  highlights: string[]
  suggestions: string[]
  topics: string[]
  stats: DaySummary
}

export interface SkillScore {
  skill: string
  level: number
  confidence: number
  evidence: string[]
  delta: number | null
}

export interface PassionMetrics {
  learningRatio: number
  curiosity: number
  consistency: number
  focusDepth: number
  notes: string[]
}

export interface WeeklyReport {
  week: string
  weekStart: string
  weekEnd: string
  generatedAt: number
  summary: string
  scores: SkillScore[]
  passion: PassionMetrics
  focusNext: string[]
  totalMinutes: number
  activeDays: number
}

export type DraftStatus = 'draft' | 'used' | 'dismissed'

export interface LinkedinDraft {
  id: number
  createdAt: number
  topic: string
  content: string
  status: DraftStatus
  source: 'topic' | 'weekly'
}

export interface ChatMessage {
  id: number
  role: 'user' | 'assistant'
  content: string
  createdAt: number
}

export interface DayActivity {
  date: string
  minutes: number
  byCategory: Partial<Record<Category, number>>
}

export interface PetEvent {
  activity?: 'active' | 'idle'
  aiBusy?: boolean
  message?: string
  celebrate?: boolean
  chatPrompt?: boolean
  chatFocus?: boolean
  species?: PetSpecies
}

export interface AppInfo {
  version: string
  platform: string
  dbPath: string
  userData: string
}

export interface DashboardNav {
  page: DashboardPage
}

export type DashboardPage = 'overview' | 'skills' | 'linkedin' | 'chat' | 'settings'

export interface PetApi {
  getSettings(): Promise<AppSettings>
  updateSettings(patch: Partial<AppSettings>): Promise<AppSettings>
  hasApiKey(provider?: AiProvider): Promise<boolean>
  saveApiKey(provider: AiProvider, key: string, baseUrl?: string): Promise<{ ok: boolean; error?: string }>
  clearApiKey(provider?: AiProvider): Promise<void>
  listModels(provider: AiProvider, key?: string, baseUrl?: string): Promise<{ ok: boolean; models?: ModelInfo[]; error?: string }>
  testAi(provider: AiProvider, model: string, key?: string, baseUrl?: string): Promise<{ ok: boolean; error?: string }>

  trackerStatus(): Promise<TrackerStatus>
  setTrackingPaused(paused: boolean): Promise<void>
  getToday(): Promise<{ events: ActivityEvent[]; summary: DaySummary; digest: DailyDigest | null }>
  getRange(days: number): Promise<DayActivity[]>
  generateDigest(date?: string): Promise<{ ok: boolean; digest?: DailyDigest; error?: string }>
  getDigest(date: string): Promise<DailyDigest | null>

  getLatestSkills(): Promise<WeeklyReport | null>
  getSkillsHistory(): Promise<WeeklyReport[]>
  generateSkills(): Promise<{ ok: boolean; report?: WeeklyReport; error?: string }>

  getDrafts(): Promise<LinkedinDraft[]>
  generateLinkedin(mode: 'manual' | 'weekly'): Promise<{ ok: boolean; drafts?: LinkedinDraft[]; note?: string; error?: string }>
  updateDraft(id: number, patch: { content?: string; status?: DraftStatus }): Promise<void>

  getChat(): Promise<ChatMessage[]>
  sendChat(text: string): Promise<{ ok: boolean; reply?: string; error?: string }>
  clearChat(): Promise<void>

  openDashboard(page?: DashboardPage): Promise<void>
  getAppInfo(): Promise<AppInfo>
  setAutostart(on: boolean): Promise<boolean>
  getAutostart(): Promise<boolean>
  quitApp(): Promise<void>

  onPetEvent(cb: (e: PetEvent) => void): () => void
  onPetCursor(cb: (point: { x: number; y: number }) => void): () => void
  onDataChanged(cb: (what: string) => void): () => void
  onNavigate(cb: (nav: DashboardNav) => void): () => void

  petSetInteractive(interactive: boolean): void
  petSetInputMode(active: boolean, focus?: boolean): Promise<void>
  petAction(action: 'open-dashboard' | 'open-chat' | 'start-chat' | 'context-menu' | 'dismiss-bubble'): void
  dashboardMinimize(): void
}
