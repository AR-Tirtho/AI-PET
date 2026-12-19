export interface SkillDef {
  name: string
  keywords: string[]
}

export const SKILLS: SkillDef[] = [
  {
    name: 'Routing & Switching (BGP/OSPF/MPLS/VLAN)',
    keywords: [
      'bgp', 'ospf', 'mpls', 'vlan', 'eigrp', 'isis', 'static route', 'routing', 'routing table',
      'router', 'switch', 'switching', 'cisco', 'juniper', 'mikrotik', 'winbox', 'huawei',
      'netconf', 'route reflector', 'peering', 'prefix list', 'route map', 'vrf'
    ]
  },
  {
    name: 'TCP/IP & Network Protocols',
    keywords: [
      'tcp', 'udp', 'ipv4', 'ipv6', 'dns', 'dhcp', 'http', 'https', 'ping', 'traceroute', 'tracert',
      'wireshark', 'packet', 'capture', 'mtr', 'nslookup', 'dig', 'packet loss', 'mtu', 'nat',
      'pppoe', 'radius', 'netflow', 'sflow'
    ]
  },
  {
    name: 'ISP & Core Network Operations',
    keywords: [
      'isp', 'core', 'upstream', 'backhaul', 'transmission', 'olt', 'ont', 'bts', 'nms', 'noc',
      'broadband', 'fttx', 'fiber', 'link down', 'latency', 'utilization', 'bandwidth', 'capacity',
      'outage'
    ]
  },
  {
    name: 'Network Security',
    keywords: [
      'firewall', 'acl', 'ipsec', 'vpn', 'ddos', 'fortinet', 'fortigate', 'palo alto', 'pfsense',
      'security', 'attack', 'blocklist', 'port scan'
    ]
  },
  {
    name: 'Monitoring & Observability',
    keywords: [
      'snmp', 'grafana', 'zabbix', 'prtg', 'librenms', 'observium', 'cacti', 'solarwinds', 'nagios',
      'prometheus', 'dashboard', 'alert', 'alarm', 'graph', 'metrics', 'monitoring'
    ]
  },
  {
    name: 'Troubleshooting & Incident Response',
    keywords: [
      'incident', 'outage', 'fault', 'troubleshoot', 'root cause', 'rca', 'ticket', 'escalation',
      'restore', 'recovery', 'link flap', 'flapping', 'degraded', 'unreachable'
    ]
  },
  {
    name: 'Linux & CLI',
    keywords: [
      'linux', 'ubuntu', 'centos', 'bash', 'ssh', 'terminal', 'powershell', 'command', 'curl',
      'grep', 'cron', 'systemd', 'vim'
    ]
  },
  {
    name: 'Automation & Scripting',
    keywords: [
      'python', 'ansible', 'script', 'automation', 'netmiko', 'paramiko', 'jinja', 'api', 'postman',
      'docker', 'terraform', 'playbook', 'cron job', 'javascript', 'node'
    ]
  },
  {
    name: 'Documentation & Reporting',
    keywords: [
      'confluence', 'notion', 'documentation', 'report', 'excel', 'spreadsheet', 'diagram',
      'draw.io', 'visio', 'onenote', 'google docs', 'write-up', 'change request'
    ]
  },
  {
    name: 'Communication & Collaboration',
    keywords: [
      'teams', 'slack', 'outlook', 'email', 'gmail', 'meeting', 'zoom', 'webex', 'call', 'whatsapp',
      'telegram', 'discussion', 'handover'
    ]
  },
  {
    name: 'NOC & IT Service Management',
    keywords: [
      'jira', 'servicenow', 'itsm', 'ticketing', 'sla', 'shift', 'handover', 'ticket queue',
      'change management'
    ]
  }
]

export const SKILL_NAMES: string[] = SKILLS.map((s) => s.name)

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const SKILL_PATTERNS = SKILLS.map((s) => ({
  name: s.name,
  re: new RegExp(`\\b(?:${s.keywords.map(escapeRegex).join('|')})\\b`, 'gi')
}))

export function countSkillMentions(titles: string[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const s of SKILLS) counts[s.name] = 0
  for (const title of titles) {
    for (const { name, re } of SKILL_PATTERNS) {
      re.lastIndex = 0
      const m = title.match(re)
      if (m) counts[name] += Math.min(m.length, 3)
    }
  }
  return counts
}
