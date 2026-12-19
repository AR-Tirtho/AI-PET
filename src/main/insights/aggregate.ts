import { getEventsBetween } from '../db/queries'
import { DEEP_WORK_CATEGORIES, FOCUS_CATEGORIES } from '../tracker/categorize'
import { extractKeywords } from '../tracker/keywords'
import { countSkillMentions } from '../skills/taxonomy'
import { endOfDay, parseYmd, startOfDay, ymd } from '../util/dates'
import type {
  ActivityEvent,
  AppMinutes,
  Category,
  CategoryMinutes,
  DaySummary
} from '../../shared/types'

const GAP_MS = 2 * 60 * 1000

function aggregateEvents(events: ActivityEvent[]) {
  const byCategory = new Map<Category, number>()
  const byApp = new Map<string, number>()
  let totalMs = 0

  for (const e of events) {
    const ms = Math.max(0, e.endTs - e.startTs)
    if (ms < 1000) continue
    totalMs += ms
    byCategory.set(e.category, (byCategory.get(e.category) || 0) + ms)
    byApp.set(e.app, (byApp.get(e.app) || 0) + ms)
  }

  const categories: CategoryMinutes[] = [...byCategory.entries()]
    .map(([category, ms]) => ({ category, minutes: Math.round(ms / 6000) / 10 }))
    .sort((a, b) => b.minutes - a.minutes)

  const topApps: AppMinutes[] = [...byApp.entries()]
    .map(([app, ms]) => ({ app, minutes: Math.round(ms / 6000) / 10 }))
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, 6)

  let longestFocusMs = 0
  let groupStart = 0
  let groupEnd = 0
  let groupFocus = false
  let switches = 0
  let prevCat: Category | null = null

  for (const e of events) {
    if (e.endTs - e.startTs < 1000) continue
    if (prevCat !== null && prevCat !== e.category) switches++
    prevCat = e.category
    const isFocus = FOCUS_CATEGORIES.includes(e.category)
    if (isFocus) {
      if (groupFocus && e.startTs - groupEnd <= GAP_MS) {
        groupEnd = Math.max(groupEnd, e.endTs)
      } else {
        groupStart = e.startTs
        groupEnd = e.endTs
        groupFocus = true
      }
      const dur = groupEnd - groupStart
      if (dur > longestFocusMs) longestFocusMs = dur
    } else {
      groupFocus = false
    }
  }

  return {
    totalMinutes: Math.round(totalMs / 6000) / 10,
    categories,
    topApps,
    longestFocusMinutes: Math.round(longestFocusMs / 6000) / 10,
    switches,
    sessions: events.filter((e) => e.endTs - e.startTs >= 1000).length
  }
}

export interface DayData {
  date: string
  events: ActivityEvent[]
  summary: DaySummary
  titles: string[]
  skillMentions: Record<string, number>
}

export function collectDay(dateStr: string): DayData {
  const day = parseYmd(dateStr)
  const start = startOfDay(day)
  const end = endOfDay(day)
  const events = getEventsBetween(start, end)
  const titles = events.map((e) => e.title)
  const agg = aggregateEvents(events)
  const summary: DaySummary = {
    date: dateStr,
    totalMinutes: agg.totalMinutes,
    categories: agg.categories,
    topApps: agg.topApps,
    topKeywords: extractKeywords(titles, 12),
    sessions: agg.sessions,
    longestFocusMinutes: agg.longestFocusMinutes,
    switches: agg.switches
  }
  return { date: dateStr, events, summary, titles, skillMentions: countSkillMentions(titles) }
}

export interface RangeData {
  startMs: number
  endMs: number
  events: ActivityEvent[]
  titles: string[]
  totalMinutes: number
  categories: CategoryMinutes[]
  topApps: AppMinutes[]
  topKeywords: { word: string; count: number }[]
  skillMentions: Record<string, number>
  activeDays: number
  longestFocusMinutes: number
  dayMinutes: { date: string; minutes: number; topCategory: Category | null }[]
}

export function collectRange(startMs: number, endMs: number): RangeData {
  const events = getEventsBetween(startMs, endMs)
  const titles = events.map((e) => e.title)
  const agg = aggregateEvents(events)

  const dayMap = new Map<string, { ms: number; cats: Map<Category, number> }>()
  for (const e of events) {
    const ms = Math.max(0, e.endTs - e.startTs)
    if (ms < 1000) continue
    const key = ymd(new Date(e.startTs))
    let entry = dayMap.get(key)
    if (!entry) {
      entry = { ms: 0, cats: new Map() }
      dayMap.set(key, entry)
    }
    entry.ms += ms
    entry.cats.set(e.category, (entry.cats.get(e.category) || 0) + ms)
  }

  const dayMinutes = [...dayMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, v]) => {
      let top: Category | null = null
      let best = 0
      for (const [c, ms] of v.cats) {
        if (ms > best) {
          best = ms
          top = c
        }
      }
      return { date, minutes: Math.round(v.ms / 6000) / 10, topCategory: top }
    })

  const activeDays = dayMinutes.filter((d) => d.minutes >= 1).length

  return {
    startMs,
    endMs,
    events,
    titles,
    totalMinutes: agg.totalMinutes,
    categories: agg.categories,
    topApps: agg.topApps,
    topKeywords: extractKeywords(titles, 15),
    skillMentions: countSkillMentions(titles),
    activeDays,
    longestFocusMinutes: agg.longestFocusMinutes,
    dayMinutes
  }
}

export { DEEP_WORK_CATEGORIES }
