import type { AiProvider, ModelInfo } from '../../shared/types'

export class AiError extends Error {
  code: string
  constructor(message: string, code = 'ai-error') {
    super(message)
    this.name = 'AiError'
    this.code = code
  }
}

export interface AiRequest {
  system: string
  user: string
  json?: boolean
  temperature?: number
  maxTokens?: number
}

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta'

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function fetchWithRetry(url: string, init: RequestInit, retries = 2): Promise<Response> {
  let lastError: unknown
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, init)
      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        await sleep(res.status === 429 ? 3000 * (attempt + 1) : 1500 * (attempt + 1))
        continue
      }
      return res
    } catch (err) {
      lastError = err
      if (attempt < retries) {
        await sleep(2000 * (attempt + 1))
        continue
      }
    }
  }
  throw new AiError(
    `Network error: could not reach the AI service (${lastError instanceof Error ? lastError.message : 'unknown'}).`,
    'network'
  )
}

async function errorFromResponse(res: Response, providerLabel: string): Promise<AiError> {
  let detail = ''
  try {
    const body = (await res.json()) as {
      error?: { message?: string } | string
      message?: string
    }
    if (typeof body.error === 'string') detail = body.error
    else if (body.error?.message) detail = body.error.message
    else if (body.message) detail = body.message
  } catch {
    /* ignore */
  }
  if (res.status === 429) {
    return new AiError(`${providerLabel} rate limit reached. Will retry later. ${detail}`.trim(), 'rate-limit')
  }
  if (res.status === 401 || res.status === 403) {
    return new AiError(`${providerLabel} rejected the API key. Check it in Settings. ${detail}`.trim(), 'auth')
  }
  return new AiError(`${providerLabel} error (${res.status}). ${detail}`.trim(), 'http')
}

function extractText(parts: unknown): string {
  if (!Array.isArray(parts)) return ''
  return parts
    .filter((p): p is { text?: string; thought?: boolean } => !!p && typeof p === 'object')
    .filter((p) => !p.thought && typeof p.text === 'string')
    .map((p) => p.text as string)
    .join('')
}

async function geminiGenerate(cfg: { model: string; apiKey: string }, req: AiRequest): Promise<string> {
  const model = cfg.model.replace(/^models\//, '')
  const url = `${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`
  const body = {
    systemInstruction: { parts: [{ text: req.system }] },
    contents: [{ role: 'user', parts: [{ text: req.user }] }],
    generationConfig: {
      temperature: req.temperature ?? 0.5,
      maxOutputTokens: req.maxTokens ?? 4096,
      ...(req.json ? { responseMimeType: 'application/json' } : {})
    }
  }
  const res = await fetchWithRetry(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
  if (!res.ok) throw await errorFromResponse(res, 'Gemini')
  const json = (await res.json()) as {
    candidates?: { content?: { parts?: unknown }; finishReason?: string }[]
    promptFeedback?: { blockReason?: string }
  }
  const cand = json.candidates?.[0]
  const text = extractText(cand?.content?.parts)
  if (!text) {
    if (json.promptFeedback?.blockReason) {
      throw new AiError(`Gemini blocked the prompt (${json.promptFeedback.blockReason}).`, 'blocked')
    }
    throw new AiError(`Gemini returned an empty response${cand?.finishReason ? ` (${cand.finishReason})` : ''}.`, 'empty')
  }
  return text
}

async function openAiCompatGenerate(
  cfg: { model: string; apiKey: string; baseUrl: string },
  req: AiRequest
): Promise<string> {
  const base = cfg.baseUrl.replace(/\/+$/, '')
  const url = `${base}/chat/completions`
  const messages = [
    { role: 'system', content: req.system },
    { role: 'user', content: req.user }
  ]
  const makeBody = (withJsonMode: boolean): string =>
    JSON.stringify({
      model: cfg.model,
      messages,
      temperature: req.temperature ?? 0.5,
      max_tokens: req.maxTokens ?? 4096,
      ...(withJsonMode ? { response_format: { type: 'json_object' } } : {})
    })
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${cfg.apiKey}`
  }
  let res = await fetchWithRetry(url, { method: 'POST', headers, body: makeBody(!!req.json) })
  if (!res.ok && req.json && (res.status === 400 || res.status === 422)) {
    res = await fetchWithRetry(url, { method: 'POST', headers, body: makeBody(false) })
  }
  if (!res.ok) throw await errorFromResponse(res, 'AI provider')
  const json = (await res.json()) as { choices?: { message?: { content?: string } }[] }
  const text = json.choices?.[0]?.message?.content || ''
  if (!text.trim()) throw new AiError('AI provider returned an empty response.', 'empty')
  return text
}

export async function aiGenerate(cfg: ResolvedAiConfigLike, req: AiRequest): Promise<string> {
  if (cfg.provider === 'gemini') {
    return geminiGenerate({ model: cfg.model, apiKey: cfg.apiKey }, req)
  }
  if (!cfg.baseUrl) throw new AiError('Base URL is required for this provider.', 'no-base-url')
  return openAiCompatGenerate({ model: cfg.model, apiKey: cfg.apiKey, baseUrl: cfg.baseUrl }, req)
}

export interface ResolvedAiConfigLike {
  provider: AiProvider
  model: string
  apiKey: string
  baseUrl?: string
}

export function extractJson<T>(text: string): T {
  let t = text.trim()
  t = t.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '')
  try {
    return JSON.parse(t) as T
  } catch {
    /* try to locate json */
  }
  const start = t.indexOf('{')
  const end = t.lastIndexOf('}')
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(t.slice(start, end + 1)) as T
    } catch {
      /* ignore */
    }
  }
  throw new AiError('The AI returned a response in an unexpected format. Try again in a moment.', 'parse')
}

export async function aiGenerateJson<T>(cfg: ResolvedAiConfigLike, req: AiRequest): Promise<T> {
  const text = await aiGenerate(cfg, { ...req, json: true })
  return extractJson<T>(text)
}

const EXCLUDED_MODEL_PARTS = [
  'embedding',
  'embed',
  'aqa',
  'imagen',
  'veo',
  'tts',
  'audio',
  'live',
  'robotics',
  'computer-use',
  'image-generation',
  'image-preview'
]

function modelScore(id: string): number {
  let s = 0
  if (id.includes('flash')) s += 5
  if (id.includes('lite')) s += 2
  if (id.includes('pro')) s += 1
  if (id.includes('preview') || id.includes('exp')) s -= 2
  // Newer generation numbers rank higher
  const m = id.match(/(\d+(?:\.\d+)?)/)
  if (m) s += parseFloat(m[1]) * 0.1
  return s
}

export async function listModels(
  provider: AiProvider,
  apiKey: string,
  baseUrl?: string
): Promise<ModelInfo[]> {
  const key = apiKey.trim()
  if (!key) throw new AiError('Enter an API key first.', 'no-key')

  if (provider === 'gemini') {
    const url = `${GEMINI_BASE}/models?key=${encodeURIComponent(key)}&pageSize=200`
    const res = await fetchWithRetry(url, { method: 'GET' })
    if (!res.ok) throw await errorFromResponse(res, 'Gemini')
    const json = (await res.json()) as {
      models?: { name?: string; displayName?: string; supportedGenerationMethods?: string[] }[]
    }
    const models = (json.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => {
        const id = (m.name || '').replace(/^models\//, '')
        return { id, displayName: m.displayName || id }
      })
      .filter((m) => m.id && !EXCLUDED_MODEL_PARTS.some((part) => m.id.toLowerCase().includes(part)))
    models.sort((a, b) => modelScore(b.id) - modelScore(a.id))
    return models
  }

  if (!baseUrl?.trim()) throw new AiError('Enter the provider base URL first.', 'no-base-url')
  const base = baseUrl.trim().replace(/\/+$/, '')
  const res = await fetchWithRetry(`${base}/models`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${key}` }
  })
  if (!res.ok) throw await errorFromResponse(res, 'AI provider')
  const json = (await res.json()) as { data?: { id?: string }[] }
  return (json.data || [])
    .filter((m) => typeof m.id === 'string')
    .map((m) => ({ id: m.id as string, displayName: m.id as string }))
    .sort((a, b) => a.id.localeCompare(b.id))
}

export async function testAiConnection(
  provider: AiProvider,
  model: string,
  apiKey: string,
  baseUrl?: string
): Promise<void> {
  if (!model.trim()) throw new AiError('Pick a model first.', 'no-model')
  await aiGenerate(
    { provider, model: model.trim(), apiKey: apiKey.trim(), baseUrl: baseUrl?.trim() },
    {
      system: 'You are a connectivity test endpoint.',
      user: 'Reply with exactly: OK',
      temperature: 0,
      maxTokens: 64
    }
  )
}
