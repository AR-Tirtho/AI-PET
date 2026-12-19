import { useState } from 'react'
import type { AiProvider, ModelInfo } from '@shared/types'

interface Props {
  onDone: () => void
  onSkip: () => void
}

export function SetupWizard({ onDone, onSkip }: Props) {
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [provider, setProvider] = useState<AiProvider>('gemini')
  const [baseUrl, setBaseUrl] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [models, setModels] = useState<ModelInfo[]>([])
  const [model, setModel] = useState('')
  const [busy, setBusy] = useState<'save' | 'test' | null>(null)
  const [error, setError] = useState('')

  async function handleContinueFromKey(): Promise<void> {
    setError('')
    if (provider === 'openai' && !baseUrl.trim()) {
      setError('Enter the provider base URL (for example https://api.groq.com/openai/v1).')
      return
    }
    if (!apiKey.trim()) {
      setError('Paste your free API key first.')
      return
    }
    setBusy('save')
    try {
      const saved = await window.api.saveApiKey(provider, apiKey, provider === 'openai' ? baseUrl.trim() : '')
      if (!saved.ok) {
        setError(saved.error || 'Could not save the key.')
        return
      }
      const res = await window.api.listModels(provider, apiKey, provider === 'openai' ? baseUrl.trim() : undefined)
      if (!res.ok || !res.models) {
        setError(res.error || 'Could not load models for this key.')
        return
      }
      if (!res.models.length) {
        setError('The key worked, but no chat models were returned. Double-check the key or provider.')
        return
      }
      setModels(res.models)
      setModel(res.models[0].id)
      setStep(2)
    } finally {
      setBusy(null)
    }
  }

  async function handleTestAndContinue(): Promise<void> {
    setError('')
    if (!model) {
      setError('Choose a model first.')
      return
    }
    setBusy('test')
    try {
      const res = await window.api.testAi(
        provider,
        model,
        apiKey,
        provider === 'openai' ? baseUrl.trim() : undefined
      )
      if (!res.ok) {
        setError(res.error || 'The connection test failed.')
        return
      }
      await window.api.updateSettings({
        aiProvider: provider,
        aiModel: model,
        ...(provider === 'openai' ? { aiBaseUrl: baseUrl.trim() } : {})
      })
      setStep(3)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="wizard-overlay">
      <div className="wizard-card">
        <div className="wizard-steps">
          <div className={`wizard-step-dot ${step >= 1 ? 'active' : ''}`} />
          <div className={`wizard-step-dot ${step >= 2 ? 'active' : ''}`} />
          <div className={`wizard-step-dot ${step >= 3 ? 'active' : ''}`} />
        </div>

        {step === 1 && (
          <>
            <h1 className="wizard-title">Meet your AI pet</h1>
            <p className="wizard-sub">
              I watch your work locally (active apps and window titles only — never screenshots), write a
              daily digest, score your network-engineering skills weekly, and draft LinkedIn posts for you
              to review. To get started, connect a free AI API.
            </p>

            <div className="provider-options">
              <button
                type="button"
                className={`provider-opt ${provider === 'gemini' ? 'selected' : ''}`}
                onClick={() => setProvider('gemini')}
              >
                <div className="provider-opt-title">Google Gemini — free tier</div>
                <div className="provider-opt-desc">
                  Free API key from Google AI Studio (aistudio.google.com). No credit card needed.
                  Recommended.
                </div>
              </button>
              <button
                type="button"
                className={`provider-opt ${provider === 'openai' ? 'selected' : ''}`}
                onClick={() => setProvider('openai')}
              >
                <div className="provider-opt-title">OpenAI-compatible endpoint</div>
                <div className="provider-opt-desc">
                  Groq, OpenRouter, Mistral, Cerebras or any service with an OpenAI-style API and base URL.
                </div>
              </button>
            </div>

            {provider === 'openai' && (
              <div className="field" style={{ marginBottom: 12 }}>
                <label className="label" htmlFor="wiz-base">
                  Base URL
                </label>
                <input
                  id="wiz-base"
                  className="input"
                  placeholder="https://api.groq.com/openai/v1"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  spellCheck={false}
                />
              </div>
            )}

            <div className="field">
              <label className="label" htmlFor="wiz-key">
                API key
              </label>
              <input
                id="wiz-key"
                className="input"
                type="password"
                placeholder="Paste your API key"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                autoFocus
                spellCheck={false}
              />
              <span className="small muted">
                Stored encrypted on this PC (Windows DPAPI). Only sent to your chosen AI provider.
              </span>
            </div>

            {error && (
              <div className="banner error" style={{ marginTop: 12 }}>
                {error}
              </div>
            )}

            <div className="wizard-actions">
              <button type="button" className="link-btn" onClick={onSkip}>
                Skip for now
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleContinueFromKey()}
                disabled={busy !== null}
              >
                {busy === 'save' ? <span className="spinner" /> : null}
                {busy === 'save' ? 'Checking key…' : 'Save & continue'}
              </button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h1 className="wizard-title">Pick a model</h1>
            <p className="wizard-sub">
              These are the chat models available to your key. The first one is the best default for
              free-tier use — you can change it later in Settings.
            </p>

            <div className="field">
              <label className="label" htmlFor="wiz-model">
                Model
              </label>
              <select
                id="wiz-model"
                className="select"
                value={model}
                onChange={(e) => setModel(e.target.value)}
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName} ({m.id})
                  </option>
                ))}
              </select>
            </div>

            {error && (
              <div className="banner error" style={{ marginTop: 12 }}>
                {error}
              </div>
            )}

            <div className="wizard-actions">
              <button type="button" className="link-btn" onClick={() => setStep(1)}>
                Back
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleTestAndContinue()}
                disabled={busy !== null}
              >
                {busy === 'test' ? <span className="spinner" /> : null}
                {busy === 'test' ? 'Testing…' : 'Test connection & continue'}
              </button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h1 className="wizard-title">You're all set</h1>
            <p className="wizard-sub">Here is what happens from now on:</p>
            <ul className="list">
              <li>I track the active app and window title locally — no screenshots, nothing leaves your PC raw.</li>
              <li>Every evening at 21:00 I write a daily digest of your work.</li>
              <li>Every Friday evening I score your skills and passion, with a radar chart and trends.</li>
              <li>When a real new work topic shows up, I draft a LinkedIn post — you review, copy, and post it yourself.</li>
              <li>I can never post to LinkedIn. Nothing is connected automatically.</li>
              <li>You can pause tracking, rename me, or change everything in Settings.</li>
            </ul>
            <div className="wizard-actions">
              <span />
              <button type="button" className="btn btn-primary" onClick={onDone}>
                Open dashboard
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
