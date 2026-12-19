import type { Category } from '../../shared/types'

interface Rule {
  category: Category
  re: RegExp
}

const RULES: Rule[] = [
  {
    category: 'meetings',
    re: /\b(zoom|webex|google meet|meet\.google|teams meeting|meeting|conference call|online meeting)\b/i
  },
  {
    category: 'troubleshooting',
    re: /\b(wireshark|tcpdump|incident|outage|troubleshoot\w*|root cause|rca|fault|link down|flapping|packet loss|unreachable|timeout|degraded|high latency)\b/i
  },
  {
    category: 'monitoring',
    re: /\b(grafana|zabbix|prtg|librenms|observium|cacti|solarwinds|nagios|snmp|netflow|sflow|nms|monitoring|monitor dashboard)\b/i
  },
  {
    category: 'network-ops',
    re: /\b(bgp|ospf|mpls|vlan|eigrp|isis|netconf|router|switch|mikrotik|winbox|cisco|juniper|huawei|olt|ont|pppoe|peering|upstream|backhaul|transmission|bts|securecrt|putty|mobaxterm|ssh|jira|servicenow|itsm|ticket queue)\b/i
  },
  {
    category: 'learning',
    re: /\b(udemy|coursera|pluralsight|linkedin learning|tutorial|training|course|ccna|ccnp|ccie|jncia|jncip|hcia|hcip|hcna|study|eve-ng|gns3|packet tracer|lab)\b/i
  },
  {
    category: 'coding',
    re: /\b(visual studio|vscode|vs code|cursor|pycharm|intellij|webstorm|android studio|github|gitlab|bitbucket|ansible|python|docker|kubernetes|npm|node\.js|powershell|terminal|cmd\.exe|stack ?overflow|netmiko|paramiko|script|automation)\b/i
  },
  {
    category: 'documentation',
    re: /\b(confluence|notion|onenote|google docs|word|excel|spreadsheet|visio|draw\.io|diagrams\.net|lucidchart|documentation|wiki|report)\b/i
  },
  {
    category: 'communication',
    re: /\b(slack|microsoft teams|teams|discord|whatsapp|telegram|skype|messenger|signal|outlook|gmail|thunderbird|webmail|mail)\b/i
  },
  {
    category: 'entertainment',
    re: /\b(netflix|spotify|tiktok|instagram|facebook|twitter|reddit|steam|epic games|valorant|fortnite|pubg|game|prime video|music|song|youtube)\b/i
  }
]

const BROWSERS = /\b(chrome|edge|firefox|brave|opera|vivaldi|arc)\b/i

export function categorize(app: string, title: string): Category {
  const text = `${app} ${title}`
  for (const rule of RULES) {
    if (rule.re.test(text)) return rule.category
  }
  if (BROWSERS.test(app)) return 'browsing'
  return 'other'
}

export const FOCUS_CATEGORIES: Category[] = ['network-ops', 'monitoring', 'troubleshooting', 'documentation', 'coding']
export const DEEP_WORK_CATEGORIES: Category[] = [...FOCUS_CATEGORIES, 'learning']
