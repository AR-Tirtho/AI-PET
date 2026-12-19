import type { AiProvider } from '../../shared/types'
import { getSettings } from '../settings'
import { getKey } from '../secrets'
import { AiError } from './client'

export interface ResolvedAiConfig {
  provider: AiProvider
  model: string
  apiKey: string
  baseUrl: string
}

export function resolveAiConfig(overrides?: {
  provider?: AiProvider
  model?: string
  key?: string
  baseUrl?: string
}): ResolvedAiConfig {
  const settings = getSettings()
  const provider = overrides?.provider ?? settings.aiProvider
  const model = (overrides?.model ?? settings.aiModel ?? '').trim()
  const apiKey = (overrides?.key ?? getKey(provider)).trim()
  const baseUrl = (overrides?.baseUrl ?? settings.aiBaseUrl ?? '').trim()
  if (!apiKey) {
    throw new AiError('No API key saved yet. Open Settings and add your free API key.', 'no-key')
  }
  if (!model) {
    throw new AiError('No AI model selected. Open Settings and pick a model.', 'no-model')
  }
  if (provider === 'openai' && !baseUrl) {
    throw new AiError('Base URL is required for OpenAI-compatible providers.', 'no-base-url')
  }
  return { provider, model, apiKey, baseUrl }
}
