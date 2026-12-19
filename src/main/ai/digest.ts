import { resolveAiConfig } from './config'
import { aiGenerateJson, AiError } from './client'
import { digestSystemPrompt, digestUserPrompt, type DigestPromptInput } from './prompts'
import { collectDay } from '../insights/aggregate'
import { saveDigest } from '../db/queries'
import { getSettings } from '../settings'
import { sendPetEvent } from '../windows'
import { CATEGORY_LABELS, type DailyDigest } from '../../shared/types'

interface DigestAi {
  headline?: unknown
  summary?: unknown
  workMood?: unknown
  highlights?: unknown
  suggestions?: unknown
  topics?: unknown
}

function strArray(v: unknown, max: number): string[] {
  if (!Array.isArray(v)) return []
  return v
    .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    .map((x) => x.trim())
    .slice(0, max)
}

export async function generateDigest(dateStr: string): Promise<DailyDigest> {
  const cfg = resolveAiConfig()
  const day = collectDay(dateStr)
  if (day.summary.totalMinutes < 1) {
    throw new AiError(`No tracked activity for ${dateStr} yet.`, 'no-data')
  }

  const settings = getSettings()
  const input: DigestPromptInput = {
    date: dateStr,
    totalMinutes: day.summary.totalMinutes,
    categories: day.summary.categories.map((c) => ({
      category: CATEGORY_LABELS[c.category],
      minutes: c.minutes
    })),
    topApps: day.summary.topApps,
    keywords: day.summary.topKeywords,
    skillSignals: day.skillMentions,
    sessions: day.summary.sessions,
    longestFocusMinutes: day.summary.longestFocusMinutes,
    switches: day.summary.switches,
    ...(settings.sendRawTitles ? { allowedTitles: day.titles.slice(0, 60) } : {})
  }

  sendPetEvent({ aiBusy: true })
  try {
    const ai = await aiGenerateJson<DigestAi>(cfg, {
      system: digestSystemPrompt(),
      user: digestUserPrompt(input),
      temperature: 0.4,
      maxTokens: 2048
    })

    const digest: DailyDigest = {
      date: dateStr,
      generatedAt: Date.now(),
      headline:
        typeof ai.headline === 'string' && ai.headline.trim()
          ? ai.headline.trim().slice(0, 120)
          : 'A day of network work',
      summary: typeof ai.summary === 'string' ? ai.summary.trim() : '',
      workMood: typeof ai.workMood === 'string' && ai.workMood.trim() ? ai.workMood.trim() : 'balanced',
      highlights: strArray(ai.highlights, 5),
      suggestions: strArray(ai.suggestions, 3),
      topics: strArray(ai.topics, 3),
      stats: day.summary
    }
    saveDigest(digest)
    return digest
  } finally {
    sendPetEvent({ aiBusy: false })
  }
}
