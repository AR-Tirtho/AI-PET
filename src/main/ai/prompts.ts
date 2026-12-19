import { SKILL_NAMES } from '../skills/taxonomy'
import type { AppSettings } from '../../shared/types'

export const ROLE_CONTEXT =
  'About the user: they are a network engineer working at a nationwide ISP in Bangladesh. Their typical work involves routing & switching (BGP, OSPF, MPLS, VLANs), ISP and core network operations (OLT/ONT, upstream/peering, transmission, backhaul), monitoring (SNMP, Grafana, Zabbix, NMS), troubleshooting and incident response, Linux/CLI work, and automation (Python, Ansible). They care about growing their technical skills and their professional presence on LinkedIn.'

export interface DigestPromptInput {
  date: string
  totalMinutes: number
  categories: { category: string; minutes: number }[]
  topApps: { app: string; minutes: number }[]
  keywords: { word: string; count: number }[]
  skillSignals: Record<string, number>
  sessions: number
  longestFocusMinutes: number
  switches: number
  allowedTitles?: string[]
}

export function digestSystemPrompt(): string {
  return `You are the analytical brain of a private desktop companion app called AI Pet.
${ROLE_CONTEXT}
You receive ONLY aggregated, anonymised activity statistics from the user's computer for one day (app names, category minutes, keyword counts, skill-keyword signal counts). Raw window titles are usually NOT included for privacy.
Write a short, accurate daily work digest. Never invent tasks, projects, numbers or meetings that are not supported by the data. If the evidence is thin, say so plainly.
Return ONLY valid JSON (no markdown fences) with exactly this shape:
{
  "headline": "short title of the day, max 80 characters",
  "summary": "2-3 sentences summarising how the day went professionally",
  "workMood": "one word: focused | fragmented | balanced | light",
  "highlights": ["3 to 5 concrete work highlights inferred strictly from the data"],
  "suggestions": ["1 to 3 practical suggestions for tomorrow"],
  "topics": ["0 to 3 short, specific work topic labels that would make a genuine LinkedIn post — only if real substantive work is visible, otherwise []"]
}
Categories used by the app: Network Ops, Troubleshooting, Monitoring, Coding / Automation, Learning, Documentation, Communication, Meetings, Browsing, Entertainment, Other.`
}

export function digestUserPrompt(input: DigestPromptInput): string {
  return `Daily activity data (all minutes are tracked time on the computer):\n${JSON.stringify(input, null, 2)}`
}

export interface SkillsPromptInput {
  week: string
  weekStart: string
  weekEnd: string
  totalMinutes: number
  activeDays: number
  categories: { label: string; minutes: number }[]
  topApps: { app: string; minutes: number }[]
  keywords: { word: string; count: number }[]
  skillMentions: Record<string, number>
  previous: { skill: string; level: number }[]
  dayBreakdown: { date: string; minutes: number; topCategory: string | null }[]
  allowedTitles?: string[]
}

export function skillsSystemPrompt(): string {
  return `You are a strict but encouraging technical skills assessor and career coach.
${ROLE_CONTEXT}
Assess the user's skills for ONE week using ONLY the supplied aggregated activity data. Evidence rules:
- Base every score on the provided signals (category minutes, skill-keyword counts, keywords, app usage). Never invent facts.
- If evidence for a skill is weak or missing, give a low confidence value and say so in the evidence.
- Be calibrated: most working engineers sit around 2.5-3.5. A 4+ requires strong, repeated evidence; a 5 requires exceptional evidence.
Scoring rubric for level (1.0 to 5.0):
1 = almost no exposure; 2 = basic / occasional; 3 = working level, regular independent use; 4 = strong, deep and frequent; 5 = expert, leads and optimises.
confidence is 0.0-1.0 and reflects how much evidence exists.
You MUST return a score for EVERY skill in this list, using these EXACT names:
${SKILL_NAMES.map((s) => `- ${s}`).join('\n')}
Also assess passion / engagement from behaviour:
- learningRatio: estimated share of tracked time spent learning (0-1)
- curiosity: breadth of exploration / new topics (0-1)
- consistency: how regularly the user worked across the week (0-1)
- focusDepth: based on the longest focus block relative to 90 minutes (0-1)
- notes: 1-3 short qualitative observations about their passion and drive
- focusNext: 2-4 concrete, specific next steps for the coming week
Return ONLY valid JSON (no markdown fences) with exactly this shape:
{
  "summary": "2-3 sentence overview of the week's growth",
  "scores": [
    { "skill": "EXACT SKILL NAME", "level": 3.2, "confidence": 0.6, "evidence": ["short evidence bullet", "another"] }
  ],
  "passion": {
    "learningRatio": 0.2, "curiosity": 0.6, "consistency": 0.8, "focusDepth": 0.5,
    "notes": ["short observation", "another"]
  },
  "focusNext": ["specific next step", "another"]
}`
}

export function skillsUserPrompt(input: SkillsPromptInput): string {
  return `Weekly aggregated activity data:\n${JSON.stringify(input, null, 2)}`
}

function toneDescription(tone: AppSettings['linkedinTone']): string {
  if (tone === 'casual') return 'casual, conversational and friendly'
  if (tone === 'story') return 'storytelling style — start with a specific moment from the work, then draw out the lesson'
  return 'professional, warm and credible — suitable for a network engineer talking to peers, recruiters and managers'
}

export function linkedinSystemPrompt(tone: AppSettings['linkedinTone']): string {
  return `You are an expert LinkedIn ghostwriter.
${ROLE_CONTEXT}
Write in the user's first-person voice. Tone: ${toneDescription(tone)}.
Rules:
- Ground every post ONLY in the supplied work evidence. Never invent projects, metrics, certifications, outages, employers or numbers.
- Make it specific and human: a strong hook, short paragraphs, a real insight or lesson, and a takeaway for the reader.
- Never include customer names, IP addresses, hostnames, passwords, internal confidential details or ticket IDs.
- Do not use emojis. Use at most 3 hashtags, at the end.
- Each post must be 80-180 words. Use line breaks between short paragraphs (encode as \\n in JSON).
Return ONLY valid JSON (no markdown fences): {"drafts":[{"topic":"short label","content":"post text"}]}`
}

export interface LinkedinTopicsInput {
  mode: string
  candidates: string[]
  evidenceHighlights: string[]
  recentKeywords: string[]
  statsSummary: { date: string; totalMinutes: number; categories: { category: string; minutes: number }[]; topApps: { app: string; minutes: number }[] }[]
}

export function linkedinTopicsUserPrompt(input: LinkedinTopicsInput): string {
  return `Create ${input.mode === 'weekly' ? 'ONE weekly roundup post' : '1 to 2 LinkedIn post drafts (one per topic, only for topics with real substance)'} from the following real work evidence. If a candidate topic has no real substance in the evidence, skip it instead of inventing details.\n${JSON.stringify(input, null, 2)}`
}

export interface LinkedinWeeklyInput {
  week: string
  reportSummary: string
  topSkills: { skill: string; level: number; delta: number | null }[]
  focusNext: string[]
  highlights: string[]
  topKeywords: string[]
  totalMinutes: number
  activeDays: number
}

export function linkedinWeeklyUserPrompt(input: LinkedinWeeklyInput): string {
  return `Create ONE weekly roundup LinkedIn post draft (topic label: "Weekly roundup") covering this week's work and growth. Ground it strictly in this evidence:\n${JSON.stringify(input, null, 2)}`
}

export interface ChatContext {
  petName: string
  today: {
    date: string
    totalMinutes: number
    categories: { category: string; minutes: number }[]
    topApps: { app: string; minutes: number }[]
    keywords: { word: string; count: number }[]
    digest: {
      headline: string
      summary: string
      highlights: string[]
      suggestions: string[]
    } | null
  }
  latestSkills: {
    week: string
    summary: string
    scores: { skill: string; level: number; delta: number | null }[]
    focusNext: string[]
  } | null
}

export function chatSystemPrompt(petName: string, context: ChatContext): string {
  return `You are ${petName}, a friendly pixel-art desktop pet living on the user's screen. You quietly track their work day using aggregated stats only — you cannot see their screen. You help them reflect, plan and write.
${ROLE_CONTEXT}
Style: warm, concise and practical. Plain text only — no markdown headings, no bullet symbols like *, no code fences, no emojis. Keep replies under 120 words unless the user asks for a drafting task or detailed explanation.
You can: explain their work patterns, suggest focus and break plans, recommend skill practice, and draft LinkedIn posts on request. If you draft a post, it is only a draft — the user must copy and post it themselves; you can never post anything to LinkedIn.
Never invent activity data that is not in the context. If data is empty, say that tracking has not captured much yet.
Latest local context (JSON):
${JSON.stringify(context, null, 2)}`
}
