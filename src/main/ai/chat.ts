import { resolveAiConfig } from './config'
import { aiGenerate, AiError } from './client'
import { chatSystemPrompt, type ChatContext } from './prompts'
import { collectDay } from '../insights/aggregate'
import {
  getChatMessages,
  getDigest,
  getReports,
  insertChatMessage
} from '../db/queries'
import { getSettings } from '../settings'
import { CATEGORY_LABELS } from '../../shared/types'
import { ymd } from '../util/dates'

const MAX_REPLY_WORDS_NOTE = 120

function buildContext(): ChatContext {
  const settings = getSettings()
  const today = ymd(new Date())
  const day = collectDay(today)
  const todayDigest = getDigest(today)
  const report = getReports()[0] || null

  return {
    petName: settings.petName || 'Pet',
    today: {
      date: today,
      totalMinutes: day.summary.totalMinutes,
      categories: day.summary.categories.map((c) => ({
        category: CATEGORY_LABELS[c.category],
        minutes: c.minutes
      })),
      topApps: day.summary.topApps,
      keywords: day.summary.topKeywords,
      digest: todayDigest
        ? {
            headline: todayDigest.headline,
            summary: todayDigest.summary,
            highlights: todayDigest.highlights,
            suggestions: todayDigest.suggestions
          }
        : null
    },
    latestSkills: report
      ? {
          week: report.week,
          summary: report.summary,
          scores: report.scores.map((s) => ({
            skill: s.skill,
            level: s.level,
            delta: s.delta
          })),
          focusNext: report.focusNext
        }
      : null
  }
}

export async function sendChatMessage(textInput: string): Promise<string> {
  const text = (textInput || '').trim().slice(0, 4000)
  if (!text) throw new AiError('Write a message first.', 'empty')

  const cfg = resolveAiConfig()
  const settings = getSettings()
  const petName = settings.petName || 'Pet'

  insertChatMessage('user', text)

  const context = buildContext()
  const history = getChatMessages(20)
    .slice(-20)
    .map((m) => `${m.role === 'user' ? 'User' : petName}: ${m.content.slice(0, 1500)}`)
    .join('\n')

  const system = chatSystemPrompt(petName, context)
  const user = `Conversation so far:\n${history}\n\nReply to the latest user message as ${petName}. Keep it under ${MAX_REPLY_WORDS_NOTE} words unless the user asked for a draft or a detailed explanation.`

  const reply = (await aiGenerate(cfg, {
    system,
    user,
    temperature: 0.6,
    maxTokens: 800
  })).trim()

  if (!reply) throw new AiError('The AI returned an empty reply. Try again.', 'empty')
  insertChatMessage('assistant', reply.slice(0, 4000))
  return reply
}
