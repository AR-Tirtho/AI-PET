import { useCallback, useEffect, useState } from 'react'
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer
} from 'recharts'
import type { WeeklyReport } from '@shared/types'
import { fmtDate, fmtDateTime, fmtMinutes, shortSkill } from '../util'

interface Props {
  refreshKey: number
}

const PASSION_ROWS: { key: keyof WeeklyReport['passion']; label: string }[] = [
  { key: 'learningRatio', label: 'Learning ratio' },
  { key: 'curiosity', label: 'Curiosity' },
  { key: 'consistency', label: 'Consistency' },
  { key: 'focusDepth', label: 'Focus depth' }
]

export function SkillsPage({ refreshKey }: Props) {
  const [history, setHistory] = useState<WeeklyReport[]>([])
  const [latest, setLatest] = useState<WeeklyReport | null>(null)
  const [selectedWeek, setSelectedWeek] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const [l, h] = await Promise.all([window.api.getLatestSkills(), window.api.getSkillsHistory()])
      setLatest(l)
      setHistory(h)
      setSelectedWeek((prev) => {
        if (prev && h.some((r) => r.week === prev)) return prev
        return l?.week ?? h[0]?.week ?? null
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoaded(true)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, refreshKey])

  async function generate(): Promise<void> {
    setBusy(true)
    setError('')
    try {
      const res = await window.api.generateSkills()
      if (!res.ok) {
        setError(res.error || 'Could not generate the skills report.')
      } else if (res.report) {
        setSelectedWeek(res.report.week)
      }
      await load()
    } finally {
      setBusy(false)
    }
  }

  if (!loaded) {
    return (
      <div className="page">
        <div className="page-inner">
          <div className="empty">
            <span className="spinner" /> Loading skill history…
          </div>
        </div>
      </div>
    )
  }

  const report = history.find((r) => r.week === selectedWeek) || latest
  const scores = report
    ? [...report.scores].sort((a, b) => b.level - a.level)
    : []
  const chartData = scores.map((s) => ({
    subject: shortSkill(s.skill),
    level: s.level,
    previous: s.delta !== null ? Math.max(0, Math.round((s.level - s.delta) * 10) / 10) : 0
  }))
  const hasPrevious = scores.some((s) => s.delta !== null)

  return (
    <div className="page">
      <div className="page-inner">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div className="small muted">
            Weekly evaluation auto-runs Friday evening. You can also run it any time.
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void generate()}
            disabled={busy}
          >
            {busy ? <span className="spinner" /> : null}
            {busy ? 'Evaluating…' : 'Evaluate this week'}
          </button>
        </div>

        {error && <div className="banner error">{error}</div>}

        {!report ? (
          <div className="card">
            <div className="empty">
              <div className="empty-title">No skills report yet</div>
              <div className="small">
                Once you have tracked some work this week, generate a report to see your skill levels,
                passion metrics and next focus areas.
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void generate()}
                disabled={busy}
                style={{ marginTop: 6 }}
              >
                {busy ? <span className="spinner" /> : null}
                {busy ? 'Evaluating…' : 'Generate weekly report'}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="card">
              <div className="card-head">
                <div>
                  <div className="card-title">
                    Week {report.week}
                    {latest && report.week === latest.week ? '' : ' · history'}
                  </div>
                  <div className="small muted">
                    {fmtDate(report.weekStart)} – {fmtDate(report.weekEnd)} · generated{' '}
                    {fmtDateTime(report.generatedAt)}
                  </div>
                </div>
                <div className="row">
                  <span className="pill">{fmtMinutes(report.totalMinutes)} tracked</span>
                  <span className="pill">{report.activeDays} active days</span>
                </div>
              </div>
              <p style={{ margin: 0 }}>{report.summary || 'No summary was returned for this week.'}</p>
            </div>

            <div className="two-col">
              <div className="card">
                <div className="card-head">
                  <div className="card-title">Skill profile</div>
                  <div className="small muted">Level 1–5</div>
                </div>
                <div style={{ width: '100%', height: 350 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={chartData} cx="50%" cy="50%" outerRadius="72%">
                      <PolarGrid stroke="rgba(148,163,184,0.18)" />
                      <PolarAngleAxis
                        dataKey="subject"
                        tick={{ fill: '#94a3b8', fontSize: 11 }}
                      />
                      <PolarRadiusAxis
                        angle={90}
                        domain={[0, 5]}
                        tickCount={6}
                        tick={{ fill: '#64748b', fontSize: 10 }}
                        axisLine={false}
                      />
                      {hasPrevious && (
                        <Radar
                          name="Previous"
                          dataKey="previous"
                          stroke="#64748b"
                          fill="#64748b"
                          fillOpacity={0.08}
                          isAnimationActive={false}
                        />
                      )}
                      <Radar
                        name="This week"
                        dataKey="level"
                        stroke="#f59e0b"
                        fill="#f59e0b"
                        fillOpacity={0.28}
                        isAnimationActive={false}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
                <div className="small muted" style={{ textAlign: 'center' }}>
                  Scores are evidence-calibrated from tracked work each week.
                </div>
              </div>

              <div className="card">
                <div className="card-head">
                  <div className="card-title">Focus next week</div>
                </div>
                <ul className="list">
                  {report.focusNext.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>

                <div className="card-head" style={{ marginTop: 18 }}>
                  <div className="card-title">Passion & engagement</div>
                </div>
                {PASSION_ROWS.map((row) => {
                  const value = report.passion[row.key] as number
                  return (
                    <div className="metric-row" key={row.key}>
                      <div>{row.label}</div>
                      <div className="bar-track">
                        <div
                          className="bar-fill"
                          style={{
                            width: `${Math.max(3, Math.min(100, Math.round(value * 100)))}%`,
                            background: 'linear-gradient(90deg, #f59e0b, #fbbf24)'
                          }}
                        />
                      </div>
                      <div className="bar-value">{Math.round(value * 100)}%</div>
                    </div>
                  )
                })}
                {report.passion.notes.length > 0 && (
                  <ul className="list" style={{ marginTop: 12 }}>
                    {report.passion.notes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="card">
              <div className="card-head">
                <div className="card-title">Skills</div>
                <div className="small muted">Sorted by current level</div>
              </div>
              <div className="skill-grid">
                {scores.map((s) => (
                  <div className="skill-card" key={s.skill}>
                    <div className="skill-head">
                      <div className="skill-name">{s.skill}</div>
                      <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                        <span className="level-badge">{s.level.toFixed(1)} / 5</span>
                        {s.delta !== null && (
                          <span
                            className={`delta ${
                              s.delta > 0.05 ? 'up' : s.delta < -0.05 ? 'down' : 'flat'
                            }`}
                            title="Change from previous report"
                          >
                            {s.delta > 0 ? '+' : ''}
                            {s.delta.toFixed(1)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="skill-meter">
                      <div
                        className="skill-meter-fill"
                        style={{ width: `${Math.max(4, (s.level / 5) * 100)}%` }}
                      />
                    </div>
                    <ul className="skill-evidence">
                      {s.evidence.map((ev, i) => (
                        <li key={i}>{ev}</li>
                      ))}
                    </ul>
                    <div className="conf">Confidence {Math.round(s.confidence * 100)}%</div>
                  </div>
                ))}
              </div>
            </div>

            {history.length > 1 && (
              <div className="card">
                <div className="card-head">
                  <div className="card-title">Past reports</div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {history.map((r) => {
                    const active = r.week === report.week
                    const avg = r.scores.length
                      ? r.scores.reduce((sum, s) => sum + s.level, 0) / r.scores.length
                      : 0
                    return (
                      <button
                        type="button"
                        key={r.week}
                        className="btn"
                        onClick={() => setSelectedWeek(r.week)}
                        style={{
                          justifyContent: 'space-between',
                          textAlign: 'left',
                          borderColor: active ? 'rgba(245, 158, 11, 0.6)' : undefined,
                          background: active ? 'rgba(245, 158, 11, 0.08)' : undefined
                        }}
                      >
                        <span>
                          Week {r.week} · {fmtDate(r.weekStart)} – {fmtDate(r.weekEnd)}
                        </span>
                        <span className="small muted">
                          avg {avg.toFixed(1)} · {fmtMinutes(r.totalMinutes)}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
