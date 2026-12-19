import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { PET_SPECIES } from '@shared/types'
import type { AiProvider, AppInfo, AppSettings, ModelInfo, PetSpecies } from '@shared/types'

interface Props {
  refreshKey: number
  onSettingsChanged?: (settings: AppSettings) => void
}

type Msg = { kind: 'ok' | 'error' | 'info' | 'warn'; text: string }
type AiBusy = 'models' | 'test' | 'saveKey' | 'clearKey' | null

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

function Toggle({
  on,
  onChange,
  disabled
}: {
  on: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      className={`toggle ${on ? 'on' : ''}`}
      aria-pressed={on}
      onClick={() => onChange(!on)}
      disabled={disabled}
    />
  )
}

function SettingRow({
  name,
  desc,
  children
}: {
  name: string
  desc?: string
  children: ReactNode
}) {
  return (
    <div className="setting-row">
      <div className="setting-info">
        <div className="setting-name">{name}</div>
        {desc && <div className="setting-desc">{desc}</div>}
      </div>
      <div className="row" style={{ flexShrink: 0 }}>
        {children}
      </div>
    </div>
  )
}

export function SettingsPage({ refreshKey, onSettingsChanged }: Props) {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [msg, setMsg] = useState<Msg | null>(null)

  const [provider, setProvider] = useState<AiProvider>('gemini')
  const [model, setModel] = useState('')
  const [baseUrl, setBaseUrl] = useState('')
  const [keyInput, setKeyInput] = useState('')
  const [hasGemini, setHasGemini] = useState(false)
  const [hasOpenai, setHasOpenai] = useState(false)
  const [models, setModels] = useState<ModelInfo[]>([])
  const [aiBusy, setAiBusy] = useState<AiBusy>(null)

  const [petName, setPetName] = useState('')
  const [blocklistText, setBlocklistText] = useState('')
  const [retentionText, setRetentionText] = useState('')

  const applyLoaded = useCallback((s: AppSettings) => {
    setSettings(s)
    setProvider(s.aiProvider)
    setModel(s.aiModel)
    setBaseUrl(s.aiBaseUrl)
    setPetName(s.petName)
    setBlocklistText(s.extraBlocklist.join('\n'))
    setRetentionText(String(s.retentionDays))
  }, [])

  const load = useCallback(async () => {
    try {
      const [s, info, hg, ho] = await Promise.all([
        window.api.getSettings(),
        window.api.getAppInfo(),
        window.api.hasApiKey('gemini'),
        window.api.hasApiKey('openai')
      ])
      applyLoaded(s)
      setAppInfo(info)
      setHasGemini(hg)
      setHasOpenai(ho)
    } catch (err) {
      setMsg({ kind: 'error', text: errMsg(err) })
    } finally {
      setLoaded(true)
    }
  }, [applyLoaded])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!loaded) return
    let alive = true
    void (async () => {
      try {
        const [s, hg, ho] = await Promise.all([
          window.api.getSettings(),
          window.api.hasApiKey('gemini'),
          window.api.hasApiKey('openai')
        ])
        if (!alive) return
        setSettings(s)
        setHasGemini(hg)
        setHasOpenai(ho)
      } catch {
        /* keep current state */
      }
    })()
    return () => {
      alive = false
    }
  }, [refreshKey, loaded])

  async function savePatch(patch: Partial<AppSettings>): Promise<AppSettings | null> {
    setMsg(null)
    try {
      const next = await window.api.updateSettings(patch)
      setSettings(next)
      onSettingsChanged?.(next)
      return next
    } catch (err) {
      setMsg({ kind: 'error', text: errMsg(err) })
      return null
    }
  }

  async function toggleSetting(key: keyof AppSettings, value: boolean): Promise<void> {
    const next = await savePatch({ [key]: value } as Partial<AppSettings>)
    if (next) {
      setMsg({ kind: 'ok', text: 'Setting saved.' })
    }
  }

  function pickProvider(p: AiProvider): void {
    setProvider(p)
    setModels([])
    setKeyInput('')
    setMsg(null)
  }

  async function refreshKeyFlags(): Promise<void> {
    const [hg, ho] = await Promise.all([
      window.api.hasApiKey('gemini'),
      window.api.hasApiKey('openai')
    ])
    setHasGemini(hg)
    setHasOpenai(ho)
  }

  async function handleLoadModels(): Promise<void> {
    setMsg(null)
    setAiBusy('models')
    try {
      const res = await window.api.listModels(
        provider,
        keyInput.trim() || undefined,
        provider === 'openai' ? baseUrl.trim() : undefined
      )
      if (!res.ok || !res.models) {
        setMsg({ kind: 'error', text: res.error || 'Could not load models.' })
        return
      }
      setModels(res.models)
      if (res.models.length === 0) {
        setMsg({ kind: 'warn', text: 'The key worked, but no chat models were returned.' })
        return
      }
      if (!model || !res.models.some((m) => m.id === model)) {
        setModel(res.models[0].id)
      }
      setMsg({ kind: 'ok', text: `Loaded ${res.models.length} available model(s).` })
    } catch (err) {
      setMsg({ kind: 'error', text: errMsg(err) })
    } finally {
      setAiBusy(null)
    }
  }

  async function handleTest(): Promise<void> {
    setMsg(null)
    if (!model.trim()) {
      setMsg({ kind: 'error', text: 'Choose or enter a model first.' })
      return
    }
    setAiBusy('test')
    try {
      const res = await window.api.testAi(
        provider,
        model.trim(),
        keyInput.trim() || undefined,
        provider === 'openai' ? baseUrl.trim() : undefined
      )
      if (!res.ok) {
        setMsg({ kind: 'error', text: res.error || 'The connection test failed.' })
        return
      }
      setMsg({ kind: 'ok', text: 'Connection works. The AI provider replied successfully.' })
    } catch (err) {
      setMsg({ kind: 'error', text: errMsg(err) })
    } finally {
      setAiBusy(null)
    }
  }

  async function handleSaveAi(): Promise<void> {
    setMsg(null)
    const m = model.trim()
    const base = provider === 'openai' ? baseUrl.trim() : ''
    if (!m) {
      setMsg({ kind: 'error', text: 'Pick a model first (click Load models, or type a model id).' })
      return
    }
    if (provider === 'openai' && !base) {
      setMsg({ kind: 'error', text: 'Enter the OpenAI-compatible base URL first.' })
      return
    }
    const next = await savePatch({ aiProvider: provider, aiModel: m, aiBaseUrl: base })
    if (next) {
      setMsg({ kind: 'ok', text: 'AI settings saved.' })
    }
  }

  async function handleSaveKey(): Promise<void> {
    setMsg(null)
    const key = keyInput.trim()
    if (!key) {
      setMsg({ kind: 'error', text: 'Paste a new API key first.' })
      return
    }
    if (provider === 'openai' && !baseUrl.trim()) {
      setMsg({ kind: 'error', text: 'Enter the base URL before saving the key.' })
      return
    }
    setAiBusy('saveKey')
    try {
      const res = await window.api.saveApiKey(
        provider,
        key,
        provider === 'openai' ? baseUrl.trim() : undefined
      )
      if (!res.ok) {
        setMsg({ kind: 'error', text: res.error || 'Could not save the key.' })
        return
      }
      setKeyInput('')
      const fresh = await window.api.getSettings()
      setSettings(fresh)
      setProvider(fresh.aiProvider)
      setBaseUrl(fresh.aiBaseUrl)
      if (!model) setModel(fresh.aiModel)
      onSettingsChanged?.(fresh)
      await refreshKeyFlags()
      setMsg({
        kind: 'ok',
        text: 'API key saved encrypted on this PC. Click Load models to fetch models for this key.'
      })
    } catch (err) {
      setMsg({ kind: 'error', text: errMsg(err) })
    } finally {
      setAiBusy(null)
    }
  }

  async function handleClearKey(): Promise<void> {
    const label = provider === 'gemini' ? 'Google Gemini' : 'OpenAI-compatible provider'
    if (!window.confirm(`Remove the saved API key for ${label} from this PC?`)) return
    setMsg(null)
    setAiBusy('clearKey')
    try {
      await window.api.clearApiKey(provider)
      await refreshKeyFlags()
      setModels([])
      if (settings) onSettingsChanged?.(settings)
      setMsg({ kind: 'ok', text: 'Saved API key removed.' })
    } catch (err) {
      setMsg({ kind: 'error', text: errMsg(err) })
    } finally {
      setAiBusy(null)
    }
  }

  async function savePetName(): Promise<void> {
    const name = petName.trim()
    if (!name) {
      setMsg({ kind: 'error', text: 'Pet name cannot be empty.' })
      return
    }
    const next = await savePatch({ petName: name.slice(0, 24) })
    if (next) {
      setPetName(next.petName)
      setMsg({ kind: 'ok', text: `Pet renamed to ${next.petName}.` })
    }
  }

  async function saveSpecies(species: PetSpecies): Promise<void> {
    if (species === settings?.petSpecies) return
    const next = await savePatch({ petSpecies: species })
    if (next) {
      const info = PET_SPECIES.find((s) => s.id === species)
      setMsg({ kind: 'ok', text: `${info?.label || 'Pet'} is now on your desktop.` })
    }
  }

  async function saveBlocklist(): Promise<void> {
    const list = blocklistText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 100)
    const next = await savePatch({ extraBlocklist: list })
    if (next) {
      setBlocklistText(list.join('\n'))
      setMsg({
        kind: 'ok',
        text: list.length
          ? `Saved ${list.length} blocked keyword(s). Matching windows are stored as [private].`
          : 'Extra blocklist cleared.'
      })
    }
  }

  async function saveRetention(): Promise<void> {
    const days = parseInt(retentionText, 10)
    if (!Number.isFinite(days) || days < 7 || days > 365) {
      setMsg({ kind: 'error', text: 'Retention must be between 7 and 365 days.' })
      return
    }
    const next = await savePatch({ retentionDays: days })
    if (next) {
      setRetentionText(String(next.retentionDays))
      setMsg({ kind: 'ok', text: `Activity older than ${next.retentionDays} days will be pruned daily.` })
    }
  }

  if (!loaded) {
    return (
      <div className="page">
        <div className="page-inner">
          <div className="empty">
            <span className="spinner" /> Loading settings…
          </div>
        </div>
      </div>
    )
  }

  if (!settings) {
    return (
      <div className="page">
        <div className="page-inner">
          <div className="banner error">Could not load settings. Restart the app and try again.</div>
        </div>
      </div>
    )
  }

  const hasCurrentKey = provider === 'gemini' ? hasGemini : hasOpenai
  const providerLabel = provider === 'gemini' ? 'Google Gemini' : 'OpenAI-compatible'

  return (
    <div className="page">
      <div className="page-inner">
        {msg && (
          <div className={`banner ${msg.kind}`} role="status">
            {msg.text}
          </div>
        )}

        <div className="card">
          <div className="card-head">
            <div className="card-title">AI provider</div>
            <span className="small muted">Free tier friendly</span>
          </div>

          <div className="provider-options">
            <button
              type="button"
              className={`provider-opt ${provider === 'gemini' ? 'selected' : ''}`}
              onClick={() => pickProvider('gemini')}
            >
              <div className="provider-opt-title">Google Gemini — free tier</div>
              <div className="provider-opt-desc">
                Free key from Google AI Studio (aistudio.google.com). No credit card needed.{' '}
                {hasGemini ? 'Key saved.' : 'No key saved.'}
              </div>
            </button>
            <button
              type="button"
              className={`provider-opt ${provider === 'openai' ? 'selected' : ''}`}
              onClick={() => pickProvider('openai')}
            >
              <div className="provider-opt-title">OpenAI-compatible endpoint</div>
              <div className="provider-opt-desc">
                Groq, OpenRouter, Mistral, Cerebras or any OpenAI-style API with a base URL.{' '}
                {hasOpenai ? 'Key saved.' : 'No key saved.'}
              </div>
            </button>
          </div>

          {provider === 'openai' && (
            <div className="field" style={{ marginBottom: 12 }}>
              <label className="label" htmlFor="set-base">
                Base URL
              </label>
              <input
                id="set-base"
                className="input"
                placeholder="https://api.groq.com/openai/v1"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                spellCheck={false}
              />
            </div>
          )}

          <div className="field" style={{ marginBottom: 12 }}>
            <label className="label" htmlFor="set-key">
              API key
            </label>
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <input
                id="set-key"
                className="input"
                type="password"
                placeholder={hasCurrentKey ? 'Saved — paste a new key to replace it' : 'Paste your API key'}
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
              <button
                type="button"
                className="btn"
                onClick={() => void handleSaveKey()}
                disabled={aiBusy !== null || !keyInput.trim()}
              >
                {aiBusy === 'saveKey' ? <span className="spinner" /> : null}
                {aiBusy === 'saveKey' ? 'Saving…' : 'Save key'}
              </button>
              {hasCurrentKey && (
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => void handleClearKey()}
                  disabled={aiBusy !== null}
                >
                  {aiBusy === 'clearKey' ? <span className="spinner" /> : null}
                  Remove key
                </button>
              )}
            </div>
            <span className="small muted">
              {hasCurrentKey
                ? `${providerLabel}: a key is saved, encrypted with Windows DPAPI. It is never shown again and never logged.`
                : `${providerLabel}: no key saved yet.`}{' '}
              {provider === 'gemini' && 'Create a free key at aistudio.google.com.'}
            </span>
          </div>

          <div className="field" style={{ marginBottom: 12 }}>
            <label className="label" htmlFor="set-model">
              Model
            </label>
            {models.length > 0 ? (
              <select
                id="set-model"
                className="select"
                value={model}
                onChange={(e) => setModel(e.target.value)}
              >
                {!model && <option value="">Select a model…</option>}
                {model && !models.some((m) => m.id === model) && (
                  <option value={model}>{model}</option>
                )}
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName} ({m.id})
                  </option>
                ))}
              </select>
            ) : (
              <input
                id="set-model"
                className="input"
                placeholder="e.g. gemini-4-hydrogen — or click Load models"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                spellCheck={false}
              />
            )}
            <span className="small muted">
              {models.length > 0
                ? `${models.length} model(s) loaded for this key.`
                : 'Click Load models to fetch what your key can use.'}
            </span>
          </div>

          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 4 }}>
            <button
              type="button"
              className="btn"
              onClick={() => void handleLoadModels()}
              disabled={aiBusy !== null || !hasCurrentKey}
              title={!hasCurrentKey ? 'Save an API key first' : ''}
            >
              {aiBusy === 'models' ? <span className="spinner" /> : null}
              {aiBusy === 'models' ? 'Loading…' : 'Load models'}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => void handleTest()}
              disabled={aiBusy !== null || !model.trim()}
            >
              {aiBusy === 'test' ? <span className="spinner" /> : null}
              {aiBusy === 'test' ? 'Testing…' : 'Test connection'}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleSaveAi()}
              disabled={aiBusy !== null}
            >
              Save AI settings
            </button>
          </div>
        </div>

        <div className="settings-grid">
          <div className="card">
            <div className="card-head">
              <div className="card-title">Pet & startup</div>
            </div>

            <SettingRow name="Pet name" desc="What your pet calls itself in bubbles and chat.">
              <input
                className="input"
                style={{ width: 170 }}
                value={petName}
                maxLength={24}
                onChange={(e) => setPetName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void savePetName()
                }}
              />
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => void savePetName()}
                disabled={!petName.trim() || petName.trim() === settings.petName}
              >
                Save
              </button>
            </SettingRow>

            <SettingRow
              name="Pet style"
              desc={
                PET_SPECIES.find((s) => s.id === settings.petSpecies)?.description ||
                'Choose who lives on your desktop.'
              }
            >
              <select
                className="select"
                style={{ width: 130 }}
                value={settings.petSpecies}
                onChange={(e) => void saveSpecies(e.target.value as PetSpecies)}
              >
                {PET_SPECIES.map((species) => (
                  <option key={species.id} value={species.id}>
                    {species.label}
                  </option>
                ))}
              </select>
            </SettingRow>

            <SettingRow
              name="Start with Windows"
              desc="Launch AI Pet automatically when you sign in to Windows."
            >
              <Toggle on={settings.autostart} onChange={(v) => void toggleSetting('autostart', v)} />
            </SettingRow>

            <SettingRow
              name="Pause tracking"
              desc="Keep the pet on screen but stop recording active windows until you resume."
            >
              <Toggle
                on={settings.trackingPaused}
                onChange={(v) => void toggleSetting('trackingPaused', v)}
              />
            </SettingRow>
          </div>

          <div className="card">
            <div className="card-head">
              <div className="card-title">LinkedIn drafts</div>
              <span className="small muted">Manual copy & post only</span>
            </div>

            <SettingRow
              name="Enable LinkedIn drafting"
              desc="Create topic drafts from your daily digest and a weekly roundup. AI Pet never connects to LinkedIn and never posts."
            >
              <Toggle
                on={settings.linkedinEnabled}
                onChange={(v) => void toggleSetting('linkedinEnabled', v)}
              />
            </SettingRow>

            <SettingRow name="Writing tone" desc="How your drafts should sound.">
              <select
                className="select"
                style={{ width: 190 }}
                value={settings.linkedinTone}
                onChange={(e) => {
                  const tone = e.target.value as AppSettings['linkedinTone']
                  void savePatch({ linkedinTone: tone }).then((n) => {
                    if (n) setMsg({ kind: 'ok', text: 'Writing tone saved.' })
                  })
                }}
              >
                <option value="professional">Professional</option>
                <option value="casual">Casual</option>
                <option value="story">Story</option>
              </select>
            </SettingRow>
          </div>

          <div className="card">
            <div className="card-head">
              <div className="card-title">Daily digest & reports</div>
            </div>

            <SettingRow
              name="Daily digest"
              desc="Summarise each day's tracked work with AI in the evening."
            >
              <Toggle
                on={settings.digestEnabled}
                onChange={(v) => void toggleSetting('digestEnabled', v)}
              />
            </SettingRow>

            <SettingRow
              name="Digest hour"
              desc="When the daily digest runs (yesterday's digest is also caught up after midnight)."
            >
              <select
                className="select"
                style={{ width: 120 }}
                value={settings.digestHour}
                onChange={(e) => {
                  const hour = Number(e.target.value)
                  void savePatch({ digestHour: hour }).then((n) => {
                    if (n) setMsg({ kind: 'ok', text: `Digest will run at ${String(hour).padStart(2, '0')}:00.` })
                  })
                }}
              >
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </SettingRow>

            <div className="setting-row" style={{ alignItems: 'flex-start' }}>
              <div className="setting-info">
                <div className="setting-name">Weekly skills report</div>
                <div className="setting-desc">
                  Runs automatically on Friday evening (and catches up through the weekend) from your
                  week's aggregated activity.
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <div className="card-title">Privacy & data</div>
            </div>

            <SettingRow
              name="Sanitize sensitive text"
              desc="Strip emails, IP/MAC addresses, ticket IDs, phone numbers and long hex strings from window titles before storing them."
            >
              <Toggle
                on={settings.sanitize}
                onChange={(v) => void toggleSetting('sanitize', v)}
              />
            </SettingRow>

            <SettingRow
              name="Send raw window titles to AI"
              desc="Off by default. When on, cleaned window titles may be included in AI digest/report prompts. Otherwise only aggregated counts and keywords are sent."
            >
              <Toggle
                on={settings.sendRawTitles}
                onChange={(v) => void toggleSetting('sendRawTitles', v)}
              />
            </SettingRow>

            <div className="field" style={{ padding: '10px 0' }}>
              <label className="label" htmlFor="set-blocklist">
                Extra blocklist keywords
              </label>
              <span className="small muted" style={{ marginBottom: 4 }}>
                One per line or comma-separated. Windows whose title or app matches any keyword are
                stored as [private] and never used as evidence. Password managers, banking and
                private browsing are blocked by default.
              </span>
              <textarea
                id="set-blocklist"
                className="textarea"
                placeholder={'MyBank\ninternal billing\nconfidential project'}
                value={blocklistText}
                onChange={(e) => setBlocklistText(e.target.value)}
                spellCheck={false}
              />
              <div className="row" style={{ justifyContent: 'flex-end', marginTop: 6 }}>
                <button type="button" className="btn btn-sm" onClick={() => void saveBlocklist()}>
                  Save blocklist
                </button>
              </div>
            </div>

            <SettingRow
              name="Activity retention"
              desc="Tracked activity older than this is deleted automatically. Allowed: 7–365 days."
            >
              <input
                className="input"
                style={{ width: 86 }}
                type="number"
                min={7}
                max={365}
                value={retentionText}
                onChange={(e) => setRetentionText(e.target.value)}
              />
              <button type="button" className="btn btn-sm" onClick={() => void saveRetention()}>
                Save
              </button>
            </SettingRow>
          </div>

          <div className="card">
            <div className="card-head">
              <div className="card-title">About & data locations</div>
            </div>
            <dl className="kv" style={{ margin: 0 }}>
              <dt>Version</dt>
              <dd>{appInfo?.version ?? '—'}</dd>
              <dt>Platform</dt>
              <dd>{appInfo?.platform ?? '—'}</dd>
              <dt>Activity database</dt>
              <dd>{appInfo?.dbPath ?? '—'}</dd>
              <dt>App data folder</dt>
              <dd>{appInfo?.userData ?? '—'}</dd>
            </dl>
            <div className="small muted" style={{ marginTop: 12 }}>
              Activity stays on this PC in SQLite. Only aggregated summaries (category minutes, app
              minutes, keyword counts) are sent to your chosen AI provider for digests, reports and
              drafts. There is no LinkedIn connection and no posting capability. API keys are
              encrypted with Windows DPAPI (safeStorage).
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
