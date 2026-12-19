import { useCallback, useEffect, useState } from 'react'
import type { AppSettings, DraftStatus, LinkedinDraft } from '@shared/types'
import { copyText, fmtDateTime } from '../util'

interface Props {
  refreshKey: number
}

type Filter = 'all' | DraftStatus

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'draft', label: 'Drafts' },
  { value: 'used', label: 'Used' },
  { value: 'dismissed', label: 'Dismissed' }
]

export function LinkedinPage({ refreshKey }: Props) {
  const [drafts, setDrafts] = useState<LinkedinDraft[]>([])
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState<'manual' | 'weekly' | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [edits, setEdits] = useState<Record<number, string>>({})
  const [savingId, setSavingId] = useState<number | null>(null)
  const [copiedId, setCopiedId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  const load = useCallback(async () => {
    try {
      const [list, s] = await Promise.all([window.api.getDrafts(), window.api.getSettings()])
      setDrafts(list)
      setSettings(s)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoaded(true)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, refreshKey])

  async function refresh(): Promise<void> {
    await load()
  }

  async function generate(mode: 'manual' | 'weekly'): Promise<void> {
    setBusy(mode)
    setError('')
    setInfo('')
    try {
      const res = await window.api.generateLinkedin(mode)
      if (!res.ok) {
        setError(res.error || 'Could not generate a LinkedIn draft.')
      } else if (res.drafts && res.drafts.length > 0) {
        setInfo(
          res.drafts.length === 1
            ? `New draft ready: "${res.drafts[0].topic}".`
            : `${res.drafts.length} new drafts are ready.`
        )
      } else {
        setInfo(res.note || 'No new topic draft was created.')
      }
      await refresh()
    } finally {
      setBusy(null)
    }
  }

  async function enableDrafting(): Promise<void> {
    setError('')
    try {
      const next = await window.api.updateSettings({ linkedinEnabled: true })
      setSettings(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  async function setStatus(draft: LinkedinDraft, status: DraftStatus): Promise<void> {
    setError('')
    setDrafts((prev) => prev.map((d) => (d.id === draft.id ? { ...d, status } : d)))
    try {
      await window.api.updateDraft(draft.id, { status })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      await load()
    }
  }

  async function saveEdit(draft: LinkedinDraft): Promise<void> {
    const content = edits[draft.id]
    if (content === undefined || content === draft.content) return
    setSavingId(draft.id)
    setError('')
    try {
      await window.api.updateDraft(draft.id, { content })
      setDrafts((prev) => prev.map((d) => (d.id === draft.id ? { ...d, content } : d)))
      setEdits((prev) => {
        const next = { ...prev }
        delete next[draft.id]
        return next
      })
      setInfo('Changes saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSavingId(null)
    }
  }

  async function copy(draft: LinkedinDraft): Promise<void> {
    const content = edits[draft.id] ?? draft.content
    const ok = await copyText(content)
    if (ok) {
      setCopiedId(draft.id)
      setInfo('Copied to clipboard. Paste and post it on LinkedIn yourself when ready.')
      window.setTimeout(() => setCopiedId((cur) => (cur === draft.id ? null : cur)), 2200)
    } else {
      setError('Could not access the clipboard. Select the text and copy it manually.')
    }
  }

  if (!loaded) {
    return (
      <div className="page">
        <div className="page-inner">
          <div className="empty">
            <span className="spinner" /> Loading drafts…
          </div>
        </div>
      </div>
    )
  }

  const enabled = settings?.linkedinEnabled !== false
  const counts: Record<Filter, number> = {
    all: drafts.length,
    draft: drafts.filter((d) => d.status === 'draft').length,
    used: drafts.filter((d) => d.status === 'used').length,
    dismissed: drafts.filter((d) => d.status === 'dismissed').length
  }
  const visible = filter === 'all' ? drafts : drafts.filter((d) => d.status === filter)

  return (
    <div className="page">
      <div className="page-inner">
        <div className="banner info">
          Drafts are written from your tracked work summaries. AI Pet never connects to LinkedIn and
          never posts — copy a draft, paste it into LinkedIn, and publish it yourself.
        </div>

        {!enabled && (
          <div className="banner warn row" style={{ justifyContent: 'space-between' }}>
            <span>
              LinkedIn drafting is turned off. Turn it on to generate new topic and weekly roundup
              drafts.
            </span>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => void enableDrafting()}>
              Turn on
            </button>
          </div>
        )}

        <div className="card">
          <div className="card-head" style={{ marginBottom: 8 }}>
            <div>
              <div className="card-title">Generate drafts</div>
              <div className="small muted">
                Topic drafts appear when a new work topic shows up in your daily digest. Weekly
                roundups are drafted after your weekly skills report.
              </div>
            </div>
            <div className="row">
              <button
                type="button"
                className="btn btn-primary"
                disabled={!enabled || busy !== null}
                onClick={() => void generate('manual')}
              >
                {busy === 'manual' ? <span className="spinner" /> : null}
                {busy === 'manual' ? 'Drafting…' : 'Draft from latest topic'}
              </button>
              <button
                type="button"
                className="btn"
                disabled={!enabled || busy !== null}
                onClick={() => void generate('weekly')}
              >
                {busy === 'weekly' ? <span className="spinner" /> : null}
                {busy === 'weekly' ? 'Drafting…' : 'Weekly roundup'}
              </button>
            </div>
          </div>
          {info && (
            <div className="banner ok" style={{ marginTop: 10 }}>
              {info}
            </div>
          )}
          {error && (
            <div className="banner error" style={{ marginTop: 10 }}>
              {error}
            </div>
          )}
        </div>

        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div className="row">
            {FILTERS.map((f) => (
              <button
                type="button"
                key={f.value}
                className={`quick-chip ${filter === f.value ? 'selected-filter' : ''}`}
                style={
                  filter === f.value
                    ? { color: '#fcd34d', borderColor: 'rgba(245,158,11,0.55)', background: 'rgba(245,158,11,0.1)' }
                    : undefined
                }
                onClick={() => setFilter(f.value)}
              >
                {f.label} ({counts[f.value]})
              </button>
            ))}
          </div>
          <div className="small muted">Nothing is ever posted automatically.</div>
        </div>

        {visible.length === 0 ? (
          <div className="card">
            <div className="empty">
              <div className="empty-title">
                {drafts.length === 0 ? 'No drafts yet' : 'Nothing in this filter'}
              </div>
              <div className="small">
                {drafts.length === 0
                  ? 'Generate from your latest work topic, or wait for the pet to spot a new topic in your daily digest.'
                  : 'Try another filter to see your other drafts.'}
              </div>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {visible.map((d) => {
              const value = edits[d.id] ?? d.content
              const dirty = edits[d.id] !== undefined && edits[d.id] !== d.content
              const words = value.trim() ? value.trim().split(/\s+/).length : 0
              return (
                <div className="draft-card" key={d.id}>
                  <div className="draft-head">
                    <div className="row">
                      <div className="draft-topic">{d.topic}</div>
                      <span className="src-badge">
                        {d.source === 'weekly' ? 'Weekly roundup' : 'Work topic'}
                      </span>
                      <span className={`status-badge ${d.status}`}>{d.status}</span>
                    </div>
                    <div className="row">
                      <span className="draft-meta">{fmtDateTime(d.createdAt)}</span>
                      <span className="draft-meta">{words} words</span>
                    </div>
                  </div>

                  <textarea
                    className="textarea"
                    style={{ minHeight: 150 }}
                    value={value}
                    onChange={(e) => setEdits((prev) => ({ ...prev, [d.id]: e.target.value }))}
                    spellCheck
                  />

                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <div className="row">
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => void copy(d)}
                      >
                        {copiedId === d.id ? 'Copied!' : 'Copy for LinkedIn'}
                      </button>
                      {dirty && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={savingId === d.id}
                          onClick={() => void saveEdit(d)}
                        >
                          {savingId === d.id ? 'Saving…' : 'Save edits'}
                        </button>
                      )}
                      {dirty && (
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() =>
                            setEdits((prev) => {
                              const next = { ...prev }
                              delete next[d.id]
                              return next
                            })
                          }
                        >
                          Discard edits
                        </button>
                      )}
                    </div>
                    <div className="row">
                      {d.status !== 'used' && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => void setStatus(d, 'used')}
                        >
                          Mark used
                        </button>
                      )}
                      {d.status !== 'dismissed' ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => void setStatus(d, 'dismissed')}
                        >
                          Dismiss
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => void setStatus(d, 'draft')}
                        >
                          Restore
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
