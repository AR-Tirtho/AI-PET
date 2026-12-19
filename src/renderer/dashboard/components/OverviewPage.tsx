import { useCallback, useEffect, useState } from 'react'
import type { ActivityEvent, DailyDigest, DayActivity, DaySummary } from '@shared/types'
import { CATEGORY_COLORS, CATEGORY_LABELS } from '@shared/types'
import { fmtDate, fmtMinutes, fmtTime } from '../util'

interface Props {
  refreshKey: number
}

interface TodayData {
  events: ActivityEvent[]
  summary: DaySummary
  digest: DailyDigest | null
}

export function OverviewPage({ refreshKey }: Props) {
  const [data, setData] = useState<TodayData | null>(null)
  const [range, setRange] = useState<DayActivity[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const [today, week] = await Promise.all([window.api.getToday(), window.api.getRange(7)])
      setData(today)
      setRange(week)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, refreshKey])

  useEffect(() => {
    const t = setInterval(() => void load(), 20000)
    return () => clearInterval(t)
  }, [load])

  async function generate(): Promise<void> {
    setBusy(true)
    setError('')
    try {
      const res = await window.api.generateDigest()
      if (!res.ok) setError(res.error || 'Could not generate the digest.')
      await load()
    } finally {
      setBusy(false)
    }
  }

  if (!data) {
    return (
      <div className="page">
        <div className="page-inner">
          <div className="empty">
            <span className="spinner" /> Loading today's activity…
          </div>
        </div>
      </div>
    )
  }

  const { summary, digest, events } = data
  const topCat = summary.categories[0]
  const maxCat = Math.max(...summary.categories.map((c) => c.minutes), 1)
  const maxWeek = Math.max(...range.map((d) => d.minutes), 1)
  const timeline = [...events].reverse().slice(0, 30)
  const todayStr = new Date().toLocaleDateString('sv-SE')

  return (
    <div className="page">
      <div className="page-inner">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div className="muted small">{fmtDate(todayStr)}</div>
        </div>

        <div className="cards-4">
          <div className="stat-card">
            <div className="stat-label">Tracked today</div>
            <div className="stat-value">{fmtMinutes(summary.totalMinutes)}</div>
            <div className="stat-sub">{summary.sessions} sessions</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Focus block</div>
            <div className="stat-value">{fmtMinutes(summary.longestFocusMinutes)}</div>
            <div className="stat-sub">longest uninterrupted focus</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Top area</div>
            <div className="stat-value" style={{ fontSize: 19, marginTop: 8 }}>
              {topCat ? CATEGORY_LABELS[topCat.category] : '—'}
            </div>
            <div className="stat-sub">{topCat ? fmtMinutes(topCat.minutes) : 'no data yet'}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Context switches</div>
            <div className="stat-value">{summary.switches}</div>
            <div className="stat-sub">category switches today</div>
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <div className="card-title">Daily digest</div>
            <div className="row">
              {digest && <span className="pill">{digest.workMood}</span>}
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => void generate()}
                disabled={busy || summary.totalMinutes < 1}
                title={summary.totalMinutes < 1 ? 'No tracked activity yet today' : ''}
              >
                {busy ? <span className="spinner" /> : null}
                {busy ? 'Thinking…' : digest ? 'Regenerate' : "Generate today's digest"}
              </button>
            </div>
          </div>

          {digest ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--text-strong)' }}>
                  {digest.headline}
                </div>
                {digest.summary && <p style={{ margin: '6px 0 0' }}>{digest.summary}</p>}
              </div>

              {digest.highlights.length > 0 && (
                <div>
                  <div className="label" style={{ marginBottom: 6 }}>
                    Highlights
                  </div>
                  <ul className="list">
                    {digest.highlights.map((h, i) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>
                </div>
              )}

              {digest.suggestions.length > 0 && (
                <div>
                  <div className="label" style={{ marginBottom: 6 }}>
                    For tomorrow
                  </div>
                  <ul className="list">
                    {digest.suggestions.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}

              {digest.topics.length > 0 && (
                <div>
                  <div className="label" style={{ marginBottom: 6 }}>
                    LinkedIn topic ideas
                  </div>
                  <div className="tags">
                    {digest.topics.map((t, i) => (
                      <span key={i} className="tag">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="small muted">
                Generated at {fmtTime(digest.generatedAt)} · auto-digest runs at 21:00
              </div>
            </div>
          ) : (
            <div className="empty" style={{ padding: '18px 10px' }}>
              <div className="empty-title">No digest for today yet</div>
              <div className="small">
                {summary.totalMinutes < 1
                  ? 'Once you work for a while, the pet records active apps locally and can summarise your day.'
                  : 'Generate it now, or it will be created automatically at 21:00.'}
              </div>
            </div>
          )}

          {error && (
            <div className="banner error" style={{ marginTop: 12 }}>
              {error}
            </div>
          )}
        </div>

        <div className="two-col">
          <div className="card">
            <div className="card-head">
              <div className="card-title">Time by area</div>
            </div>
            {summary.categories.length === 0 ? (
              <div className="empty">
                <div className="empty-title">Nothing tracked yet</div>
                <div className="small">
                  Keep working — the pet is watching active windows in the background.
                </div>
              </div>
            ) : (
              summary.categories.map((c) => (
                <div className="bar-row" key={c.category}>
                  <div className="bar-label">
                    <span
                      className="color-dot"
                      style={{ background: CATEGORY_COLORS[c.category] }}
                    />
                    <span>{CATEGORY_LABELS[c.category]}</span>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{
                        width: `${Math.max(3, (c.minutes / maxCat) * 100)}%`,
                        background: CATEGORY_COLORS[c.category]
                      }}
                    />
                  </div>
                  <div className="bar-value">{fmtMinutes(c.minutes)}</div>
                </div>
              ))
            )}
          </div>

          <div className="card">
            <div className="card-head">
              <div className="card-title">Last 7 days</div>
            </div>
            <div className="week-chart">
              {range.map((d, i) => {
                const isToday = i === range.length - 1
                const h = d.minutes > 0 ? Math.max(5, (d.minutes / maxWeek) * 100) : 3
                const dayLabel = new Date(d.date + 'T00:00:00').toLocaleDateString(undefined, {
                  weekday: 'narrow'
                })
                return (
                  <div
                    className="week-col"
                    key={d.date}
                    title={`${fmtDate(d.date)}: ${fmtMinutes(d.minutes)}`}
                  >
                    <div className="week-val">{d.minutes > 0 ? fmtMinutes(d.minutes) : ''}</div>
                    <div
                      className={`week-bar ${d.minutes > 0 ? '' : 'empty'} ${isToday ? 'today' : ''}`}
                      style={{ height: `${h}%` }}
                    />
                    <div className="week-day">{dayLabel}</div>
                  </div>
                )
              })}
            </div>
            <div className="card-head" style={{ marginTop: 14, marginBottom: 4 }}>
              <div className="card-title">Top apps</div>
            </div>
            {summary.topApps.length === 0 ? (
              <div className="small muted">No app usage tracked yet.</div>
            ) : (
              summary.topApps.map((a) => (
                <div className="bar-row" key={a.app} style={{ gridTemplateColumns: '120px 1fr 52px' }}>
                  <div className="bar-label">
                    <span>{a.app}</span>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{
                        width: `${Math.max(3, (a.minutes / summary.topApps[0].minutes) * 100)}%`,
                        background: 'linear-gradient(90deg, #38bdf8, #818cf8)'
                      }}
                    />
                  </div>
                  <div className="bar-value">{fmtMinutes(a.minutes)}</div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <div className="card-title">Today's timeline</div>
            <div className="small muted">{events.length} sessions recorded</div>
          </div>
          {timeline.length === 0 ? (
            <div className="small muted">No activity captured yet today.</div>
          ) : (
            <div className="timeline">
              {timeline.map((e) => {
                const mins = Math.max(0.1, (e.endTs - e.startTs) / 60000)
                const color = CATEGORY_COLORS[e.category]
                return (
                  <div className="tl-row" key={e.id}>
                    <div className="tl-time">
                      {fmtTime(e.startTs)} – {fmtTime(e.endTs)}
                      <div style={{ fontSize: 11 }}>{fmtMinutes(mins)}</div>
                    </div>
                    <div className="tl-main">
                      <div className="tl-app">{e.app}</div>
                      <div className="tl-title" title={e.title}>
                        {e.title || '(no title)'}
                      </div>
                    </div>
                    <span
                      className="badge"
                      style={{
                        background: `${color}1f`,
                        color,
                        border: `1px solid ${color}55`
                      }}
                    >
                      {CATEGORY_LABELS[e.category]}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
