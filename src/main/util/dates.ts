export const DAY_MS = 24 * 60 * 60 * 1000

export function ymd(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseYmd(s: string): Date {
  const [y, m, d] = s.split('-').map((n) => parseInt(n, 10))
  return new Date(y, (m || 1) - 1, d || 1)
}

export function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

export function endOfDay(d: Date): number {
  return startOfDay(d) + DAY_MS
}

export function addDays(d: Date, n: number): Date {
  const out = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  out.setDate(out.getDate() + n)
  return out
}

export interface WeekRange {
  key: string
  monday: Date
  nextMonday: Date
  weekStart: string
  weekEnd: string
}

export function isoWeekKey(d: Date): string {
  const t = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const dayNum = t.getDay() || 7
  t.setDate(t.getDate() + 4 - dayNum)
  const yearStart = new Date(t.getFullYear(), 0, 1)
  const weekNo = Math.ceil(((t.getTime() - yearStart.getTime()) / DAY_MS + 1) / 7)
  return `${t.getFullYear()}-W${String(weekNo).padStart(2, '0')}`
}

export function weekRange(d: Date): WeekRange {
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const offset = (monday.getDay() + 6) % 7
  monday.setDate(monday.getDate() - offset)
  const nextMonday = new Date(monday)
  nextMonday.setDate(monday.getDate() + 7)
  return {
    key: isoWeekKey(monday),
    monday,
    nextMonday,
    weekStart: ymd(monday),
    weekEnd: ymd(new Date(nextMonday.getTime() - DAY_MS))
  }
}

export function prettyDate(dateStr: string): string {
  const d = parseYmd(dateStr)
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
}
