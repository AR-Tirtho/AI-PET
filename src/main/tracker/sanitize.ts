export function sanitizeTitle(raw: string): string {
  if (!raw) return ''
  let t = raw
  t = t.replace(/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, '[email]')
  t = t.replace(/\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b/g, '[mac]')
  t = t.replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, '[ip]')
  t = t.replace(/\b(?:[0-9a-fA-F]{1,4}:){3,7}[0-9a-fA-F]{0,4}\b/g, '[ipv6]')
  t = t.replace(/\b(?:INC|REQ|CHG|TASK|SR|CS|TT|TKT|CASE)[-_#]?\d{4,}\b/gi, '[ticket]')
  t = t.replace(/\+?880\d{9,10}\b/g, '[phone]')
  t = t.replace(/\b01\d{9}\b/g, '[phone]')
  t = t.replace(/\b[A-Fa-f0-9]{32,}\b/g, '[secret]')
  t = t.replace(/\s+/g, ' ').trim()
  return t.slice(0, 180)
}
