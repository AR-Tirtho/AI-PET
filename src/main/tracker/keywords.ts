const STOP_WORDS = new Set<string>([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'you', 'are', 'was', 'were', 'will',
  'have', 'has', 'had', 'not', 'but', 'all', 'any', 'can', 'out', 'use', 'using', 'about', 'into',
  'over', 'under', 'then', 'than', 'them', 'they', 'their', 'there', 'here', 'what', 'when', 'where',
  'which', 'who', 'how', 'why', 'new', 'tab', 'window', 'windows', 'google', 'chrome', 'microsoft',
  'edge', 'firefox', 'brave', 'opera', 'youtube', 'reddit', 'facebook', 'home', 'page', 'file', 'edit',
  'view', 'help', 'https', 'http', 'www', 'com', 'net', 'org', 'inc', 'llc', 'untitled', 'inbox',
  'gmail', 'mail', 'outlook', 'online', 'free', 'download', 'login', 'sign', 'account', 'profile',
  'settings', 'plus', 'premium', 'search', 'dashboard', 'main', 'app', 'application', 'browser'
])

export function extractKeywords(titles: string[], limit = 12): { word: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const title of titles) {
    const tokens = title.toLowerCase().match(/[a-z][a-z0-9+#.-]{2,}/g) || []
    for (const raw of tokens) {
      const word = raw.replace(/[.-]+$/, '')
      if (word.length < 3 || word.length > 24) continue
      if (STOP_WORDS.has(word)) continue
      if (/^\d+$/.test(word)) continue
      counts.set(word, (counts.get(word) || 0) + 1)
    }
  }
  return [...counts.entries()]
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
    .slice(0, limit)
}
