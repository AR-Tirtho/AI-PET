import { useCallback, useEffect, useRef, useState } from 'react'
import type { AppSettings, DashboardPage, TrackerStatus } from '@shared/types'
import { SetupWizard } from './components/SetupWizard'
import { OverviewPage } from './components/OverviewPage'
import { SkillsPage } from './components/SkillsPage'
import { LinkedinPage } from './components/LinkedinPage'
import { ChatPage } from './components/ChatPage'
import { SettingsPage } from './components/SettingsPage'

const NAV: { page: DashboardPage; label: string }[] = [
  { page: 'overview', label: 'Today' },
  { page: 'skills', label: 'Skills' },
  { page: 'linkedin', label: 'LinkedIn' },
  { page: 'chat', label: 'Chat' },
  { page: 'settings', label: 'Settings' }
]

const TITLES: Record<DashboardPage, string> = {
  overview: 'Today',
  skills: 'Skills',
  linkedin: 'LinkedIn Drafts',
  chat: 'Chat',
  settings: 'Settings'
}

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

export function App() {
  const [page, setPage] = useState<DashboardPage>('overview')
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [hasKey, setHasKey] = useState(false)
  const [status, setStatus] = useState<TrackerStatus | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [wizardOpen, setWizardOpen] = useState(false)
  const wizardDecided = useRef(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [pausing, setPausing] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const [s, hk, st] = await Promise.all([
        window.api.getSettings(),
        window.api.hasApiKey(),
        window.api.trackerStatus()
      ])
      setSettings(s)
      setHasKey(hk)
      setStatus(st)
      setError('')
      if (!wizardDecided.current) {
        wizardDecided.current = true
        setWizardOpen(!hk)
      }
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setLoaded(true)
    }
  }, [])

  useEffect(() => {
    void refresh()
    const t = setInterval(() => void refresh(), 4000)
    return () => clearInterval(t)
  }, [refresh])

  useEffect(() => {
    const offData = window.api.onDataChanged((what) => {
      setRefreshKey((k) => k + 1)
      if (what === 'settings') void refresh()
    })
    const offNav = window.api.onNavigate((nav) => {
      if (nav && nav.page) setPage(nav.page)
    })
    return () => {
      offData()
      offNav()
    }
  }, [refresh])

  const handleSettingsChanged = useCallback((s: AppSettings) => {
    setSettings(s)
    void window.api
      .hasApiKey()
      .then(setHasKey)
      .catch(() => undefined)
    void window.api
      .trackerStatus()
      .then(setStatus)
      .catch(() => undefined)
  }, [])

  async function togglePause(): Promise<void> {
    if (!status || pausing) return
    setPausing(true)
    try {
      const next = !status.paused
      await window.api.setTrackingPaused(next)
      setStatus((prev) => (prev ? { ...prev, paused: next } : prev))
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setPausing(false)
    }
  }

  if (!loaded) {
    return <div className="splash">Waking up…</div>
  }

  if (!settings) {
    return (
      <div className="splash" style={{ flexDirection: 'column', gap: 12 }}>
        <div>{error || 'Could not load AI Pet settings.'}</div>
        <button type="button" className="btn" onClick={() => void refresh()}>
          Retry
        </button>
      </div>
    )
  }

  if (wizardOpen) {
    return (
      <SetupWizard
        onDone={() => {
          setWizardOpen(false)
          setPage('overview')
          void refresh()
        }}
        onSkip={() => setWizardOpen(false)}
      />
    )
  }

  const paused = !!status?.paused
  const idle = !!status && !paused && (status.idleSeconds >= 120 || !status.currentApp)
  const chipClass = !status ? '' : paused ? 'paused' : idle ? 'idle' : 'ok'
  const chipLabel = !status ? 'Starting…' : paused ? 'Paused' : idle ? 'Idle' : 'Tracking'
  const chipTitle = status
    ? paused
      ? 'Tracking is paused'
      : status.currentApp
        ? `${status.currentApp}${status.currentTitle ? ' — ' + status.currentTitle : ''}`
        : 'No active app detected'
    : 'Waiting for tracker'
  const aiReady =
    hasKey && !!settings.aiModel && (settings.aiProvider !== 'openai' || !!settings.aiBaseUrl)
  const petName = settings.petName || 'Pet'

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-badge">AI</div>
          <div>
            <div className="brand-name">AI Pet</div>
            <div className="brand-sub">Desktop companion</div>
          </div>
        </div>

        <nav className="nav">
          {NAV.map((item) => (
            <button
              type="button"
              key={item.page}
              className={`nav-item ${page === item.page ? 'active' : ''}`}
              onClick={() => setPage(item.page)}
            >
              <span className="nav-dot" />
              {item.label}
            </button>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div>
            <strong style={{ color: 'var(--muted)' }}>{petName}</strong> tracks apps locally.
          </div>
          <div>No screenshots · No auto-posting</div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="topbar-title">{TITLES[page]}</div>
          <div className="topbar-right">
            {!aiReady && (
              <button
                type="button"
                className="chip paused"
                style={{ cursor: 'pointer', font: 'inherit', fontSize: 12 }}
                onClick={() => setPage('settings')}
                title={
                  hasKey
                    ? 'AI key saved, but a model is not configured yet. Open Settings.'
                    : 'No AI API key configured yet. Open Settings.'
                }
              >
                <span className="dot" />
                AI not configured
              </button>
            )}
            <span className={`chip ${chipClass}`} title={chipTitle}>
              <span className="dot" />
              {chipLabel}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void togglePause()}
              disabled={!status || pausing}
              title={paused ? 'Resume activity tracking' : 'Pause activity tracking'}
            >
              {paused ? 'Resume' : 'Pause'}
            </button>
          </div>
        </header>

        {error && (
          <div className="banner error" style={{ margin: '10px 24px 0' }}>
            {error}
          </div>
        )}

        {page === 'overview' && <OverviewPage refreshKey={refreshKey} />}
        {page === 'skills' && <SkillsPage refreshKey={refreshKey} />}
        {page === 'linkedin' && <LinkedinPage refreshKey={refreshKey} />}
        {page === 'chat' && <ChatPage refreshKey={refreshKey} petName={petName} />}
        {page === 'settings' && (
          <SettingsPage refreshKey={refreshKey} onSettingsChanged={handleSettingsChanged} />
        )}
      </main>
    </div>
  )
}
