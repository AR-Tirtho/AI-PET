import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChatMessage } from '@shared/types'

interface Props {
  refreshKey: number
  petName: string
}

const QUICK_PROMPTS = [
  'What did I work on today?',
  'How can I focus better tomorrow?',
  'Review my skills this week',
  'Draft a LinkedIn post about today\'s work'
]

export function ChatPage({ refreshKey, petName }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const name = petName || 'Pet'

  const load = useCallback(async () => {
    try {
      const list = await window.api.getChat()
      setMessages(list)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoaded(true)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, refreshKey])

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, busy])

  async function send(textArg?: string): Promise<void> {
    const text = (textArg ?? input).trim()
    if (!text || busy) return
    setError('')
    setInput('')
    setBusy(true)
    const tempId = -Date.now()
    setMessages((prev) => [
      ...prev,
      { id: tempId, role: 'user', content: text, createdAt: Date.now() }
    ])
    try {
      const res = await window.api.sendChat(text)
      if (!res.ok) {
        setError(res.error || 'The message could not be answered.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      await load()
      setBusy(false)
      inputRef.current?.focus()
    }
  }

  async function clear(): Promise<void> {
    if (!window.confirm('Clear the whole conversation?')) return
    setError('')
    try {
      await window.api.clearChat()
      setMessages([])
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  function fillPrompt(prompt: string): void {
    setInput(prompt)
    inputRef.current?.focus()
  }

  return (
    <div className="page">
      <div className="page-inner">
        <div className="card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column' }}>
          <div className="card-head" style={{ marginBottom: 4 }}>
            <div>
              <div className="card-title">Chat with {name}</div>
              <div className="small muted">
                {name} sees daily summaries and skill reports, never your raw screen or files.
              </div>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => void clear()}
              disabled={busy || messages.length === 0}
            >
              Clear chat
            </button>
          </div>

          <div className="chat-wrap" style={{ height: 'calc(100vh - 58px - 240px)' }}>
            <div className="chat-messages" ref={scrollRef}>
              {!loaded ? (
                <div className="empty">
                  <span className="spinner" /> Loading conversation…
                </div>
              ) : messages.length === 0 && !busy ? (
                <div className="empty" style={{ margin: 'auto 0' }}>
                  <div className="empty-title">Say hi to {name}</div>
                  <div className="small">
                    Ask about your work patterns, tomorrow&apos;s focus plan, your skill progress, or
                    request a LinkedIn post draft. {name} can never post to LinkedIn for you.
                  </div>
                </div>
              ) : (
                <>
                  {messages.map((m) => (
                    <div className={`msg ${m.role}`} key={m.id}>
                      <div
                        style={{
                          maxWidth: '100%',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: m.role === 'user' ? 'flex-end' : 'flex-start'
                        }}
                      >
                        <div className="small muted" style={{ marginBottom: 3, fontSize: 11 }}>
                          {m.role === 'user' ? 'You' : name}
                        </div>
                        <div className="msg-bubble">{m.content}</div>
                      </div>
                    </div>
                  ))}
                  {busy && (
                    <div className="msg assistant">
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                        <div className="small muted" style={{ marginBottom: 3, fontSize: 11 }}>
                          {name}
                        </div>
                        <div className="msg-bubble row">
                          <span className="spinner" /> thinking…
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {error && (
              <div className="banner error row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                <span>{error}</span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void window.api.openDashboard('settings')}
                >
                  Open Settings
                </button>
              </div>
            )}

            <div className="quick-row" style={{ paddingBottom: 8 }}>
              {QUICK_PROMPTS.map((p) => (
                <button
                  type="button"
                  className="quick-chip"
                  key={p}
                  onClick={() => fillPrompt(p)}
                  disabled={busy}
                >
                  {p}
                </button>
              ))}
            </div>

            <div className="chat-input-row">
              <textarea
                ref={inputRef}
                className="textarea"
                rows={1}
                placeholder={`Message ${name}…`}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    void send()
                  }
                }}
                disabled={busy}
                autoFocus
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void send()}
                disabled={busy || !input.trim()}
              >
                {busy ? <span className="spinner" /> : null}
                {busy ? 'Sending' : 'Send'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
