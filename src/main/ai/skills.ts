import { resolveAiConfig } from './config'
import { aiGenerateJson, AiError } from './client'
import { skillsSystemPrompt, skillsUserPrompt, type SkillsPromptInput } from './prompts'
import { collectRange } from '../insights/aggregate'
import { getLatestReportBefore, saveReport } from '../db/queries'
import { getSettings } from '../settings'
import { sendPetEvent } from '../windows'
import { SKILL_NAMES } from '../skills/taxonomy'
import { weekRange } from '../util/dates'
import { CATEGORY_LABELS, type PassionMetrics, type SkillScore, type WeeklyReport } from '../../shared/types'

interface SkillsAi {
  summary?: unknown
  scores?: { skill?: unknown; level?: unknown; confidence?: unknown; evidence?: unknown }[]
  passion?: {
    learningRatio?: unknown
    curiosity?: unknown
    consistency?: unknown
    focusDepth?: unknown
    notes?: unknown
  }
  focusNext?: unknown
}

function clamp(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

function strArray(v: unknown, max: number): string[] {
  if (!Array.isArray(v)) return []
  return v
    .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    .map((x) => x.trim())
    .slice(0, max)
}

export async function generateWeeklyReport(refDate = new Date()): Promise<WeeklyReport> {
  const cfg = resolveAiConfig()
  const settings = getSettings()
  const range = weekRange(refDate)
  const startMs = range.monday.getTime()
  const endMs = Math.min(range.nextMonday.getTime(), Date.now() + 60_000)
  const data = collectRange(startMs, endMs)

  if (data.totalMinutes < 5) {
    throw new AiError('Not enough tracked activity this week yet to build a skills report.', 'no-data')
  }

  const previousReport = getLatestReportBefore(range.key)
  const previous = previousReport ? previousReport.scores.map((s) => ({ skill: s.skill, level: s.level })) : []
  const prevBySkill = new Map(previous.map((p) => [p.skill.toLowerCase(), p.level]))

  const input: SkillsPromptInput = {
    week: range.key,
    weekStart: range.weekStart,
    weekEnd: range.weekEnd,
    totalMinutes: data.totalMinutes,
    activeDays: data.activeDays,
    categories: data.categories.map((c) => ({ label: CATEGORY_LABELS[c.category], minutes: c.minutes })),
    topApps: data.topApps,
    keywords: data.topKeywords,
    skillMentions: data.skillMentions,
    previous,
    dayBreakdown: data.dayMinutes.map((d) => ({
      date: d.date,
      minutes: d.minutes,
      topCategory: d.topCategory ? CATEGORY_LABELS[d.topCategory] : null
    })),
    ...(settings.sendRawTitles ? { allowedTitles: data.titles.slice(0, 80) } : {})
  }

  sendPetEvent({ aiBusy: true })
  try {
    const ai = await aiGenerateJson<SkillsAi>(cfg, {
      system: skillsSystemPrompt(),
      user: skillsUserPrompt(input),
      temperature: 0.3,
      maxTokens: 3200
    })

    const aiScores = Array.isArray(ai.scores) ? ai.scores : []
    const scores: SkillScore[] = SKILL_NAMES.map((name) => {
      const lower = name.toLowerCase()
      const found =
        aiScores.find((s) => typeof s?.skill === 'string' && s.skill.trim().toLowerCase() === lower) ||
        aiScores.find((s) => {
          if (typeof s?.skill !== 'string') return false
          const cand = s.skill.trim().toLowerCase()
          const head = lower.split(/\s+/)[0]
          return cand === head || cand.startsWith(head + ' ') || lower.startsWith(cand)
        })

      const prevLevel = prevBySkill.get(lower)
      if (!found) {
        return {
          skill: name,
          level: 2,
          confidence: 0.15,
          evidence: ['No strong evidence for this skill was detected this week.'],
          delta: prevLevel !== undefined ? round1(2 - prevLevel) : null
        }
      }

      const level = round1(clamp(found.level, 1, 5, 2.5))
      const confidence = Math.round(clamp(found.confidence, 0, 1, 0.3) * 100) / 100
      const evidence = strArray(found.evidence, 3)
      return {
        skill: name,
        level,
        confidence,
        evidence: evidence.length ? evidence : ['Based on aggregated weekly activity signals.'],
        delta: prevLevel !== undefined ? round1(level - prevLevel) : null
      }
    })

    const p = ai.passion || {}
    const passion: PassionMetrics = {
      learningRatio: Math.round(clamp(p.learningRatio, 0, 1, 0.1) * 100) / 100,
      curiosity: Math.round(clamp(p.curiosity, 0, 1, 0.4) * 100) / 100,
      consistency: Math.round(clamp(p.consistency, 0, 1, Math.min(1, data.activeDays / 5)) * 100) / 100,
      focusDepth: Math.round(clamp(p.focusDepth, 0, 1, Math.min(1, data.longestFocusMinutes / 90)) * 100) / 100,
      notes: strArray(p.notes, 3)
    }

    const focusNext = strArray(ai.focusNext, 4)
    const report: WeeklyReport = {
      week: range.key,
      weekStart: range.weekStart,
      weekEnd: range.weekEnd,
      generatedAt: Date.now(),
      summary: typeof ai.summary === 'string' ? ai.summary.trim() : '',
      scores,
      passion,
      focusNext: focusNext.length ? focusNext : ['Keep logging your work this week to strengthen next week\'s assessment.'],
      totalMinutes: data.totalMinutes,
      activeDays: data.activeDays
    }

    saveReport(report)
    return report
  } finally {
    sendPetEvent({ aiBusy: false })
  }
}
