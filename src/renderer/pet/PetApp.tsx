import { useEffect, useRef } from 'react'
import type { PetSpecies } from '@shared/types'
import {
  drawPet,
  hitTestPet,
  PET_HALF_WIDTH,
  PET_SCALE,
  PET_TOP,
  petTopOffset,
  type PetHit,
  type PetReaction,
  type PetState
} from './petDraw'

const SIDE_MARGIN = PET_HALF_WIDTH + 18
const REACTION_PET_MS = 1900
const REACTION_TAIL_MS = 1150
const REACTION_DROP_MS = 480
const WAKE_MS = 30000
const CRY_MS = 1900
const CONVERSATION_IDLE_MS = 120000
const LEG_MULTI_CLICK_MS = 650

const TAIL_CRY: Record<PetSpecies, string> = {
  cat: 'Mew!',
  dog: 'Woof!',
  bird: 'Chirp!',
  bunny: 'Squeak!'
}

interface TailVoice {
  base: number
  peak: number
  mid: number
  end: number
  vibRate: number
  vibDepth: number
  dur: number
  cutoff: number
  gain: number
}

const TAIL_VOICE: Record<PetSpecies, TailVoice> = {
  cat: { base: 480, peak: 780, mid: 640, end: 360, vibRate: 27, vibDepth: 16, dur: 0.4, cutoff: 2600, gain: 0.09 },
  dog: { base: 180, peak: 320, mid: 230, end: 110, vibRate: 18, vibDepth: 7, dur: 0.34, cutoff: 1400, gain: 0.11 },
  bird: { base: 1450, peak: 2650, mid: 2100, end: 1500, vibRate: 38, vibDepth: 55, dur: 0.2, cutoff: 5200, gain: 0.055 },
  bunny: { base: 820, peak: 1350, mid: 1050, end: 700, vibRate: 31, vibDepth: 25, dur: 0.26, cutoff: 3600, gain: 0.065 }
}

interface BubbleChatMessage {
  role: 'user' | 'assistant'
  content: string
}

interface DragState {
  pointerId: number
  startMouseX: number
  startMouseY: number
  offsetX: number
  offsetY: number
  moved: boolean
  hit: PetHit
}

interface PetRuntime {
  x: number
  baselineY: number
  species: PetSpecies
  viewW: number
  viewH: number
  dir: 1 | -1
  state: PetState
  stateUntil: number
  targetX: number | null
  targetY: number | null
  aiBusy: boolean
  userActive: boolean
  celebrateUntil: number
  reaction: PetReaction
  reactionStart: number
  reactionUntil: number
  message: string
  messageUntil: number
  messageChat: boolean
  nextBlinkAt: number
  blinkUntil: number
  mouse: { x: number; y: number } | null
  hoverHit: PetHit
  overPet: boolean
  overBubble: boolean
  interactive: boolean
  bubbleShown: boolean
  bubbleText: string
  bubbleBelow: boolean
  drag: DragState | null
  sleepPinned: boolean
  wakeUntil: number
}

function readFrac(key: string): number | null {
  try {
    const value = parseFloat(localStorage.getItem(key) ?? '')
    if (!Number.isFinite(value)) return null
    return Math.min(1, Math.max(0, value))
  } catch {
    return null
  }
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function PetApp(): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const bubbleRef = useRef<HTMLDivElement | null>(null)
  const bubbleTextRef = useRef<HTMLSpanElement | null>(null)
  const chatListRef = useRef<HTMLDivElement | null>(null)
  const chatStatusRef = useRef<HTMLDivElement | null>(null)
  const chatFormRef = useRef<HTMLFormElement | null>(null)
  const chatInputRef = useRef<HTMLInputElement | null>(null)
  const chatSendRef = useRef<HTMLButtonElement | null>(null)
  const chatCloseRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const bubble = bubbleRef.current
    const bubbleText = bubbleTextRef.current
    const chatList = chatListRef.current
    const chatStatus = chatStatusRef.current
    const chatForm = chatFormRef.current
    const chatInput = chatInputRef.current
    const chatSend = chatSendRef.current
    const chatClose = chatCloseRef.current
    if (
      !canvas ||
      !bubble ||
      !bubbleText ||
      !chatList ||
      !chatStatus ||
      !chatForm ||
      !chatInput ||
      !chatSend ||
      !chatClose
    ) {
      return
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const W = (): number => Math.max(1, window.innerWidth)
    const H = (): number => Math.max(1, window.innerHeight)

    const clampX = (x: number): number => {
      const margin = Math.min(SIDE_MARGIN, W() / 2)
      return clampNumber(x, margin, Math.max(margin, W() - margin))
    }
    const clampY = (y: number): number => {
      const minY = Math.min(H() / 2, PET_TOP + 10)
      const maxY = Math.max(minY, H() - 12)
      return clampNumber(y, minY, maxY)
    }

    const viewW = W()
    const viewH = H()
    const now0 = performance.now()
    const savedX = readFrac('pet.xFrac')
    const savedY = readFrac('pet.yFrac')

    const rt: PetRuntime = {
      x: clampX((savedX ?? 0.72) * viewW),
      baselineY: savedY === null ? clampY(viewH - 38) : clampY(savedY * viewH),
      species: 'cat',
      viewW,
      viewH,
      dir: 1,
      state: 'idle',
      stateUntil: now0 + 2500,
      targetX: null,
      targetY: null,
      aiBusy: false,
      userActive: true,
      celebrateUntil: 0,
      reaction: 'none',
      reactionStart: 0,
      reactionUntil: 0,
      message: '',
      messageUntil: 0,
      messageChat: false,
      nextBlinkAt: now0 + 3000,
      blinkUntil: 0,
      mouse: null,
      hoverHit: 'none',
      overPet: false,
      overBubble: false,
      interactive: false,
      bubbleShown: false,
      bubbleText: '',
      bubbleBelow: false,
      drag: null,
      sleepPinned: false,
      wakeUntil: 0
    }

    const setInteractive = (value: boolean): void => {
      if (rt.interactive === value) return
      rt.interactive = value
      window.api.petSetInteractive(value)
    }

    let audioCtx: AudioContext | null = null
    const playTailCry = (species: PetSpecies): void => {
      try {
        audioCtx ??= new AudioContext()
        const ac = audioCtx
        if (ac.state === 'suspended') void ac.resume()
        const voice = TAIL_VOICE[species]
        const t0 = ac.currentTime + 0.01
        const d = voice.dur

        const out = ac.createGain()
        out.gain.setValueAtTime(0.0001, t0)
        out.gain.exponentialRampToValueAtTime(voice.gain, t0 + 0.025)
        out.gain.exponentialRampToValueAtTime(voice.gain * 0.6, t0 + d * 0.45)
        out.gain.exponentialRampToValueAtTime(0.0001, t0 + d)
        out.connect(ac.destination)

        const filter = ac.createBiquadFilter()
        filter.type = 'lowpass'
        filter.frequency.setValueAtTime(voice.cutoff, t0)
        filter.Q.value = 0.8
        filter.connect(out)

        const osc = ac.createOscillator()
        osc.type = 'triangle'
        osc.frequency.setValueAtTime(voice.base, t0)
        osc.frequency.exponentialRampToValueAtTime(voice.peak, t0 + d * 0.18)
        osc.frequency.exponentialRampToValueAtTime(voice.mid, t0 + d * 0.5)
        osc.frequency.exponentialRampToValueAtTime(voice.end, t0 + d)
        osc.connect(filter)

        const harmonic = ac.createOscillator()
        harmonic.type = 'sine'
        harmonic.frequency.setValueAtTime(voice.base * 2, t0)
        harmonic.frequency.exponentialRampToValueAtTime(voice.peak * 2, t0 + d * 0.18)
        harmonic.frequency.exponentialRampToValueAtTime(voice.mid * 2, t0 + d * 0.5)
        harmonic.frequency.exponentialRampToValueAtTime(voice.end * 2, t0 + d)
        const harmonicGain = ac.createGain()
        harmonicGain.gain.value = 0.18
        harmonic.connect(harmonicGain)
        harmonicGain.connect(filter)

        const vibrato = ac.createOscillator()
        vibrato.type = 'sine'
        vibrato.frequency.value = voice.vibRate
        const vibratoGain = ac.createGain()
        vibratoGain.gain.value = voice.vibDepth
        vibrato.connect(vibratoGain)
        vibratoGain.connect(osc.frequency)

        osc.start(t0)
        harmonic.start(t0)
        vibrato.start(t0)
        osc.stop(t0 + d + 0.02)
        harmonic.stop(t0 + d + 0.02)
        vibrato.stop(t0 + d + 0.02)
      } catch {
        void 0
      }
    }

    let settingsAlive = true
    void window.api
      .getSettings()
      .then((settings) => {
        if (settingsAlive && settings.petSpecies) rt.species = settings.petSpecies
      })
      .catch(() => void 0)

    let lastCursor = 'default'
    const updateCursor = (): void => {
      const next = rt.drag
        ? rt.drag.moved
          ? 'grabbing'
          : 'grab'
        : rt.overBubble
          ? 'pointer'
          : rt.overPet
            ? 'grab'
            : 'default'
      if (next !== lastCursor) {
        lastCursor = next
        canvas.style.cursor = next
      }
    }

    const hitAt = (mx: number, my: number): PetHit => {
      const sleeping = rt.state === 'sleep' && rt.reaction === 'none'
      return hitTestPet(
        ((mx - rt.x) * rt.dir) / PET_SCALE,
        (my - rt.baselineY) / PET_SCALE,
        sleeping,
        rt.species
      )
    }

    const bubbleUnderMouse = (): boolean => {
      if (!rt.messageChat || !rt.mouse || !rt.bubbleShown) return false
      const r = bubble.getBoundingClientRect()
      if (r.width <= 0 || r.height <= 0) return false
      return (
        rt.mouse.x >= r.left &&
        rt.mouse.x <= r.right &&
        rt.mouse.y >= r.top &&
        rt.mouse.y <= r.bottom
      )
    }

    const syncHover = (): void => {
      if (rt.drag) {
        rt.overBubble = false
        setInteractive(true)
        updateCursor()
        return
      }
      const hit = rt.mouse ? hitAt(rt.mouse.x, rt.mouse.y) : 'none'
      rt.hoverHit = hit
      rt.overPet = hit !== 'none'
      rt.overBubble = bubbleUnderMouse()
      setInteractive(rt.overPet || rt.overBubble)
      updateCursor()
    }

    const savePosition = (): void => {
      try {
        localStorage.setItem(
          'pet.xFrac',
          clampNumber(rt.x / Math.max(1, rt.viewW), 0, 1).toFixed(3)
        )
        localStorage.setItem(
          'pet.yFrac',
          clampNumber(rt.baselineY / Math.max(1, rt.viewH), 0, 1).toFixed(3)
        )
      } catch {
        void 0
      }
    }

    const pickTarget = (): { x: number; y: number } => {
      const minX = Math.min(W() / 2, SIDE_MARGIN + 10)
      const maxX = Math.max(minX, W() - SIDE_MARGIN - 10)
      const minY = Math.min(H() / 2, PET_TOP + 30)
      const maxY = Math.max(minY, H() - 28)
      let best = { x: minX, y: minY }
      let bestDist = -1
      for (let i = 0; i < 6; i++) {
        const x = minX + Math.random() * (maxX - minX)
        const y = minY + Math.random() * (maxY - minY)
        const dist = Math.hypot(x - rt.x, y - rt.baselineY)
        if (dist > bestDist) {
          bestDist = dist
          best = { x, y }
        }
        if (dist >= 160) break
      }
      return best
    }

    const triggerReaction = (kind: 'pet' | 'tail'): void => {
      const now = performance.now()
      rt.reaction = kind
      rt.reactionStart = now
      rt.reactionUntil = now + (kind === 'pet' ? REACTION_PET_MS : REACTION_TAIL_MS)
      rt.targetX = null
      rt.targetY = null
      if (rt.state === 'walk') {
        rt.state = 'idle'
      }
      rt.stateUntil = Math.max(rt.stateUntil, rt.reactionUntil + 1400 + Math.random() * 1400)
    }

    let legClickCount = 0
    let lastLegClickAt = 0
    let legClickTimer: number | null = null
    let legChatRequestedAt = Number.NEGATIVE_INFINITY
    const resetLegClicks = (): void => {
      if (legClickTimer !== null) {
        window.clearTimeout(legClickTimer)
        legClickTimer = null
      }
      legClickCount = 0
      lastLegClickAt = 0
    }

    let chatMessages: BubbleChatMessage[] = []
    let chatBusy = false
    let chatUntil = 0
    let chatSeq = 0
    let inputModeOn = false

    const setChatStatus = (text: string, error = false): void => {
      chatStatus.textContent = text
      chatStatus.classList.toggle('error', error)
    }

    const renderChatMessages = (): void => {
      chatList.replaceChildren()
      for (const item of chatMessages) {
        const row = document.createElement('div')
        row.className = `bubble-msg ${item.role}`
        row.textContent = item.content
        chatList.append(row)
      }
      chatList.scrollTop = chatList.scrollHeight
    }

    const appendChatMessage = (role: BubbleChatMessage['role'], content: string): void => {
      chatMessages.push({ role, content })
      renderChatMessages()
    }

    const ensureInputMode = (focus: boolean): void => {
      if (!rt.messageChat) return
      chatUntil = performance.now() + CONVERSATION_IDLE_MS
      if (inputModeOn) {
        if (focus) chatInput.focus()
        return
      }
      inputModeOn = true
      void window.api
        .petSetInputMode(true, focus)
        .then(() => {
          if (rt.messageChat && focus) chatInput.focus()
        })
        .catch(() => {
          inputModeOn = false
          if (rt.messageChat) {
            setChatStatus('Could not activate the chat input. Click the bubble and try again.', true)
          }
        })
    }

    const closeConversation = (): void => {
      if (!rt.messageChat) return
      rt.messageChat = false
      rt.message = ''
      rt.messageUntil = 0
      rt.bubbleText = ''
      bubbleText.textContent = ''
      chatSeq += 1
      chatBusy = false
      chatMessages = []
      chatUntil = 0
      chatList.replaceChildren()
      chatInput.value = ''
      chatSend.disabled = false
      setChatStatus('')
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      if (inputModeOn) {
        inputModeOn = false
        void window.api.petSetInputMode(false).catch(() => void 0)
      }
      bubble.classList.remove('chat')
      bubble.classList.add('hidden')
      rt.bubbleShown = false
      rt.overBubble = false
      rt.stateUntil = Math.min(rt.stateUntil, performance.now() + 800)
      resetLegClicks()
      syncHover()
    }

    const openConversation = (initial: string, focus: boolean): void => {
      const now = performance.now()
      resetLegClicks()
      if (rt.messageChat) {
        if (initial) appendChatMessage('assistant', initial)
        chatUntil = now + CONVERSATION_IDLE_MS
        bubble.classList.add('chat')
        bubble.classList.remove('hidden')
        rt.bubbleShown = true
        if (focus) ensureInputMode(true)
        syncHover()
        return
      }
      rt.messageChat = true
      rt.message = ''
      rt.messageUntil = 0
      rt.bubbleText = ''
      bubbleText.textContent = ''
      rt.targetX = null
      rt.targetY = null
      if (rt.state === 'walk') rt.state = 'idle'
      chatSeq += 1
      chatBusy = false
      chatMessages = initial ? [{ role: 'assistant', content: initial }] : []
      chatUntil = now + CONVERSATION_IDLE_MS
      chatInput.value = ''
      chatSend.disabled = false
      setChatStatus('')
      renderChatMessages()
      bubble.classList.remove('hidden')
      bubble.classList.add('chat')
      bubble.title = ''
      rt.bubbleShown = true
      if (focus) ensureInputMode(true)
      syncHover()
    }

    const offPet = window.api.onPetEvent((e) => {
      const now = performance.now()
      if (e.activity) {
        const wasActive = rt.userActive
        rt.userActive = e.activity === 'active'
        if (rt.userActive) rt.wakeUntil = 0
        if (
          !wasActive &&
          rt.userActive &&
          rt.state === 'sleep' &&
          !rt.sleepPinned &&
          now >= rt.wakeUntil
        ) {
          rt.state = 'idle'
          rt.stateUntil = now + 900 + Math.random() * 1200
        }
      }
      if (e.species) rt.species = e.species
      if (e.aiBusy !== undefined) rt.aiBusy = e.aiBusy
      if (e.celebrate) {
        rt.celebrateUntil = now + 2600
        rt.targetX = null
        rt.targetY = null
      }
      if (e.message) {
        if (e.chatPrompt) {
          openConversation(e.message, !!e.chatFocus)
        } else if (rt.messageChat) {
          appendChatMessage('assistant', e.message)
          chatUntil = now + CONVERSATION_IDLE_MS
        } else {
          rt.message = e.message
          rt.messageChat = false
          rt.messageUntil = now + 11000
        }
      }
    })

    const onMove = (e: MouseEvent): void => {
      rt.mouse = { x: e.clientX, y: e.clientY }
      if (!rt.drag) syncHover()
    }

    const onOut = (e: MouseEvent): void => {
      if (e.relatedTarget) return
      if (rt.drag) return
      rt.mouse = null
      syncHover()
    }

    const offCursor = window.api.onPetCursor((point) => {
      if (rt.drag) return
      rt.mouse = { x: point.x, y: point.y }
      syncHover()
    })

    const onContext = (e: MouseEvent): void => {
      e.preventDefault()
      if (rt.drag) return
      if ((e.target as HTMLElement | null)?.closest?.('#bubble')) return
      const hit = hitAt(e.clientX, e.clientY)
      if (hit === 'none') return
      rt.mouse = { x: e.clientX, y: e.clientY }
      window.api.petAction('context-menu')
    }

    const onPointerDown = (e: PointerEvent): void => {
      if (e.button !== 0) return
      if ((e.target as HTMLElement | null)?.closest?.('#bubble')) return
      const hit = hitAt(e.clientX, e.clientY)
      if (hit === 'none') return
      if (hit !== 'legs') resetLegClicks()
      else if (!rt.messageChat) {
        rt.targetX = null
        rt.targetY = null
        if (rt.state === 'walk') rt.state = 'idle'
        rt.stateUntil = Math.max(rt.stateUntil, performance.now() + LEG_MULTI_CLICK_MS + 400)
      }
      e.preventDefault()
      rt.mouse = { x: e.clientX, y: e.clientY }
      rt.hoverHit = hit
      rt.overPet = true
      setInteractive(true)
      rt.drag = {
        pointerId: e.pointerId,
        startMouseX: e.clientX,
        startMouseY: e.clientY,
        offsetX: e.clientX - rt.x,
        offsetY: e.clientY - rt.baselineY,
        moved: false,
        hit
      }
      try {
        canvas.setPointerCapture(e.pointerId)
      } catch {
        void 0
      }
      updateCursor()
    }

    const onPointerMove = (e: PointerEvent): void => {
      rt.mouse = { x: e.clientX, y: e.clientY }
      const drag = rt.drag
      if (!drag || drag.pointerId !== e.pointerId) return
      if (!drag.moved) {
        const dist = Math.hypot(e.clientX - drag.startMouseX, e.clientY - drag.startMouseY)
        if (dist < 5) return
        drag.moved = true
        resetLegClicks()
        const now = performance.now()
        rt.reaction = 'pickup'
        rt.reactionStart = now
        rt.reactionUntil = Number.POSITIVE_INFINITY
        rt.targetX = null
        rt.targetY = null
        if (rt.state === 'walk') rt.state = 'idle'
        rt.stateUntil = Math.max(rt.stateUntil, now + 2600 + Math.random() * 1200)
      }
      e.preventDefault()
      rt.x = clampX(e.clientX - drag.offsetX)
      rt.baselineY = clampY(e.clientY - drag.offsetY)
      updateCursor()
    }

    const finishPointer = (e: PointerEvent, allowClick: boolean): void => {
      const drag = rt.drag
      if (!drag || drag.pointerId !== e.pointerId) return
      rt.drag = null
      try {
        if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
      } catch {
        void 0
      }
      const now = performance.now()
      if (drag.moved) {
        rt.reaction = 'drop'
        rt.reactionStart = now
        rt.reactionUntil = now + REACTION_DROP_MS
        rt.stateUntil = Math.max(rt.stateUntil, rt.reactionUntil + 1000 + Math.random() * 1400)
        savePosition()
        rt.mouse = { x: e.clientX, y: e.clientY }
        syncHover()
        return
      }
      rt.reaction = 'none'
      rt.reactionUntil = 0
      if (allowClick) {
        const wasSleeping = rt.state === 'sleep'
        if (drag.hit === 'ear') {
          rt.sleepPinned = true
          rt.state = 'sleep'
          rt.targetX = null
          rt.targetY = null
          rt.stateUntil = now + 60000
        } else if (drag.hit === 'tail') {
          if (wasSleeping) {
            rt.state = 'idle'
            rt.targetX = null
            rt.targetY = null
            rt.stateUntil = now + 1200 + Math.random() * 1200
          }
          rt.sleepPinned = false
          rt.wakeUntil = rt.userActive ? 0 : now + WAKE_MS
          triggerReaction('tail')
          rt.message = TAIL_CRY[rt.species]
          rt.messageUntil = now + CRY_MS
          playTailCry(rt.species)
        } else if (drag.hit === 'head') {
          if (!wasSleeping) triggerReaction('pet')
        } else if (drag.hit === 'legs') {
          if (rt.messageChat) {
            resetLegClicks()
            ensureInputMode(true)
          } else if (now - legChatRequestedAt >= 1500) {
            if (now - lastLegClickAt > LEG_MULTI_CLICK_MS) legClickCount = 0
            lastLegClickAt = now
            legClickCount += 1
            if (legClickCount >= 2) {
              resetLegClicks()
              legChatRequestedAt = now
              window.api.petAction('start-chat')
            } else {
              if (legClickTimer !== null) window.clearTimeout(legClickTimer)
              legClickTimer = window.setTimeout(() => {
                legClickTimer = null
                legClickCount = 0
                lastLegClickAt = 0
                if (!rt.messageChat) window.api.petAction('open-dashboard')
              }, LEG_MULTI_CLICK_MS)
            }
          }
        } else if (drag.hit === 'body') {
          window.api.petAction('open-dashboard')
        }
      }
      rt.mouse = { x: e.clientX, y: e.clientY }
      syncHover()
    }

    const onPointerUp = (e: PointerEvent): void => finishPointer(e, true)
    const onPointerCancel = (e: PointerEvent): void => finishPointer(e, false)

    const onChatSubmit = (e: Event): void => {
      e.preventDefault()
      if (!rt.messageChat || chatBusy) return
      const text = chatInput.value.trim()
      if (!text) return
      chatBusy = true
      const seq = chatSeq
      chatInput.value = ''
      chatSend.disabled = true
      setChatStatus('Thinking...')
      appendChatMessage('user', text)
      chatUntil = performance.now() + CONVERSATION_IDLE_MS
      chatInput.focus()
      void window.api
        .sendChat(text)
        .then((res) => {
          if (!rt.messageChat || seq !== chatSeq) return
          chatBusy = false
          chatSend.disabled = false
          if (res.ok && res.reply) {
            appendChatMessage('assistant', res.reply)
            setChatStatus('')
          } else {
            setChatStatus(res.error || "I couldn't reply. Please try again.", true)
          }
          chatUntil = performance.now() + CONVERSATION_IDLE_MS
        })
        .catch((err: unknown) => {
          if (!rt.messageChat || seq !== chatSeq) return
          chatBusy = false
          chatSend.disabled = false
          setChatStatus(
            `Couldn't send: ${err instanceof Error ? err.message : String(err)}`,
            true
          )
          chatUntil = performance.now() + CONVERSATION_IDLE_MS
        })
    }

    const onChatInputActivity = (): void => {
      if (rt.messageChat) chatUntil = performance.now() + CONVERSATION_IDLE_MS
    }

    const onChatInputPointerDown = (): void => {
      if (rt.messageChat) ensureInputMode(true)
    }

    const onChatKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && rt.messageChat) {
        e.preventDefault()
        closeConversation()
      }
    }

    const onChatCloseClick = (e: MouseEvent): void => {
      e.preventDefault()
      e.stopPropagation()
      closeConversation()
    }

    chatForm.addEventListener('submit', onChatSubmit)
    chatInput.addEventListener('input', onChatInputActivity)
    chatInput.addEventListener('focus', onChatInputActivity)
    chatInput.addEventListener('pointerdown', onChatInputPointerDown)
    chatForm.addEventListener('keydown', onChatKeyDown)
    chatClose.addEventListener('click', onChatCloseClick)
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseout', onOut)
    window.addEventListener('contextmenu', onContext)
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)

    const resize = (): void => {
      const oldW = Math.max(1, rt.viewW)
      const oldH = Math.max(1, rt.viewH)
      const newW = W()
      const newH = H()
      rt.viewW = newW
      rt.viewH = newH
      rt.x = clampX((rt.x / oldW) * newW)
      rt.baselineY = clampY((rt.baselineY / oldH) * newH)
      if (rt.targetX !== null) rt.targetX = clampX(rt.targetX)
      if (rt.targetY !== null) rt.targetY = clampY(rt.targetY)
      const dpr = window.devicePixelRatio || 1
      canvas.width = Math.round(newW * dpr)
      canvas.height = Math.round(newH * dpr)
      canvas.style.width = `${newW}px`
      canvas.style.height = `${newH}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)

    savePosition()

    let raf = 0
    let lastT = performance.now()
    let saveTimer = 0

    const frame = (now: number): void => {
      const dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000))
      lastT = now

      const awaitingReply = rt.messageChat
      if (rt.messageChat && !chatBusy && now >= chatUntil) closeConversation()
      if (awaitingReply) {
        rt.targetX = null
        rt.targetY = null
        if (rt.state === 'walk') rt.state = 'idle'
      }

      if (rt.reaction !== 'none') {
        if (rt.reaction === 'pickup') {
          if (!rt.drag) rt.reaction = 'none'
        } else if (now >= rt.reactionUntil) {
          rt.reaction = 'none'
        }
      }

      if (rt.reaction === 'none') {
        if (rt.sleepPinned || (!rt.userActive && now >= rt.wakeUntil)) {
          rt.state = 'sleep'
          rt.targetX = null
          rt.targetY = null
        } else if (rt.aiBusy) {
          rt.state = 'think'
          rt.targetX = null
          rt.targetY = null
        } else if (now < rt.celebrateUntil) {
          rt.state = 'celebrate'
          rt.targetX = null
          rt.targetY = null
        } else if (rt.state === 'sleep' || rt.state === 'think' || rt.state === 'celebrate') {
          rt.state = 'idle'
          rt.targetX = null
          rt.targetY = null
          rt.stateUntil = now + 800 + Math.random() * 1400
        } else if (rt.state === 'walk') {
          if (rt.targetX === null || rt.targetY === null) {
            rt.state = 'idle'
            rt.stateUntil = now + 1200 + Math.random() * 2200
          } else {
            const dx = rt.targetX - rt.x
            const dy = rt.targetY - rt.baselineY
            const dist = Math.hypot(dx, dy)
            if (dist < 7) {
              rt.x = rt.targetX
              rt.baselineY = rt.targetY
              rt.targetX = null
              rt.targetY = null
              rt.state = 'idle'
              rt.stateUntil = now + 1600 + Math.random() * 3600
            } else {
              if (Math.abs(dx) > 2) rt.dir = dx > 0 ? 1 : -1
              const step = Math.min(dist, 78 * dt)
              rt.x = clampX(rt.x + (dx / dist) * step)
              rt.baselineY = clampY(rt.baselineY + (dy / dist) * step)
            }
          }
        } else if (now >= rt.stateUntil) {
          if (!awaitingReply && Math.random() < 0.68) {
            const target = pickTarget()
            rt.targetX = target.x
            rt.targetY = target.y
            rt.state = 'walk'
          } else {
            rt.state = 'idle'
            rt.stateUntil = now + 1800 + Math.random() * 4200
          }
        }
      }

      syncHover()

      saveTimer += dt
      if (saveTimer >= 2) {
        saveTimer = 0
        savePosition()
      }

      if (now >= rt.nextBlinkAt) {
        rt.blinkUntil = now + 130
        rt.nextBlinkAt = now + 2400 + Math.random() * 3200
      }
      const blink = now < rt.blinkUntil

      let lookX = 0
      let lookY = 0
      if (rt.mouse && rt.reaction !== 'tail' && rt.reaction !== 'pickup' && rt.state !== 'sleep') {
        const faceX = rt.x + rt.dir * 12 * PET_SCALE
        const faceY = rt.baselineY - 124 * PET_SCALE
        lookX = clampNumber(((rt.mouse.x - faceX) * rt.dir) / 150, -1, 1)
        lookY = clampNumber((rt.mouse.y - faceY) / 120, -1, 1)
      }

      const tailTwitch = rt.reaction === 'none' && !rt.drag && rt.hoverHit === 'tail' ? 1 : 0
      const reactionElapsed =
        rt.reaction === 'none' ? 0 : Math.max(0, (now - rt.reactionStart) / 1000)

      ctx.clearRect(0, 0, rt.viewW, rt.viewH)
      drawPet(ctx, {
        x: rt.x,
        baselineY: rt.baselineY,
        dir: rt.dir,
        state: rt.state,
        t: now / 1000,
        blink,
        species: rt.species,
        lookX,
        lookY,
        reaction: rt.reaction,
        reactionElapsed,
        tailTwitch
      })

      const showBubble = rt.messageChat || (rt.message.length > 0 && now < rt.messageUntil)
      if (showBubble) {
        if (!rt.messageChat && rt.bubbleText !== rt.message) {
          rt.bubbleText = rt.message
          bubbleText.textContent = rt.message
        }
        const bw = bubble.offsetWidth
        const bh = bubble.offsetHeight
        const margin = 8
        const gap = 12
        const sleepingNow = rt.state === 'sleep' && rt.reaction === 'none'
        const petTop = rt.baselineY - petTopOffset(rt.species, sleepingNow)
        const petBottom = rt.baselineY + 8
        const below = petTop - gap - bh < margin
        const top = below
          ? clampNumber(petBottom, margin, Math.max(margin, rt.viewH - bh - margin))
          : petTop - gap - bh
        const half = Math.min(bw / 2, Math.max(0, rt.viewW / 2 - margin))
        const center = clampNumber(rt.x, half + margin, Math.max(half + margin, rt.viewW - half - margin))
        const left = center - bw / 2
        const arrowX = clampNumber(rt.x - left, 18, Math.max(18, bw - 18))
        bubble.style.left = `${Math.round(left)}px`
        bubble.style.top = `${Math.round(top)}px`
        bubble.style.setProperty('--arrow-x', `${Math.round(arrowX)}px`)
        if (rt.bubbleBelow !== below) {
          rt.bubbleBelow = below
          bubble.classList.toggle('below', below)
        }
        bubble.classList.toggle('chat', rt.messageChat)
      }
      if (showBubble !== rt.bubbleShown) {
        rt.bubbleShown = showBubble
        bubble.classList.toggle('hidden', !showBubble)
        if (!showBubble) {
          bubble.classList.remove('chat')
        }
      }

      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      settingsAlive = false
      resetLegClicks()
      inputModeOn = false
      void window.api.petSetInputMode(false).catch(() => void 0)
      savePosition()
      if (audioCtx && audioCtx.state !== 'closed') void audioCtx.close().catch(() => void 0)
      offPet()
      offCursor()
      chatForm.removeEventListener('submit', onChatSubmit)
      chatInput.removeEventListener('input', onChatInputActivity)
      chatInput.removeEventListener('focus', onChatInputActivity)
      chatInput.removeEventListener('pointerdown', onChatInputPointerDown)
      chatForm.removeEventListener('keydown', onChatKeyDown)
      chatClose.removeEventListener('click', onChatCloseClick)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseout', onOut)
      window.removeEventListener('contextmenu', onContext)
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return (
    <div className="pet-root">
      <canvas ref={canvasRef} id="stage" />
      <div ref={bubbleRef} id="bubble" className="bubble hidden">
        <span ref={bubbleTextRef} id="bubble-text" />
        <div id="bubble-chat" className="bubble-chat">
          <div
            ref={chatListRef}
            id="bubble-messages"
            className="bubble-messages"
            role="log"
            aria-live="polite"
          />
          <div ref={chatStatusRef} id="bubble-status" className="bubble-status" role="status" />
          <form ref={chatFormRef} id="bubble-form" className="bubble-form" autoComplete="off">
            <input
              ref={chatInputRef}
              id="bubble-input"
              type="text"
              maxLength={4000}
              placeholder="Type a message..."
              aria-label="Message"
            />
            <button ref={chatSendRef} id="bubble-send" className="bubble-send" type="submit">
              Send
            </button>
            <button
              ref={chatCloseRef}
              id="bubble-close"
              className="bubble-close"
              type="button"
              aria-label="Close conversation"
            >
              ×
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
