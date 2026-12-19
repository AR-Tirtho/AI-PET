import { resolveAiConfig } from './config'
import { aiGenerateJson, AiError } from './client'
import {
  linkedinSystemPrompt,
  linkedinTopicsUserPrompt,
  linkedinWeeklyUserPrompt,
  type LinkedinTopicsInput,
  type LinkedinWeeklyInput
} from './prompts'
import {
  getDigest,
  getDigestsFrom,
  getRecentDigests,
  getReports,
  getTopicLastUsed,
  hasWeeklyDraftSince,
  insertDraft,
  touchTopic
} from '../db/queries'
import { getSettings } from '../settings'
import { sendPetEvent } from '../windows'
import { CATEGORY_LABELS, type DailyDigest, type LinkedinDraft } from '../../shared/types'
import { addDays, ymd } from '../util/dates'

export type LinkedinMode = 'auto' | 'manual' | 'weekly'

export interface LinkedinDraftResult {
  drafts: LinkedinDraft[]
  note?: string
}

interface LinkedinAi {
  drafts?: { topic?: unknown; content?: unknown }[]
}

interface ParsedDraft {
  topic: string
  content: string
}

const AUTO_NOVELTY_DAYS = 14
const MANUAL_NOVELTY_DAYS = 7
const DAY_MS = 24 * 60 * 60 * 1000

export function normalizeTopicKey(topic: string): string {
  return topic
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
}

function parseDrafts(raw: unknown): ParsedDraft[] {
  if (!Array.isArray(raw)) return []
  const out: ParsedDraft[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as { topic?: unknown; content?: unknown }
    const content = typeof rec.content === 'string' ? rec.content.trim() : ''
    if (content.length < 20) continue
    const topic =
      typeof rec.topic === 'string' && rec.topic.trim() ? rec.topic.trim().slice(0, 80) : 'Work notes'
    out.push({ topic, content: content.slice(0, 4000) })
  }
  return out
}

function statsSummaryOf(digests: DailyDigest[]): LinkedinTopicsInput['statsSummary'] {
  return digests.map((d) => ({
    date: d.date,
    totalMinutes: d.stats.totalMinutes,
    categories: d.stats.categories.map((c) => ({
      category: CATEGORY_LABELS[c.category],
      minutes: c.minutes
    })),
    topApps: d.stats.topApps
  }))
}

function recentKeywordsOf(digests: DailyDigest[]): string[] {
  const counts = new Map<string, number>()
  for (const d of digests) {
    for (const k of d.stats.topKeywords) {
      counts.set(k.word, (counts.get(k.word) || 0) + k.count)
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([word]) => word)
}

function pickDigest(dateStr?: string): DailyDigest | null {
  if (dateStr) return getDigest(dateStr)
  const today = getDigest(ymd(new Date()))
  if (today) return today
  return getRecentDigests(1)[0] || null
}

async function generateTopicDrafts(mode: 'auto' | 'manual', dateStr?: string): Promise<LinkedinDraftResult> {
  const settings = getSettings()
  const cfg = resolveAiConfig()
  const digest = pickDigest(dateStr)

  if (!digest) {
    throw new AiError(
      mode === 'auto'
        ? 'No daily digest is available to draft from yet.'
        : 'No daily digest exists yet. Generate today\'s digest on the Today tab first.',
      'no-data'
    )
  }

  if (!digest.topics.length) {
    return {
      drafts: [],
      note: 'Today\'s digest has no substantive work topic to post about yet.'
    }
  }

  const now = Date.now()
  const noveltyDays = mode === 'auto' ? AUTO_NOVELTY_DAYS : MANUAL_NOVELTY_DAYS
  const noveltyMs = noveltyDays * DAY_MS
  const seen = new Set<string>()
  const candidates: { topic: string; key: string }[] = []

  for (const topic of digest.topics) {
    const key = normalizeTopicKey(topic)
    if (!key || seen.has(key)) continue
    seen.add(key)
    const last = getTopicLastUsed(key)
    if (last !== null && now - last < noveltyMs) continue
    candidates.push({ topic, key })
  }

  if (!candidates.length) {
    return {
      drafts: [],
      note: `Those topics were already drafted within the last ${noveltyDays} days. Wait for fresh work to cover a new topic.`
    }
  }

  const recentDigests = [
    digest,
    ...getDigestsFrom(ymd(addDays(new Date(), -7))).filter((d) => d.date !== digest.date)
  ].slice(0, 4)

  const input: LinkedinTopicsInput = {
    mode,
    candidates: candidates.map((c) => c.topic),
    evidenceHighlights: [...digest.highlights.slice(0, 5), digest.summary].filter(
      (h) => typeof h === 'string' && h.trim().length > 0
    ),
    recentKeywords: recentKeywordsOf(recentDigests),
    statsSummary: statsSummaryOf(recentDigests)
  }

  sendPetEvent({ aiBusy: true })
  let parsed: ParsedDraft[] = []
  try {
    const ai = await aiGenerateJson<LinkedinAi>(cfg, {
      system: linkedinSystemPrompt(settings.linkedinTone),
      user: linkedinTopicsUserPrompt(input),
      temperature: 0.65,
      maxTokens: 1800
    })
    parsed = parseDrafts(ai.drafts).slice(0, 2)
  } finally {
    sendPetEvent({ aiBusy: false })
  }

  if (!parsed.length) {
    return {
      drafts: [],
      note: 'The AI did not find enough substance in this digest for a new post. Try again after more real work.'
    }
  }

  const candidateKeys = new Set(candidates.map((c) => c.key))
  const drafts: LinkedinDraft[] = []
  const touched = new Set<string>()

  for (const p of parsed) {
    let key = normalizeTopicKey(p.topic)
    if (!candidateKeys.has(key)) {
      const normalizedOut = normalizeTopicKey(p.topic)
      const match = candidates.find(
        (c) =>
          c.key === normalizedOut ||
          normalizedOut.includes(c.key) ||
          c.key.includes(normalizedOut)
      )
      if (match) {
        key = match.key
      } else {
        const last = getTopicLastUsed(key)
        if (last !== null && now - last < noveltyMs) continue
      }
    }
    if (!key || touched.has(key)) continue

    const topic = candidates.find((c) => c.key === key)?.topic || p.topic
    const draft = insertDraft({ topic, content: p.content, source: 'topic', status: 'draft' })
    drafts.push(draft)
    touched.add(key)
    touchTopic(key, topic)
  }

  if (!drafts.length) {
    return {
      drafts: [],
      note: 'No new topic draft was produced. Try again once there is fresh work to write about.'
    }
  }

  return { drafts }
}

async function generateWeeklyDraft(): Promise<LinkedinDraftResult> {
  const settings = getSettings()
  const cfg = resolveAiConfig()
  const report = getReports()[0]
  if (!report) {
    throw new AiError('No weekly skills report yet. Generate one on the Skills tab first.', 'no-report')
  }

  if (hasWeeklyDraftSince(report.generatedAt)) {
    return { drafts: [], note: 'This week\'s roundup draft already exists.' }
  }

  const weekDigests = getDigestsFrom(report.weekStart).filter((d) => d.date <= report.weekEnd)
  const highlights = weekDigests.flatMap((d) => d.highlights).slice(0, 8)
  const topKeywords = recentKeywordsOf(weekDigests).slice(0, 12)
  const topSkills = [...report.scores]
    .sort((a, b) => b.level - a.level)
    .slice(0, 4)
    .map((s) => ({ skill: s.skill, level: s.level, delta: s.delta }))

  const input: LinkedinWeeklyInput = {
    week: report.week,
    reportSummary: report.summary,
    topSkills,
    focusNext: report.focusNext,
    highlights,
    topKeywords,
    totalMinutes: report.totalMinutes,
    activeDays: report.activeDays
  }

  sendPetEvent({ aiBusy: true })
  let parsed: ParsedDraft[] = []
  try {
    const ai = await aiGenerateJson<LinkedinAi>(cfg, {
      system: linkedinSystemPrompt(settings.linkedinTone),
      user: linkedinWeeklyUserPrompt(input),
      temperature: 0.65,
      maxTokens: 1200
    })
    parsed = parseDrafts(ai.drafts).slice(0, 1)
  } finally {
    sendPetEvent({ aiBusy: false })
  }

  if (!parsed.length) {
    throw new AiError('The AI did not return a usable weekly roundup draft. Try again later.', 'no-draft')
  }

  const p = parsed[0]
  const draft = insertDraft({
    topic: p.topic && p.topic !== 'Work notes' ? p.topic : 'Weekly roundup',
    content: p.content,
    source: 'weekly',
    status: 'draft'
  })
  return { drafts: [draft] }
}

export async function generateLinkedinDrafts(
  mode: LinkedinMode,
  dateStr?: string
): Promise<LinkedinDraftResult> {
  const settings = getSettings()
  if (!settings.linkedinEnabled) {
    throw new AiError('LinkedIn drafting is turned off. Enable it in Settings to create drafts.', 'disabled')
  }
  if (mode === 'weekly') return generateWeeklyDraft()
  return generateTopicDrafts(mode, dateStr)
}
