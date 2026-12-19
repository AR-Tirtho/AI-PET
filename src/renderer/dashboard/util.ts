export function fmtMinutes(mins: number): string {
  if (!mins || mins < 1) return '0m'
  const h = Math.floor(mins / 60)
  const m = Math.round(mins % 60)
  if (h <= 0) return `${m}m`
  if (m === 0) return `${h}h`
  return `${h}h ${m}m`
}

export function fmtTime(ts: number): string {
  const d = new Date(ts)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function fmtDateTime(ts: number): string {
  const d = new Date(ts)
  return d.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export function fmtDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map((n) => parseInt(n, 10))
  const date = new Date(y, (m || 1) - 1, d || 1)
  return date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
}

const SKILL_SHORT: Record<string, string> = {
  'Routing & Switching (BGP/OSPF/MPLS/VLAN)': 'Routing & Switching',
  'TCP/IP & Network Protocols': 'TCP/IP',
  'ISP & Core Network Operations': 'ISP & Core',
  'Network Security': 'Net Security',
  'Monitoring & Observability': 'Monitoring',
  'Troubleshooting & Incident Response': 'Troubleshooting',
  'Linux & CLI': 'Linux & CLI',
  'Automation & Scripting': 'Automation',
  'Documentation & Reporting': 'Documentation',
  'Communication & Collaboration': 'Communication',
  'NOC & IT Service Management': 'NOC & ITSM'
}

export function shortSkill(name: string): string {
  if (SKILL_SHORT[name]) return SKILL_SHORT[name]
  return name.split(' (')[0].slice(0, 18)
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(ta)
      return ok
    } catch {
      return false
    }
  }
}
