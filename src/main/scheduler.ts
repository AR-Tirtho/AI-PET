import { getSettings } from './settings'
import { hasKey } from './secrets'
import { generateDigest } from './ai/digest'
import { generateWeeklyReport } from './ai/skills'
import { generateLinkedinDrafts } from './ai/linkedin'
import { AiError } from './ai/client'
import { collectDay } from './insights/aggregate'
import { getDigest, getReport, pruneEvents } from './db/queries'
import { broadcastData, notifyPet } from './windows'
import { DAY_MS, addDays, prettyDate, weekRange, ymd } from './util/dates'
import type { DailyDigest } from '../shared/types'

const RETRY_MS = 30 * 60 * 1000

let timer: NodeJS.Timeout | null = null
let lastPruneDate = ''
const digestRetry = new Map<string, number>()
const digestSkipped = new Set<string>()
const pendingLinkedin = new Map<string, string[]>()
const linkedinRetry = new Map<string, number>()
const weeklyRetry = new Map<string, number>()
const weeklyDraftRetry = new Map<string, number>()

function aiReady(): boolean {
  const s = getSettings()
  if (!s.aiModel) return false
  if (!hasKey(s.aiProvider)) return false
  if (s.aiProvider === 'openai' && !s.aiBaseUrl) return false
  return true
}

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

function pruneIfNeeded(now: Date): void {
  const today = ymd(now)
  if (lastPruneDate === today) return
  lastPruneDate = today
  try {
    const cutoff = now.getTime() - getSettings().retentionDays * DAY_MS
    pruneEvents(cutoff)
  } catch (err) {
    console.warn('[scheduler] prune failed:', errMsg(err))
  }
}

async function tryDigest(dateStr: string, isToday: boolean): Promise<void> {
  if (digestSkipped.has(dateStr)) return
  const existing = getDigest(dateStr)
  if (existing) {
    digestSkipped.add(dateStr)
    await tryAutoLinkedin(existing.date, existing.topics)
    return
  }
  const next = digestRetry.get(dateStr)
  if (next && next > Date.now()) return

  if (!isToday) {
    try {
      if (collectDay(dateStr).summary.totalMinutes < 1) {
        digestSkipped.add(dateStr)
        return
      }
    } catch {
      return
    }
  }

  try {
    const digest = await generateDigest(dateStr)
    digestSkipped.add(dateStr)
    digestRetry.delete(dateStr)
    broadcastData('digest')
    const label = isToday ? 'Today' : prettyDate(dateStr)
    notifyPet(`${label}'s digest is ready — click me to read it.`, { celebrate: true })
    await tryAutoLinkedin(digest.date, digest.topics)
  } catch (err) {
    if (err instanceof AiError && err.code === 'no-data') {
      if (!isToday) digestSkipped.add(dateStr)
      return
    }
    digestRetry.set(dateStr, Date.now() + RETRY_MS)
    console.warn(`[scheduler] digest for ${dateStr} failed:`, errMsg(err))
  }
}

async function tryAutoLinkedin(dateStr: string, topics: string[]): Promise<void> {
  if (!getSettings().linkedinEnabled || !topics.length) {
    pendingLinkedin.delete(dateStr)
    return
  }
  const next = linkedinRetry.get(dateStr)
  if (next && next > Date.now()) return
  try {
    const res = await generateLinkedinDrafts('auto', dateStr)
    pendingLinkedin.delete(dateStr)
    linkedinRetry.delete(dateStr)
    if (res.drafts.length) {
      broadcastData('linkedin')
      notifyPet(`I drafted a LinkedIn post about "${res.drafts[0].topic}". Review it in the dashboard.`)
    }
  } catch (err) {
    if (err instanceof AiError && ['disabled', 'no-topic', 'no-data', 'no-key', 'no-model'].includes(err.code)) {
      pendingLinkedin.delete(dateStr)
      return
    }
    pendingLinkedin.set(dateStr, topics)
    linkedinRetry.set(dateStr, Date.now() + RETRY_MS)
    console.warn('[scheduler] auto LinkedIn draft failed:', errMsg(err))
  }
}

async function runDigestJobs(now: Date): Promise<void> {
  const settings = getSettings()
  if (!settings.digestEnabled) return
  const today = ymd(now)
  const yesterday = ymd(addDays(now, -1))

  await tryDigest(yesterday, false)
  if (now.getHours() >= settings.digestHour) {
    await tryDigest(today, true)
  }

  for (const [dateStr, topics] of [...pendingLinkedin.entries()]) {
    await tryAutoLinkedin(dateStr, topics)
  }
}

async function tryWeeklyLinkedin(reportWeek: string): Promise<void> {
  if (!getSettings().linkedinEnabled) return
  const next = weeklyDraftRetry.get(reportWeek)
  if (next && next > Date.now()) return
  try {
    const res = await generateLinkedinDrafts('weekly')
    weeklyDraftRetry.delete(reportWeek)
    if (res.drafts.length) {
      broadcastData('linkedin')
      notifyPet('Your weekly LinkedIn roundup draft is ready for review.')
    }
  } catch (err) {
    if (err instanceof AiError && ['disabled', 'no-report', 'no-key', 'no-model', 'no-draft'].includes(err.code)) return
    weeklyDraftRetry.set(reportWeek, Date.now() + RETRY_MS)
    console.warn('[scheduler] weekly LinkedIn draft failed:', errMsg(err))
  }
}

async function runWeeklyJobs(now: Date): Promise<void> {
  const day = now.getDay()
  let target: Date | null = null
  if (day === 5 && now.getHours() >= 18) target = now
  else if (day === 6) target = addDays(now, -1)
  else if (day === 0) target = addDays(now, -2)
  if (!target) return

  const range = weekRange(target)
  const week = range.key
  const report = getReport(week)

  if (!report) {
    const next = weeklyRetry.get(week)
    if (next && next > Date.now()) return
    try {
      const created = await generateWeeklyReport(target)
      weeklyRetry.delete(week)
      broadcastData('skills')
      notifyPet('Your weekly skills report is ready — check the Skills tab.', { celebrate: true })
      await tryWeeklyLinkedin(created.week)
    } catch (err) {
      weeklyRetry.set(week, Date.now() + RETRY_MS)
      console.warn('[scheduler] weekly report failed:', errMsg(err))
    }
  } else {
    await tryWeeklyLinkedin(report.week)
  }
}

async function tick(): Promise<void> {
  try {
    const now = new Date()
    pruneIfNeeded(now)
    if (!aiReady()) return
    await runDigestJobs(now)
    await runWeeklyJobs(now)
  } catch (err) {
    console.error('[scheduler] tick error:', err)
  }
}

export function startScheduler(): void {
  if (timer) clearInterval(timer)
  timer = setInterval(() => void tick(), 60_000)
  setTimeout(() => void tick(), 10_000)
}

export function stopScheduler(): void {
  if (timer) clearInterval(timer)
  timer = null
}

export function currentDigestLabel(): string {
  return prettyDate(ymd(new Date()))
}
