export const DEFAULT_BLOCKLIST: string[] = [
  '1password',
  'bitwarden',
  'lastpass',
  'keepass',
  'dashlane',
  'enpass',
  'roboform',
  'password manager',
  'incognito',
  'inprivate',
  'private browsing',
  'internet banking',
  'online banking',
  'netbanking',
  'bkash',
  'nagad',
  'bank account',
  'credit card'
]

export function isBlocked(app: string, title: string, extra: string[] = []): boolean {
  const haystack = `${app} ${title}`.toLowerCase()
  const all = [...DEFAULT_BLOCKLIST, ...extra.map((x) => x.trim().toLowerCase()).filter(Boolean)]
  return all.some((term) => haystack.includes(term))
}
