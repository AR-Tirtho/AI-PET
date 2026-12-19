import { getDb } from './index'
import type {
  ActivityEvent,
  Category,
  ChatMessage,
  DailyDigest,
  DraftStatus,
  LinkedinDraft,
  WeeklyReport
} from '../../shared/types'

interface EventRow {
  id: number
  app: string
  title: string
  category: string
  start_ts: number
  end_ts: number
}

function mapEvent(r: EventRow): ActivityEvent {
  return {
    id: r.id,
    app: r.app,
    title: r.title,
    category: r.category as Category,
    startTs: r.start_ts,
    endTs: r.end_ts
  }
}

export function insertEvent(
  app: string,
  title: string,
  category: Category,
  startTs: number,
  endTs: number
): number {
  const info = getDb()
    .prepare('INSERT INTO activity_events (app, title, category, start_ts, end_ts) VALUES (?, ?, ?, ?, ?)')
    .run(app, title, category, startTs, endTs)
  return Number(info.lastInsertRowid)
}

export function updateEventEnd(id: number, endTs: number): void {
  getDb().prepare('UPDATE activity_events SET end_ts = ? WHERE id = ?').run(endTs, id)
}

export function deleteEvent(id: number): void {
  getDb().prepare('DELETE FROM activity_events WHERE id = ?').run(id)
}

export function getEventsBetween(startMs: number, endMs: number): ActivityEvent[] {
  const rows = getDb()
    .prepare(
      'SELECT id, app, title, category, start_ts, end_ts FROM activity_events WHERE end_ts > ? AND start_ts < ? ORDER BY start_ts ASC'
    )
    .all(startMs, endMs) as EventRow[]
  return rows.map(mapEvent)
}

export function pruneEvents(olderThanMs: number): number {
  const info = getDb().prepare('DELETE FROM activity_events WHERE end_ts < ?').run(olderThanMs)
  return info.changes
}

export function saveDigest(digest: DailyDigest): void {
  getDb()
    .prepare(
      'INSERT INTO daily_digests (date, digest_json, created_at) VALUES (?, ?, ?) ON CONFLICT(date) DO UPDATE SET digest_json = excluded.digest_json, created_at = excluded.created_at'
    )
    .run(digest.date, JSON.stringify(digest), Date.now())
}

export function getDigest(date: string): DailyDigest | null {
  const row = getDb().prepare('SELECT digest_json FROM daily_digests WHERE date = ?').get(date) as
    | { digest_json: string }
    | undefined
  if (!row) return null
  try {
    return JSON.parse(row.digest_json) as DailyDigest
  } catch {
    return null
  }
}

export function getDigestsFrom(sinceDate: string): DailyDigest[] {
  const rows = getDb()
    .prepare('SELECT digest_json FROM daily_digests WHERE date >= ? ORDER BY date DESC')
    .all(sinceDate) as { digest_json: string }[]
  const out: DailyDigest[] = []
  for (const r of rows) {
    try {
      out.push(JSON.parse(r.digest_json) as DailyDigest)
    } catch {
      /* skip corrupt */
    }
  }
  return out
}

export function getRecentDigests(limit: number): DailyDigest[] {
  const rows = getDb()
    .prepare('SELECT digest_json FROM daily_digests ORDER BY date DESC LIMIT ?')
    .all(limit) as { digest_json: string }[]
  return rows
    .map((r) => {
      try {
        return JSON.parse(r.digest_json) as DailyDigest
      } catch {
        return null
      }
    })
    .filter((d): d is DailyDigest => d !== null)
}

export function saveReport(report: WeeklyReport): void {
  getDb()
    .prepare(
      'INSERT INTO weekly_reports (week, report_json, created_at) VALUES (?, ?, ?) ON CONFLICT(week) DO UPDATE SET report_json = excluded.report_json, created_at = excluded.created_at'
    )
    .run(report.week, JSON.stringify(report), Date.now())
}

export function getReport(week: string): WeeklyReport | null {
  const row = getDb().prepare('SELECT report_json FROM weekly_reports WHERE week = ?').get(week) as
    | { report_json: string }
    | undefined
  if (!row) return null
  try {
    return JSON.parse(row.report_json) as WeeklyReport
  } catch {
    return null
  }
}

export function getReports(): WeeklyReport[] {
  const rows = getDb().prepare('SELECT report_json FROM weekly_reports ORDER BY week DESC').all() as {
    report_json: string
  }[]
  return rows
    .map((r) => {
      try {
        return JSON.parse(r.report_json) as WeeklyReport
      } catch {
        return null
      }
    })
    .filter((r): r is WeeklyReport => r !== null)
}

export function getLatestReportBefore(week: string): WeeklyReport | null {
  const row = getDb()
    .prepare('SELECT report_json FROM weekly_reports WHERE week < ? ORDER BY week DESC LIMIT 1')
    .get(week) as { report_json: string } | undefined
  if (!row) return null
  try {
    return JSON.parse(row.report_json) as WeeklyReport
  } catch {
    return null
  }
}

interface DraftRow {
  id: number
  created_at: number
  topic: string
  content: string
  status: string
  source: string
}

function mapDraft(r: DraftRow): LinkedinDraft {
  return {
    id: r.id,
    createdAt: r.created_at,
    topic: r.topic,
    content: r.content,
    status: r.status as DraftStatus,
    source: r.source === 'weekly' ? 'weekly' : 'topic'
  }
}

export function listDrafts(limit = 100): LinkedinDraft[] {
  const rows = getDb()
    .prepare('SELECT id, created_at, topic, content, status, source FROM linkedin_drafts ORDER BY created_at DESC LIMIT ?')
    .all(limit) as DraftRow[]
  return rows.map(mapDraft)
}

export function insertDraft(d: {
  topic: string
  content: string
  source: 'topic' | 'weekly'
  status?: DraftStatus
}): LinkedinDraft {
  const createdAt = Date.now()
  const info = getDb()
    .prepare('INSERT INTO linkedin_drafts (created_at, topic, content, status, source) VALUES (?, ?, ?, ?, ?)')
    .run(createdAt, d.topic, d.content, d.status || 'draft', d.source)
  return {
    id: Number(info.lastInsertRowid),
    createdAt,
    topic: d.topic,
    content: d.content,
    status: d.status || 'draft',
    source: d.source
  }
}

export function updateDraft(id: number, patch: { content?: string; status?: DraftStatus }): void {
  if (typeof patch.content === 'string') {
    getDb().prepare('UPDATE linkedin_drafts SET content = ? WHERE id = ?').run(patch.content, id)
  }
  if (patch.status) {
    getDb().prepare('UPDATE linkedin_drafts SET status = ? WHERE id = ?').run(patch.status, id)
  }
}

export function hasWeeklyDraftSince(createdAfterMs: number): boolean {
  const row = getDb()
    .prepare("SELECT id FROM linkedin_drafts WHERE source = 'weekly' AND created_at >= ? LIMIT 1")
    .get(createdAfterMs) as { id: number } | undefined
  return !!row
}

interface ChatRow {
  id: number
  role: string
  content: string
  created_at: number
}

export function getChatMessages(limit = 200): ChatMessage[] {
  const rows = getDb()
    .prepare('SELECT id, role, content, created_at FROM chat_messages ORDER BY id DESC LIMIT ?')
    .all(limit) as ChatRow[]
  return rows
    .reverse()
    .map((r) => ({
      id: r.id,
      role: r.role === 'user' ? 'user' : 'assistant',
      content: r.content,
      createdAt: r.created_at
    }))
}

export function insertChatMessage(role: 'user' | 'assistant', content: string): number {
  const info = getDb()
    .prepare('INSERT INTO chat_messages (role, content, created_at) VALUES (?, ?, ?)')
    .run(role, content, Date.now())
  return Number(info.lastInsertRowid)
}

export function clearChatMessages(): void {
  getDb().prepare('DELETE FROM chat_messages').run()
}

export function getTopicLastUsed(key: string): number | null {
  const row = getDb().prepare('SELECT last_used FROM topic_history WHERE topic_key = ?').get(key) as
    | { last_used: number }
    | undefined
  return row ? row.last_used : null
}

export function touchTopic(key: string, topic: string): void {
  const now = Date.now()
  getDb()
    .prepare(
      `INSERT INTO topic_history (topic_key, topic, first_used, last_used) VALUES (?, ?, ?, ?)
       ON CONFLICT(topic_key) DO UPDATE SET last_used = excluded.last_used, topic = excluded.topic`
    )
    .run(key, topic, now, now)
}
