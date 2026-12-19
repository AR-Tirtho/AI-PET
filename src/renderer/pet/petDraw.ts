import type { PetSpecies } from '../../shared/types'

export type PetState = 'walk' | 'idle' | 'sleep' | 'think' | 'celebrate'
export type PetReaction = 'none' | 'tail' | 'pet' | 'pickup' | 'drop'
export type PetHit = 'ear' | 'tail' | 'head' | 'body' | 'legs' | 'none'

export const PET_SCALE = 0.62

const RAW_TOP: Record<PetSpecies, number> = { cat: 196, dog: 188, bird: 204, bunny: 228 }
const RAW_SLEEP_TOP: Record<PetSpecies, number> = { cat: 112, dog: 112, bird: 118, bunny: 124 }

export function petTopOffset(species: PetSpecies = 'cat', sleeping = false): number {
  const raw = sleeping ? RAW_SLEEP_TOP[species] : RAW_TOP[species]
  return Math.round(raw * PET_SCALE)
}

export const PET_TOP = petTopOffset('bunny')
export const PET_HALF_WIDTH = Math.round(112 * PET_SCALE)

interface PetPalette {
  outline: string
  furLight: string
  fur: string
  furHi: string
  furMid: string
  furDeep: string
  stripe: string
  cream: string
  creamLight: string
  creamDeep: string
  pink: string
  pinkDeep: string
  earDark: string
}

const CAT_PALETTE: PetPalette = {
  outline: '#3a2416',
  furLight: '#f9ba63',
  fur: '#ed8e35',
  furHi: '#fbc372',
  furMid: '#d97624',
  furDeep: '#ac5616',
  stripe: 'rgba(134, 61, 16, 0.58)',
  cream: '#fff3e1',
  creamLight: '#fffaf3',
  creamDeep: '#f0d2b2',
  pink: '#ee979b',
  pinkDeep: '#d97b84',
  earDark: '#dc7b29'
}

const DOG_PALETTE: PetPalette = {
  outline: '#352519',
  furLight: '#e8bc85',
  fur: '#c9915a',
  furHi: '#edc793',
  furMid: '#ae7947',
  furDeep: '#85552d',
  stripe: 'rgba(94, 59, 29, 0.3)',
  cream: '#f8ead6',
  creamLight: '#fff7ea',
  creamDeep: '#e7cfb0',
  pink: '#df9a91',
  pinkDeep: '#bf766d',
  earDark: '#a87242'
}

const BUNNY_PALETTE: PetPalette = {
  outline: '#3d3633',
  furLight: '#f4f0ea',
  fur: '#e3dcd3',
  furHi: '#faf7f2',
  furMid: '#cfc6ba',
  furDeep: '#a99e90',
  stripe: 'rgba(120, 108, 97, 0.18)',
  cream: '#fffdfb',
  creamLight: '#ffffff',
  creamDeep: '#e9e0d5',
  pink: '#f2a3ae',
  pinkDeep: '#d98192',
  earDark: '#d8cec2'
}

function paletteFor(species: PetSpecies): PetPalette {
  if (species === 'dog') return DOG_PALETTE
  if (species === 'bunny') return BUNNY_PALETTE
  return CAT_PALETTE
}

const OUTLINE = '#3a2416'

const BIRD = {
  outline: '#2f2a33',
  bodyLight: '#a9e7f8',
  body: '#66c6e8',
  bodyDeep: '#3c9cc2',
  wing: '#4baed2',
  wingDeep: '#2e87ab',
  belly: '#fff3d6',
  bellyDeep: '#efd6a9',
  beak: '#f6ad32',
  beakDeep: '#dd821d',
  feet: '#e58a2f',
  crest: '#79d3ee'
}

export interface DrawPetOpts {
  x: number
  baselineY: number
  dir: number
  state: PetState
  t: number
  blink: boolean
  species?: PetSpecies
  lookX?: number
  lookY?: number
  reaction?: PetReaction
  reactionElapsed?: number
  tailTwitch?: number
}

interface Point {
  x: number
  y: number
}

type FaceExpr = 'normal' | 'happy' | 'closed' | 'surprised' | 'annoyed'
type MouthMode = 'normal' | 'open' | 'happy' | 'annoyed'

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v))
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function cubicPoint(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const mt = 1 - t
  const a = mt * mt * mt
  const b = 3 * mt * mt * t
  const c = 3 * mt * t * t
  const d = t * t * t
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y
  }
}

function tailCenterline(sway: number, flick: number, hang: number): Point[] {
  const p0: Point = { x: -28, y: -37 }
  const p1: Point = { x: -58, y: -24 + sway * 5 + hang * 18 }
  const p2: Point = { x: -98 - flick * 14, y: -38 - sway * 9 + flick * 8 + hang * 50 }
  const p3: Point = { x: -88 - flick * 16, y: -88 - sway * 10 + flick * 2 + hang * 80 }
  const pts: Point[] = []
  for (let i = 0; i <= 28; i++) {
    pts.push(cubicPoint(p0, p1, p2, p3, i / 28))
  }
  return pts
}

function tailHalfWidth(t: number): number {
  if (t < 0.78) return lerp(10.5, 12.8, t / 0.78)
  return lerp(12.8, 8.6, (t - 0.78) / 0.22)
}

function tailOutline(pts: Point[]): { left: Point[]; right: Point[] } {
  const left: Point[] = []
  const right: Point[] = []
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)]
    const next = pts[Math.min(pts.length - 1, i + 1)]
    const tx = next.x - prev.x
    const ty = next.y - prev.y
    const len = Math.hypot(tx, ty) || 1
    const nx = -ty / len
    const ny = tx / len
    const w = tailHalfWidth(i / (pts.length - 1))
    left.push({ x: pts[i].x + nx * w, y: pts[i].y + ny * w })
    right.push({ x: pts[i].x - nx * w, y: pts[i].y - ny * w })
  }
  return { left, right }
}

function tracePolygon(ctx: CanvasRenderingContext2D, left: Point[], right: Point[]): void {
  ctx.beginPath()
  ctx.moveTo(left[0].x, left[0].y)
  for (let i = 1; i < left.length; i++) ctx.lineTo(left[i].x, left[i].y)
  for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y)
  ctx.closePath()
}

function tracePolyline(ctx: CanvasRenderingContext2D, pts: Point[]): void {
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
}

function drawShadedTail(
  ctx: CanvasRenderingContext2D,
  pts: Point[],
  gradFrom: Point,
  gradTo: Point,
  pal: PetPalette,
  striped = true
): void {
  const { left, right } = tailOutline(pts)
  tracePolygon(ctx, left, right)
  const g = ctx.createLinearGradient(gradFrom.x, gradFrom.y, gradTo.x, gradTo.y)
  g.addColorStop(0, pal.furDeep)
  g.addColorStop(0.42, pal.fur)
  g.addColorStop(0.75, pal.furLight)
  g.addColorStop(1, pal.cream)
  ctx.fillStyle = g
  ctx.fill()
  ctx.strokeStyle = pal.outline
  ctx.lineWidth = 2.4
  ctx.lineJoin = 'round'
  ctx.stroke()

  ctx.save()
  tracePolygon(ctx, left, right)
  ctx.clip()

  if (striped) {
    for (const t of [0.24, 0.42, 0.6, 0.76]) {
      const idx = Math.round(t * (pts.length - 1))
      const p = pts[idx]
      const prev = pts[Math.max(0, idx - 1)]
      const next = pts[Math.min(pts.length - 1, idx + 1)]
      const tx = next.x - prev.x
      const ty = next.y - prev.y
      const len = Math.hypot(tx, ty) || 1
      const nx = -ty / len
      const ny = tx / len
      const w = tailHalfWidth(t) * 0.84
      ctx.beginPath()
      ctx.moveTo(p.x + nx * w, p.y + ny * w)
      ctx.quadraticCurveTo(
        p.x + (tx / len) * 7,
        p.y + (ty / len) * 7,
        p.x - nx * w,
        p.y - ny * w
      )
      ctx.strokeStyle = pal.stripe
      ctx.lineWidth = 4.2
      ctx.lineCap = 'round'
      ctx.stroke()
    }
  }

  const hi: Point[] = pts.map((p, i) => {
    const prev = pts[Math.max(0, i - 1)]
    const next = pts[Math.min(pts.length - 1, i + 1)]
    const tx = next.x - prev.x
    const ty = next.y - prev.y
    const len = Math.hypot(tx, ty) || 1
    return {
      x: p.x + (-ty / len) * -3.4,
      y: p.y + (tx / len) * -3.4
    }
  })
  tracePolyline(ctx, hi)
  ctx.strokeStyle = 'rgba(255, 236, 204, 0.28)'
  ctx.lineWidth = 3
  ctx.lineCap = 'round'
  ctx.stroke()

  ctx.restore()

  const tip = pts[pts.length - 1]
  const preTip = pts[pts.length - 4]
  const ang = Math.atan2(tip.y - preTip.y, tip.x - preTip.x)
  for (const off of [-0.55, 0, 0.55]) {
    const a = ang + off
    ctx.beginPath()
    ctx.moveTo(tip.x + Math.cos(a - 0.28) * 7, tip.y + Math.sin(a - 0.28) * 7)
    ctx.lineTo(tip.x + Math.cos(a) * 17, tip.y + Math.sin(a) * 17)
    ctx.lineTo(tip.x + Math.cos(a + 0.28) * 7, tip.y + Math.sin(a + 0.28) * 7)
    ctx.closePath()
    ctx.fillStyle = pal.creamLight
    ctx.fill()
    ctx.strokeStyle = pal.outline
    ctx.lineWidth = 1.8
    ctx.lineJoin = 'round'
    ctx.stroke()
  }
}

function drawPuffTail(
  ctx: CanvasRenderingContext2D,
  sway: number,
  flick: number,
  pal: PetPalette
): void {
  ctx.save()
  ctx.translate(-48 + sway * 3.5, -43 - Math.abs(flick) * 2)
  ctx.rotate(sway * 0.08)
  ctx.beginPath()
  ctx.ellipse(0, 0, 16, 15, 0, 0, Math.PI * 2)
  const g = ctx.createRadialGradient(-5, -6, 2, 0, 0, 18)
  g.addColorStop(0, pal.creamLight)
  g.addColorStop(0.7, pal.cream)
  g.addColorStop(1, pal.creamDeep)
  ctx.fillStyle = g
  ctx.fill()
  ctx.strokeStyle = pal.outline
  ctx.lineWidth = 2.2
  ctx.stroke()

  ctx.strokeStyle = 'rgba(120, 108, 97, 0.34)'
  ctx.lineWidth = 1.3
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(-2, 1, 9, -1.2, 0.7)
  ctx.moveTo(9, -3)
  ctx.quadraticCurveTo(13, 1, 10, 6)
  ctx.stroke()
  ctx.restore()
}

function drawShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  alpha: number
): void {
  ctx.save()
  ctx.translate(x, y + 2)
  ctx.scale(scale, 1)
  const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 64)
  g.addColorStop(0, `rgba(12, 14, 24, ${alpha})`)
  g.addColorStop(0.52, `rgba(12, 14, 24, ${alpha * 0.55})`)
  g.addColorStop(1, 'rgba(12, 14, 24, 0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.ellipse(0, 0, 64, 14, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function bodyPath(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.moveTo(-2, -104)
  ctx.bezierCurveTo(-34, -99, -52, -73, -50, -43)
  ctx.bezierCurveTo(-48, -20, -36, -5, -18, -2)
  ctx.lineTo(22, -2)
  ctx.bezierCurveTo(42, -2, 50, -16, 44, -38)
  ctx.bezierCurveTo(40, -60, 32, -83, 16, -101)
  ctx.closePath()
}

function chestPath(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.moveTo(-5, -103)
  ctx.bezierCurveTo(-18, -83, -18, -55, -8, -31)
  ctx.bezierCurveTo(0, -12, 18, -4, 34, -12)
  ctx.bezierCurveTo(40, -29, 30, -53, 22, -77)
  ctx.bezierCurveTo(16, -93, 8, -101, -5, -103)
  ctx.closePath()
}

function drawStripe(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  length: number,
  width: number,
  angle: number,
  color: string
): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.quadraticCurveTo(length * 0.5, -width, length, 0)
  ctx.quadraticCurveTo(length * 0.5, width, 0, 0)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  ctx.restore()
}

function drawBody(ctx: CanvasRenderingContext2D, o: DrawPetOpts, pal: PetPalette, species: PetSpecies): void {
  ctx.save()
  bodyPath(ctx)
  const g = ctx.createLinearGradient(-46, -102, 38, 2)
  g.addColorStop(0, pal.furLight)
  g.addColorStop(0.42, pal.fur)
  g.addColorStop(0.8, pal.furMid)
  g.addColorStop(1, pal.furDeep)
  ctx.fillStyle = g
  ctx.fill()

  ctx.save()
  ctx.clip()

  const bottomShade = ctx.createLinearGradient(0, -38, 0, 4)
  bottomShade.addColorStop(0, 'rgba(92, 40, 8, 0)')
  bottomShade.addColorStop(1, 'rgba(78, 32, 6, 0.34)')
  ctx.fillStyle = bottomShade
  ctx.fillRect(-72, -45, 130, 55)

  const rim = ctx.createLinearGradient(-52, -102, -18, -42)
  rim.addColorStop(0, 'rgba(255, 228, 180, 0.55)')
  rim.addColorStop(1, 'rgba(255, 228, 180, 0)')
  ctx.fillStyle = rim
  ctx.fillRect(-56, -108, 52, 72)

  if (species === 'cat') {
    drawStripe(ctx, -48, -84, 25, 5.5, -0.24, pal.stripe)
    drawStripe(ctx, -49, -65, 27, 5.8, -0.08, pal.stripe)
    drawStripe(ctx, -46, -46, 24, 5.2, 0.1, pal.stripe)
    drawStripe(ctx, -40, -28, 19, 4.2, 0.22, pal.stripe)
  }

  for (let i = 0; i < 12; i++) {
    const fx = -44 + i * 5.2
    const fy = -36 - (i % 3) * 9
    ctx.beginPath()
    ctx.moveTo(fx, fy)
    ctx.quadraticCurveTo(fx + 2.5, fy + 6, fx + 1.5, fy + 11)
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 226, 178, 0.22)' : 'rgba(118, 54, 12, 0.16)'
    ctx.lineWidth = 1.1
    ctx.lineCap = 'round'
    ctx.stroke()
  }

  chestPath(ctx)
  const cg = ctx.createLinearGradient(-12, -100, 34, -8)
  cg.addColorStop(0, pal.creamLight)
  cg.addColorStop(0.55, pal.cream)
  cg.addColorStop(1, pal.creamDeep)
  ctx.fillStyle = cg
  ctx.fill()

  ctx.save()
  chestPath(ctx)
  ctx.clip()
  const chinShade = ctx.createRadialGradient(8, -94, 4, 8, -94, 38)
  chinShade.addColorStop(0, 'rgba(124, 62, 20, 0.28)')
  chinShade.addColorStop(1, 'rgba(124, 62, 20, 0)')
  ctx.fillStyle = chinShade
  ctx.fillRect(-20, -108, 64, 42)
  ctx.restore()

  ctx.restore()

  bodyPath(ctx)
  ctx.strokeStyle = pal.outline
  ctx.lineWidth = 2.4
  ctx.lineJoin = 'round'
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(-40, -53)
  ctx.bezierCurveTo(-27, -48, -18, -37, -15, -23)
  ctx.strokeStyle = 'rgba(102, 45, 12, 0.34)'
  ctx.lineWidth = 2
  ctx.lineCap = 'round'
  ctx.stroke()
  ctx.restore()
}

function drawLeg(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  footX: number,
  pawY: number,
  width: number,
  dark: boolean,
  hind: boolean,
  pal: PetPalette
): void {
  ctx.save()

  const bendX = hipX + (footX - hipX) * 0.35 + (hind ? -2.5 : 1.5)
  const legEnd = pawY - 3
  const traceLeg = (): void => {
    ctx.beginPath()
    ctx.moveTo(hipX, hipY)
    ctx.bezierCurveTo(
      hipX + (footX - hipX) * 0.06,
      hipY + (legEnd - hipY) * 0.34,
      bendX,
      hipY + (legEnd - hipY) * 0.74,
      footX,
      legEnd
    )
  }

  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  const outline = ctx.createLinearGradient(0, hipY, 0, pawY)
  outline.addColorStop(0, 'rgba(0, 0, 0, 0)')
  outline.addColorStop(0.24, pal.outline)
  outline.addColorStop(1, pal.outline)
  traceLeg()
  ctx.strokeStyle = outline
  ctx.lineWidth = width + 4
  ctx.stroke()

  const fur = ctx.createLinearGradient(0, hipY, 0, pawY)
  fur.addColorStop(0, 'rgba(0, 0, 0, 0)')
  fur.addColorStop(0.24, dark ? pal.furDeep : pal.furMid)
  fur.addColorStop(0.72, dark ? pal.furDeep : pal.fur)
  fur.addColorStop(1, dark ? pal.furDeep : pal.furMid)
  traceLeg()
  ctx.strokeStyle = fur
  ctx.lineWidth = width
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(footX, pawY - width * 0.72)
  ctx.lineTo(footX, pawY - 2.5)
  ctx.strokeStyle = dark ? pal.creamDeep : pal.cream
  ctx.lineWidth = width * 0.78
  ctx.lineCap = 'round'
  ctx.stroke()

  ctx.beginPath()
  ctx.ellipse(footX, pawY, width * 0.6, 5.1, 0, 0, Math.PI * 2)
  const paw = ctx.createLinearGradient(footX, pawY - 5, footX, pawY + 5)
  paw.addColorStop(0, dark ? pal.creamDeep : pal.creamLight)
  paw.addColorStop(1, pal.creamDeep)
  ctx.fillStyle = paw
  ctx.fill()
  ctx.strokeStyle = pal.outline
  ctx.lineWidth = 2.1
  ctx.stroke()

  ctx.strokeStyle = 'rgba(74, 42, 23, 0.55)'
  ctx.lineWidth = 1.25
  for (const off of [-0.22, 0, 0.22]) {
    ctx.beginPath()
    ctx.moveTo(footX + width * off, pawY - 1.4)
    ctx.quadraticCurveTo(footX + width * off * 1.12, pawY + 1.5, footX + width * off * 0.92, pawY + 3)
    ctx.stroke()
  }

  ctx.restore()
}

function drawLegs(
  ctx: CanvasRenderingContext2D,
  o: DrawPetOpts,
  reaction: PetReaction,
  elapsed: number,
  bodyBob: number,
  pal: PetPalette
): void {
  const walking = o.state === 'walk' && reaction === 'none'
  const phase = o.t * 8.8
  const stride = walking ? Math.sin(phase) : 0
  let farFrontX = 3
  let nearFrontX = 25
  let farHindX = -38
  let nearHindX = -24
  let farFrontLift = 0
  let nearFrontLift = 0
  let farHindLift = 0
  let nearHindLift = 0

  if (walking) {
    farFrontX = 3 + stride * 4.5
    nearFrontX = 25 - stride * 4.5
    farHindX = -38 - stride * 3
    nearHindX = -24 + stride * 3
    farFrontLift = Math.max(0, stride) * 5.4
    nearFrontLift = Math.max(0, -stride) * 5.4
    farHindLift = Math.max(0, -stride) * 4.2
    nearHindLift = Math.max(0, stride) * 4.2
  } else if (reaction === 'pickup') {
    const sway = Math.sin(o.t * 5.2)
    farFrontX = 3 + sway * 2.2
    nearFrontX = 25 - sway * 2.2
    farHindX = -38 + sway * 1.3
    nearHindX = -24 - sway * 1.6
    farFrontLift = 3.2 + sway * 1.1
    nearFrontLift = 3.2 - sway * 1.1
    farHindLift = 2.4 + sway * 0.7
    nearHindLift = 2.8 - sway * 0.7
  } else if (reaction === 'tail' && elapsed < 0.6) {
    const brace = Math.max(0, Math.sin((elapsed / 0.3) * Math.PI)) * 2.4
    farFrontLift = brace
    nearFrontLift = brace
    farHindLift = brace * 0.55
    nearHindLift = brace * 0.55
  }

  const pawY = (lift: number): number => bodyBob - 4.8 - lift
  drawLeg(ctx, -36, -31, farHindX, pawY(farHindLift), 14, true, true, pal)
  drawLeg(ctx, -24, -30, nearHindX, pawY(nearHindLift), 16, false, true, pal)
  drawLeg(ctx, 4, -33, farFrontX, pawY(farFrontLift), 14, true, false, pal)
  drawLeg(ctx, 23, -34, nearFrontX, pawY(nearFrontLift), 15, false, false, pal)
}

function headPath(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.moveTo(7, -156)
  ctx.bezierCurveTo(28, -157, 43, -144, 48, -127)
  ctx.bezierCurveTo(51, -115, 45, -102, 32, -96)
  ctx.bezierCurveTo(25, -90, 13, -86, 6, -88)
  ctx.bezierCurveTo(-7, -84, -23, -87, -34, -97)
  ctx.bezierCurveTo(-47, -105, -52, -119, -47, -133)
  ctx.bezierCurveTo(-41, -148, -21, -159, 7, -156)
  ctx.closePath()
}

function drawEar(
  ctx: CanvasRenderingContext2D,
  side: 'left' | 'right',
  flatten: number,
  twitch: number,
  pal: PetPalette,
  species: PetSpecies
): void {
  ctx.save()
  if (species === 'dog') {
    const left = side === 'left'
    const dir = left ? -1 : 1
    ctx.translate(left ? -34 : 43, -144)
    ctx.rotate((left ? -0.2 : 0.2) + twitch * 0.05 * dir + flatten * 0.24 * dir)
    ctx.beginPath()
    ctx.moveTo(-9, -5)
    ctx.bezierCurveTo(-19, 8, -20, 34, -8, 44)
    ctx.bezierCurveTo(3, 51, 14, 39, 15, 17)
    ctx.bezierCurveTo(16, 4, 10, -8, 2, -11)
    ctx.closePath()
    const g = ctx.createLinearGradient(0, -8, 4, 46)
    g.addColorStop(0, pal.fur)
    g.addColorStop(0.55, pal.furMid)
    g.addColorStop(1, pal.furDeep)
    ctx.fillStyle = g
    ctx.fill()
    ctx.strokeStyle = pal.outline
    ctx.lineWidth = 2.3
    ctx.lineJoin = 'round'
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(-2, 3)
    ctx.bezierCurveTo(-8, 14, -8, 29, -2, 36)
    ctx.bezierCurveTo(4, 31, 7, 16, 5, 5)
    ctx.closePath()
    ctx.fillStyle = 'rgba(255, 238, 218, 0.24)'
    ctx.fill()
    ctx.restore()
    return
  }

  if (species === 'bunny') {
    const left = side === 'left'
    const dir = left ? -1 : 1
    ctx.translate(left ? -8 : 26, -152)
    ctx.rotate((left ? -0.12 : 0.13) + twitch * 0.06 * dir + flatten * 0.36 * dir)
    ctx.beginPath()
    ctx.ellipse(0, -25, 15, 37, 0, 0, Math.PI * 2)
    const g = ctx.createLinearGradient(-10, 8, 10, -62)
    g.addColorStop(0, pal.fur)
    g.addColorStop(0.55, pal.furLight)
    g.addColorStop(1, pal.furHi)
    ctx.fillStyle = g
    ctx.fill()
    ctx.strokeStyle = pal.outline
    ctx.lineWidth = 2.3
    ctx.lineJoin = 'round'
    ctx.stroke()

    ctx.beginPath()
    ctx.ellipse(1, -25, 7.2, 25, 0, 0, Math.PI * 2)
    const ig = ctx.createLinearGradient(0, -48, 0, -2)
    ig.addColorStop(0, pal.pinkDeep)
    ig.addColorStop(1, pal.pink)
    ctx.fillStyle = ig
    ctx.fill()

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)'
    ctx.lineWidth = 1.4
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(-6, -4)
    ctx.quadraticCurveTo(-8, -22, -5, -42)
    ctx.stroke()
    ctx.restore()
    return
  }

  if (side === 'left') {
    ctx.translate(-21, -145)
    ctx.rotate(twitch * -0.055 + flatten * -0.2)
    ctx.translate(21, 145)
    ctx.beginPath()
    ctx.moveTo(-38, -138)
    ctx.bezierCurveTo(-40, -152, -34, -169, -25 - flatten * 7, -178 + flatten * 12)
    ctx.bezierCurveTo(-16, -170, -8, -160, -2, -148)
    ctx.closePath()
    const g = ctx.createLinearGradient(-38, -140, -14, -178)
    g.addColorStop(0, pal.earDark)
    g.addColorStop(0.55, pal.fur)
    g.addColorStop(1, pal.furLight)
    ctx.fillStyle = g
    ctx.fill()
    ctx.strokeStyle = pal.outline
    ctx.lineWidth = 2.3
    ctx.lineJoin = 'round'
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(-31, -146)
    ctx.bezierCurveTo(-32, -155, -29, -164, -24 - flatten * 4, -170 + flatten * 8)
    ctx.bezierCurveTo(-18, -164, -13, -157, -9, -149)
    ctx.closePath()
    const ig = ctx.createLinearGradient(-30, -150, -14, -169)
    ig.addColorStop(0, pal.pinkDeep)
    ig.addColorStop(1, pal.pink)
    ctx.fillStyle = ig
    ctx.fill()

    ctx.strokeStyle = 'rgba(255, 240, 220, 0.72)'
    ctx.lineWidth = 1.5
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(-25, -150)
    ctx.quadraticCurveTo(-22, -157, -20, -163)
    ctx.moveTo(-21, -149)
    ctx.quadraticCurveTo(-18, -154, -17, -159)
    ctx.stroke()
  } else {
    ctx.translate(31, -145)
    ctx.rotate(twitch * 0.055 + flatten * 0.2)
    ctx.translate(-31, 145)
    ctx.beginPath()
    ctx.moveTo(18, -150)
    ctx.bezierCurveTo(26, -162, 35, -173, 43 + flatten * 7, -178 + flatten * 12)
    ctx.bezierCurveTo(47, -163, 49, -149, 46, -136)
    ctx.closePath()
    const g = ctx.createLinearGradient(20, -144, 43, -178)
    g.addColorStop(0, pal.earDark)
    g.addColorStop(0.55, pal.fur)
    g.addColorStop(1, pal.furLight)
    ctx.fillStyle = g
    ctx.fill()
    ctx.strokeStyle = pal.outline
    ctx.lineWidth = 2.3
    ctx.lineJoin = 'round'
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(24, -150)
    ctx.bezierCurveTo(30, -160, 36, -166, 40 + flatten * 4, -170 + flatten * 8)
    ctx.bezierCurveTo(43, -159, 44, -150, 42, -143)
    ctx.closePath()
    const ig = ctx.createLinearGradient(26, -150, 41, -168)
    ig.addColorStop(0, pal.pinkDeep)
    ig.addColorStop(1, pal.pink)
    ctx.fillStyle = ig
    ctx.fill()

    ctx.strokeStyle = 'rgba(255, 240, 220, 0.72)'
    ctx.lineWidth = 1.5
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(34, -151)
    ctx.quadraticCurveTo(37, -157, 39, -162)
    ctx.moveTo(38, -150)
    ctx.quadraticCurveTo(40, -154, 42, -158)
    ctx.stroke()
  }
  ctx.restore()
}

function drawEye(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  side: -1 | 1,
  expr: FaceExpr,
  lookX: number,
  lookY: number
): void {
  if (expr === 'happy') {
    ctx.beginPath()
    ctx.moveTo(cx - 7.2, cy + 2.2)
    ctx.quadraticCurveTo(cx, cy - 7, cx + 7.2, cy + 2.2)
    ctx.strokeStyle = OUTLINE
    ctx.lineWidth = 2.9
    ctx.lineCap = 'round'
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(cx + side * 7.4, cy + 1.2)
    ctx.lineTo(cx + side * 10.4, cy - 1)
    ctx.strokeStyle = 'rgba(58, 36, 22, 0.7)'
    ctx.lineWidth = 1.6
    ctx.stroke()
    return
  }
  if (expr === 'closed') {
    ctx.beginPath()
    ctx.moveTo(cx - 7.4, cy + 0.5)
    ctx.quadraticCurveTo(cx, cy + 4.6, cx + 7.4, cy + 0.5)
    ctx.strokeStyle = OUTLINE
    ctx.lineWidth = 2.7
    ctx.lineCap = 'round'
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(cx + side * 7.2, cy + 0.8)
    ctx.lineTo(cx + side * 10, cy + 1.6)
    ctx.strokeStyle = 'rgba(58, 36, 22, 0.6)'
    ctx.lineWidth = 1.4
    ctx.stroke()
    return
  }

  const surprised = expr === 'surprised'
  const annoyed = expr === 'annoyed'
  const rx = surprised ? 9.8 : 8.8
  const ry = surprised ? 11.8 : annoyed ? 8.2 : 10.6
  const ey = annoyed ? cy + 1.7 : cy
  const px = cx + lookX * 2.5
  const py = ey + lookY * 2.2

  ctx.save()
  ctx.beginPath()
  ctx.ellipse(cx, ey, rx, ry, 0, 0, Math.PI * 2)
  ctx.fillStyle = '#f7e8d1'
  ctx.fill()
  ctx.clip()

  const iris = ctx.createRadialGradient(px - 2.4, py - 3.2, 1.2, px, py, 10.5)
  iris.addColorStop(0, '#ffe59b')
  iris.addColorStop(0.45, '#e5ae45')
  iris.addColorStop(0.82, '#b47721')
  iris.addColorStop(1, '#7f4c12')
  ctx.fillStyle = iris
  ctx.beginPath()
  ctx.ellipse(px, py, rx * 0.84, ry * 0.88, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.beginPath()
  ctx.ellipse(px, py, surprised ? 4.9 : 2.45, surprised ? 8.8 : annoyed ? 6.2 : 8.3, 0, 0, Math.PI * 2)
  ctx.fillStyle = '#1c130d'
  ctx.fill()

  ctx.beginPath()
  ctx.arc(px - 2.6, py - 3.2, surprised ? 2.5 : 2.15, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)'
  ctx.fill()
  ctx.beginPath()
  ctx.arc(px + 2.4, py + 3.4, 1.05, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.58)'
  ctx.fill()

  if (annoyed) {
    ctx.fillStyle = 'rgba(198, 106, 34, 0.9)'
    ctx.fillRect(cx - rx - 2, ey - ry - 2, rx * 2 + 4, 5.5)
  }
  ctx.restore()

  ctx.beginPath()
  ctx.ellipse(cx, ey, rx, ry, 0, 0, Math.PI * 2)
  ctx.strokeStyle = OUTLINE
  ctx.lineWidth = 2.15
  ctx.stroke()

  if (annoyed) {
    ctx.beginPath()
    ctx.moveTo(cx - rx - 0.5, ey - ry + 2.5)
    ctx.lineTo(cx + rx + 0.5, ey - ry + 2.5)
    ctx.strokeStyle = OUTLINE
    ctx.lineWidth = 2.1
    ctx.lineCap = 'round'
    ctx.stroke()
  }

  if (surprised) {
    ctx.beginPath()
    ctx.moveTo(cx - 7, ey - ry - 4.5)
    ctx.quadraticCurveTo(cx, ey - ry - 8.5, cx + 7, ey - ry - 4.5)
    ctx.strokeStyle = 'rgba(58, 36, 22, 0.45)'
    ctx.lineWidth = 1.7
    ctx.lineCap = 'round'
    ctx.stroke()
  } else if (expr === 'annoyed') {
    const dir = side === -1 ? 1 : -1
    ctx.beginPath()
    ctx.moveTo(cx - 8 * dir, ey - ry - 7.5)
    ctx.lineTo(cx + 6 * dir, ey - ry - 4.5)
    ctx.strokeStyle = OUTLINE
    ctx.lineWidth = 2.2
    ctx.lineCap = 'round'
    ctx.stroke()
  }
}

function drawWhiskers(
  ctx: CanvasRenderingContext2D,
  o: DrawPetOpts,
  expr: FaceExpr,
  elapsed: number
): void {
  const sway = Math.sin(o.t * 1.4) * 1.2 + (expr === 'surprised' ? 2.2 : 0)
  const sides: { startX: number; startY: number; dir: -1 | 1 }[] = [
    { startX: -4, startY: -105, dir: -1 },
    { startX: 18, startY: -105, dir: 1 }
  ]
  for (const s of sides) {
    for (let i = 0; i < 3; i++) {
      const sy = s.startY + i * 3.3
      const endX = s.startX + s.dir * (44 + i * 2.5)
      const endY = sy - 5 - i * 3.1 + sway * (s.dir > 0 ? -1 : 1) * (0.6 + i * 0.2)
      const cpX = s.startX + s.dir * (20 + i * 2)
      const cpY = sy - 3 - i * 2.4 - (expr === 'surprised' ? 2.5 : 0)
      ctx.beginPath()
      ctx.moveTo(s.startX, sy)
      ctx.quadraticCurveTo(cpX, cpY, endX, endY)
      ctx.strokeStyle = 'rgba(58, 36, 22, 0.42)'
      ctx.lineWidth = 1.45
      ctx.lineCap = 'round'
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(s.startX, sy - 0.7)
      ctx.quadraticCurveTo(cpX, cpY - 0.9, endX, endY - 0.7)
      ctx.strokeStyle = 'rgba(255, 249, 238, 0.9)'
      ctx.lineWidth = 1.15
      ctx.stroke()
    }
  }
  if (elapsed < 0.01) return
}

interface HeadOpts {
  tilt: number
  dx: number
  dy: number
  expr: FaceExpr
  mouth: MouthMode
  earFlatten: number
  blush: number
  lookX: number
  lookY: number
  twitch: number
}

function drawHead(
  ctx: CanvasRenderingContext2D,
  o: DrawPetOpts,
  h: HeadOpts,
  pal: PetPalette,
  species: PetSpecies
): void {
  ctx.save()
  ctx.translate(7 + h.dx, -92 + h.dy)
  ctx.rotate(h.tilt)
  ctx.translate(-7, 92)

  const autoTwitch = Math.max(0, Math.sin(o.t * 0.85 + 0.5) - 0.982) * 45 + h.twitch * 1.8
  drawEar(ctx, 'left', h.earFlatten, autoTwitch, pal, species)
  drawEar(ctx, 'right', h.earFlatten, autoTwitch * 0.6, pal, species)

  ctx.save()
  headPath(ctx)
  const hg = ctx.createLinearGradient(-18, -158, 26, -88)
  hg.addColorStop(0, pal.furHi)
  hg.addColorStop(0.42, pal.fur)
  hg.addColorStop(1, pal.furMid)
  ctx.fillStyle = hg
  ctx.fill()

  ctx.save()
  ctx.clip()

  const topLight = ctx.createRadialGradient(-10, -146, 3, -10, -146, 54)
  topLight.addColorStop(0, 'rgba(255, 235, 195, 0.58)')
  topLight.addColorStop(1, 'rgba(255, 235, 195, 0)')
  ctx.fillStyle = topLight
  ctx.fillRect(-60, -165, 120, 75)

  const lowerShade = ctx.createLinearGradient(0, -118, 0, -86)
  lowerShade.addColorStop(0, 'rgba(115, 51, 10, 0)')
  lowerShade.addColorStop(1, 'rgba(104, 44, 8, 0.28)')
  ctx.fillStyle = lowerShade
  ctx.fillRect(-55, -118, 110, 38)

  if (species === 'cat') {
    drawStripe(ctx, 5, -155, 23, 4.1, Math.PI / 2 - 0.03, pal.stripe)
    drawStripe(ctx, -9, -153, 19, 3.6, Math.PI / 2 - 0.32, pal.stripe)
    drawStripe(ctx, 22, -153, 19, 3.6, Math.PI / 2 + 0.3, pal.stripe)
    drawStripe(ctx, -38, -137, 17, 3.4, 0.5, pal.stripe)
    drawStripe(ctx, 50, -138, 17, 3.4, -0.52, pal.stripe)
    drawStripe(ctx, -43, -124, 14, 2.8, 0.12, pal.stripe)
    drawStripe(ctx, 53, -124, 14, 2.8, -0.12, pal.stripe)
  } else if (species === 'dog') {
    drawStripe(ctx, 2, -151, 22, 4.5, Math.PI / 2 + 0.04, pal.stripe)
  }

  if (species === 'dog') {
    const muzzle = ctx.createLinearGradient(0, -118, 26, -84)
    muzzle.addColorStop(0, pal.creamLight)
    muzzle.addColorStop(0.55, pal.cream)
    muzzle.addColorStop(1, pal.creamDeep)
    ctx.fillStyle = muzzle
    ctx.beginPath()
    ctx.moveTo(-9, -102)
    ctx.bezierCurveTo(-9, -116, 8, -122, 23, -118)
    ctx.bezierCurveTo(39, -115, 49, -106, 44, -95)
    ctx.bezierCurveTo(40, -84, 24, -81, 11, -86)
    ctx.bezierCurveTo(-1, -89, -9, -93, -9, -102)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = 'rgba(53, 37, 25, 0.35)'
    ctx.lineWidth = 1.3
    ctx.stroke()
  } else {
    const muzzle = ctx.createLinearGradient(0, -119, 14, -86)
    muzzle.addColorStop(0, pal.creamLight)
    muzzle.addColorStop(0.6, pal.cream)
    muzzle.addColorStop(1, pal.creamDeep)
    ctx.fillStyle = muzzle
    ctx.beginPath()
    ctx.moveTo(-11, -104)
    ctx.bezierCurveTo(-19, -109, -17, -119, -5, -118)
    ctx.bezierCurveTo(2, -126, 12, -126, 18, -118)
    ctx.bezierCurveTo(30, -119, 35, -108, 27, -102)
    ctx.bezierCurveTo(23, -93, 13, -88, 7, -88)
    ctx.bezierCurveTo(-1, -88, -12, -94, -11, -104)
    ctx.closePath()
    ctx.fill()
  }

  const cheekShade = ctx.createRadialGradient(8, -94, 2, 8, -94, 20)
  cheekShade.addColorStop(0, 'rgba(127, 62, 18, 0.17)')
  cheekShade.addColorStop(1, 'rgba(127, 62, 18, 0)')
  ctx.fillStyle = cheekShade
  ctx.fillRect(-10, -105, 40, 22)

  const blushAlpha = 0.2 + h.blush * 0.48
  for (const bx of [-21, 37]) {
    const bg = ctx.createRadialGradient(bx, -112, 1, bx, -112, 15)
    bg.addColorStop(0, `rgba(247, 124, 137, ${blushAlpha})`)
    bg.addColorStop(1, 'rgba(247, 124, 137, 0)')
    ctx.fillStyle = bg
    ctx.fillRect(bx - 16, -128, 32, 32)
  }

  ctx.restore()

  headPath(ctx)
  ctx.strokeStyle = pal.outline
  ctx.lineWidth = 2.4
  ctx.lineJoin = 'round'
  ctx.stroke()

  for (let i = 0; i < 3; i++) {
    const fx = -45 - i * 3
    const fy = -112 + i * 5
    ctx.beginPath()
    ctx.moveTo(fx, fy)
    ctx.lineTo(fx - 5.5, fy + 1.6 + i * 1.2)
    ctx.strokeStyle = 'rgba(58, 36, 22, 0.35)'
    ctx.lineWidth = 1.4
    ctx.lineCap = 'round'
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(52 + i * 3, fy + 1)
    ctx.lineTo(57.5 + i * 3, fy + 2.6 + i * 1.2)
    ctx.stroke()
  }

  const dogFace = species === 'dog'
  const noseDx = dogFace ? 11 : 0
  ctx.save()
  ctx.translate(noseDx, dogFace ? 1.5 : 0)
  const nose = ctx.createLinearGradient(2, -117, 12, -109)
  nose.addColorStop(0, dogFace ? '#5a4034' : pal.pink)
  nose.addColorStop(1, dogFace ? '#30221b' : pal.pinkDeep)
  ctx.beginPath()
  ctx.moveTo(7, -116.5)
  ctx.bezierCurveTo(10.5, -117.5, 13.4, -115, 14.2, -112.2)
  ctx.bezierCurveTo(13, -109.2, 9.4, -108.6, 7, -110.8)
  ctx.bezierCurveTo(4.6, -108.6, 1, -109.2, -0.2, -112.2)
  ctx.bezierCurveTo(0.6, -115, 3.5, -117.5, 7, -116.5)
  ctx.closePath()
  ctx.fillStyle = nose
  ctx.fill()
  ctx.strokeStyle = dogFace ? '#241813' : 'rgba(112, 60, 59, 0.85)'
  ctx.lineWidth = 1.15
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(5.1, -114.2, 1.5, 0.7, -0.3, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.58)'
  ctx.fill()

  ctx.fillStyle = 'rgba(92, 57, 36, 0.42)'
  for (const [wx, wy] of [
    [-5, -105],
    [-2.5, -102.4],
    [18, -104.6],
    [20.8, -102]
  ]) {
    ctx.beginPath()
    ctx.arc(wx, wy, 0.9, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.strokeStyle = '#5a3322'
  ctx.lineWidth = 1.65
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(7, -110.8)
  ctx.lineTo(7, -107.4)
  ctx.stroke()

  if (h.mouth === 'open' || h.mouth === 'happy') {
    ctx.beginPath()
    ctx.ellipse(7, h.mouth === 'happy' ? -100.8 : -99.6, 4.3, h.mouth === 'happy' ? 4.8 : 5.5, 0, 0, Math.PI * 2)
    ctx.fillStyle = '#48201f'
    ctx.fill()
    ctx.save()
    ctx.beginPath()
    ctx.ellipse(7, h.mouth === 'happy' ? -100.8 : -99.6, 4.3, h.mouth === 'happy' ? 4.8 : 5.5, 0, 0, Math.PI * 2)
    ctx.clip()
    ctx.beginPath()
    ctx.ellipse(7, -96.2, 3.1, 2.3, 0, 0, Math.PI * 2)
    ctx.fillStyle = '#ef8e98'
    ctx.fill()
    ctx.restore()
    ctx.beginPath()
    ctx.ellipse(7, h.mouth === 'happy' ? -100.8 : -99.6, 4.3, h.mouth === 'happy' ? 4.8 : 5.5, 0, 0, Math.PI * 2)
    ctx.strokeStyle = 'rgba(72, 32, 31, 0.8)'
    ctx.lineWidth = 1.2
    ctx.stroke()
  } else if (h.mouth === 'annoyed') {
    ctx.beginPath()
    ctx.moveTo(7, -107.4)
    ctx.bezierCurveTo(5, -103, 0, -103.2, -3, -106)
    ctx.moveTo(7, -107.4)
    ctx.bezierCurveTo(9, -103, 14, -103.2, 17, -106)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(1.5, -100.2)
    ctx.quadraticCurveTo(7, -97.2, 12.5, -100.2)
    ctx.strokeStyle = 'rgba(90, 51, 34, 0.72)'
    ctx.lineWidth = 1.35
    ctx.stroke()
  } else {
    ctx.beginPath()
    ctx.moveTo(7, -107.4)
    ctx.bezierCurveTo(5.3, -102.8, 0.2, -102.2, -3, -105.2)
    ctx.moveTo(7, -107.4)
    ctx.bezierCurveTo(8.7, -102.8, 13.8, -102.2, 17, -105.2)
    ctx.stroke()
  }
  ctx.restore()
  drawWhiskers(ctx, o, h.expr, 0)

  const lookX = h.lookX
  const lookY = h.lookY
  drawEye(ctx, -6, -127, -1, h.expr, lookX, lookY)
  drawEye(ctx, 20, -127, 1, h.expr, lookX, lookY)

  ctx.restore()
  ctx.restore()
}

function heartPath(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, rot: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.scale(size / 16, size / 16)
  ctx.beginPath()
  ctx.moveTo(0, 5)
  ctx.bezierCurveTo(-10, -2, -9, -10, -3.6, -10)
  ctx.bezierCurveTo(-1, -10, 0, -8, 0, -6)
  ctx.bezierCurveTo(0, -8, 1, -10, 3.6, -10)
  ctx.bezierCurveTo(9, -10, 10, -2, 0, 5)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function drawEffects(
  ctx: CanvasRenderingContext2D,
  o: DrawPetOpts,
  reaction: PetReaction,
  elapsed: number
): void {
  if (reaction === 'pet') {
    for (let i = 0; i < 5; i++) {
      const phase = (elapsed * 0.72 + i * 0.21) % 1
      const alpha = Math.sin(Math.PI * phase) * 0.9
      if (alpha <= 0.02) continue
      const hx = -38 + i * 18 + Math.sin(phase * 5 + i * 1.8) * 7
      const hy = -148 - phase * 64
      ctx.globalAlpha = alpha
      ctx.fillStyle = i % 2 === 0 ? '#fb7185' : '#f472b6'
      heartPath(ctx, hx, hy, 8 + phase * 5, Math.sin(phase * 4 + i) * 0.35)
    }
    ctx.globalAlpha = 1
  }

  if (reaction === 'tail' && elapsed < 0.65) {
    const bounce = Math.sin(Math.min(1, elapsed / 0.65) * Math.PI) * 3
    ctx.save()
    ctx.translate(46, -168 - bounce)
    ctx.rotate(0.14)
    ctx.font = '800 27px "Segoe UI", system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = 5
    ctx.strokeStyle = 'rgba(255, 247, 237, 0.92)'
    ctx.strokeText('!', 0, 0)
    ctx.fillStyle = '#e0522b'
    ctx.fillText('!', 0, 0)
    ctx.restore()
  }

  if (reaction === 'drop' && elapsed < 0.4) {
    const p = elapsed / 0.4
    ctx.save()
    ctx.globalAlpha = (1 - p) * 0.55
    ctx.fillStyle = '#e7d8c8'
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const px = side * (32 + i * 11 + p * 15)
        const py = -3 - i * 1.6 - p * 8
        ctx.beginPath()
        ctx.ellipse(px, py, 5.5 - i, 3.2 - i * 0.4, 0, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.restore()
  }

  if (reaction === 'none' && o.state === 'celebrate') {
    const spots: [number, number, number][] = [
      [-48, -150, 0.9],
      [66, -162, 0.7],
      [-25, -188, 0.6],
      [58, -122, 0.8],
      [-62, -112, 0.65],
      [76, -86, 0.7],
      [16, -196, 0.75]
    ]
    for (let i = 0; i < spots.length; i++) {
      const [sx, sy, size] = spots[i]
      const twinkle = Math.abs(Math.sin(o.t * 5.5 + i * 1.35))
      if (twinkle < 0.2) continue
      ctx.save()
      ctx.translate(sx, sy)
      ctx.rotate(o.t * 0.8 + i)
      ctx.globalAlpha = 0.35 + twinkle * 0.65
      ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#fbbf24'
      ctx.beginPath()
      const r = 7 * size
      for (let k = 0; k < 4; k++) {
        const a = (Math.PI / 2) * k
        ctx.lineTo(Math.cos(a) * r * (k % 2 === 0 ? 1.8 : 0.55), Math.sin(a) * r * (k % 2 === 0 ? 1.8 : 0.55))
      }
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }
    ctx.globalAlpha = 1
  }

  if (reaction === 'none' && o.state === 'think') {
    for (let i = 0; i < 3; i++) {
      const pulse = (Math.sin(o.t * 3.2 - i * 0.8) + 1) / 2
      const r = 4.2 + i * 1.8 + pulse * 1.2
      ctx.beginPath()
      ctx.arc(48 + i * 12, -166 - i * 9, r, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(255, 250, 242, 0.92)'
      ctx.fill()
      ctx.strokeStyle = 'rgba(58, 36, 22, 0.35)'
      ctx.lineWidth = 1.4
      ctx.stroke()
    }
  }
}

function resolveFace(
  o: DrawPetOpts,
  reaction: PetReaction,
  elapsed: number
): { expr: FaceExpr; mouth: MouthMode; blush: number } {
  if (reaction === 'pet' || (reaction === 'none' && o.state === 'celebrate')) {
    return { expr: 'happy', mouth: 'happy', blush: 1 }
  }
  if (reaction === 'tail') {
    if (elapsed < 0.48) return { expr: 'surprised', mouth: 'open', blush: 0.6 }
    return { expr: 'annoyed', mouth: 'annoyed', blush: 0.25 }
  }
  if (reaction === 'pickup') {
    return { expr: 'surprised', mouth: 'open', blush: 0.45 }
  }
  if (reaction === 'drop') {
    if (elapsed < 0.24) return { expr: 'closed', mouth: 'normal', blush: 0.35 }
    return { expr: 'normal', mouth: 'normal', blush: 0.1 }
  }
  if (o.blink) return { expr: 'closed', mouth: 'normal', blush: 0.1 }
  return { expr: 'normal', mouth: 'normal', blush: 0.1 }
}

export function drawPet(ctx: CanvasRenderingContext2D, o: DrawPetOpts): void {
  const species = o.species ?? 'cat'
  const reaction = o.reaction ?? 'none'
  const elapsed = Math.max(0, o.reactionElapsed ?? 0)

  if (species === 'bird') {
    drawBird(ctx, o)
    return
  }

  const pal = paletteFor(species)
  if (o.state === 'sleep' && reaction === 'none') {
    drawSleeping(ctx, o, pal, species)
    return
  }

  const lookX = clamp(o.lookX ?? 0, -1, 1)
  const lookY = clamp(o.lookY ?? 0, -1, 1)
  const face = resolveFace(o, reaction, elapsed)
  const thinkLook = reaction === 'none' && o.state === 'think'

  let bob = 0
  let jump = 0
  let lift = 0
  let tilt = 0
  let squash = 0

  if (reaction === 'pet') {
    bob = 0.3 + Math.sin(o.t * 2.2) * 0.35 + Math.sin(o.t * 34) * 0.12
    tilt = 0.02
  } else if (reaction === 'tail') {
    jump = elapsed < 0.42 ? Math.sin((elapsed / 0.42) * Math.PI) * 10 : 0
    tilt = -0.055 * Math.exp(-elapsed * 4) * Math.cos(elapsed * 18)
  } else if (reaction === 'pickup') {
    lift = 7
    tilt = Math.sin(o.t * 2.5) * 0.035
  } else if (reaction === 'drop') {
    squash = 0.075 * Math.exp(-elapsed * 7) * Math.cos(elapsed * 22)
    lift = Math.max(0, Math.exp(-elapsed * 12) * 2)
  } else if (o.state === 'celebrate') {
    jump = Math.abs(Math.sin(o.t * 7.2)) * 15
    tilt = Math.sin(o.t * 7.2) * 0.025
  } else if (o.state === 'walk') {
    bob = Math.abs(Math.sin(o.t * 8.8)) * 2.4
    tilt = Math.sin(o.t * 8.8) * 0.012
  } else if (o.state === 'think') {
    bob = 0.5 + Math.sin(o.t * 2) * 0.5
    tilt = Math.sin(o.t * 1.6) * 0.035 - 0.03
  } else {
    bob = 0.7 + Math.sin(o.t * 2.1) * 0.8
  }

  const shadowLift = jump + (reaction === 'pickup' ? 11 : 0) + (reaction === 'drop' ? 0 : 0)
  const shadowScale = 1 - Math.min(0.28, shadowLift / 55) + (reaction === 'drop' ? squash * 2.2 : 0)
  const shadowAlpha = 0.34 - Math.min(0.16, shadowLift / 110)

  ctx.save()
  ctx.translate(o.x, o.baselineY)
  ctx.scale(o.dir >= 0 ? PET_SCALE : -PET_SCALE, PET_SCALE)
  drawShadow(ctx, 0, 0, shadowScale, shadowAlpha)
  ctx.translate(0, -bob - jump - lift)
  if (tilt !== 0) {
    ctx.translate(0, -52)
    ctx.rotate(tilt)
    ctx.translate(0, 52)
  }
  if (squash !== 0) {
    ctx.scale(1 + squash, 1 - squash)
  }

  let tailSway = Math.sin(o.t * 2) * 0.32 + lookX * 0.18
  let tailFlick = (o.tailTwitch ?? 0) * Math.sin(o.t * 38) * 0.34
  if (o.state === 'walk' && reaction === 'none') {
    tailSway = Math.sin(o.t * 5.2) * 0.7 + lookX * 0.15
  } else if (reaction === 'tail') {
    tailFlick += Math.sin(elapsed * 27) * Math.exp(-elapsed * 4.1) * 1.35 + (elapsed < 0.55 ? 0.4 : 0)
  } else if (reaction === 'pet') {
    tailSway = Math.sin(o.t * 7) * 0.55 + 0.2
  } else if (reaction === 'pickup') {
    tailSway = Math.sin(o.t * 3.4) * 0.75
  } else if (o.state === 'celebrate' && reaction === 'none') {
    tailSway = Math.sin(o.t * 10) * 0.85
  } else if (o.state === 'think' && reaction === 'none') {
    tailSway = Math.sin(o.t * 1.6) * 0.18
  }

  const hang = reaction === 'pickup' ? 1 : 0
  if (species === 'bunny') {
    drawPuffTail(ctx, tailSway, tailFlick, pal)
  } else {
    drawShadedTail(
      ctx,
      tailCenterline(tailSway, tailFlick, hang),
      { x: -28, y: -38 },
      { x: -96, y: -92 },
      pal,
      species === 'cat'
    )
  }

  drawBody(ctx, o, pal, species)
  drawLegs(ctx, o, reaction, elapsed, bob, pal)

  let earFlatten = 0
  let headTilt = Math.sin(o.t * 1.2) * 0.012 + lookX * 0.02
  let headDx = 0
  let headDy = 0
  if (o.state === 'walk' && reaction === 'none') {
    headTilt = Math.sin(o.t * 8.8) * 0.018 + lookX * 0.015
  } else if (o.state === 'think' && reaction === 'none') {
    headTilt = -0.055 + Math.sin(o.t * 1.5) * 0.045
    headDx = 1.2
    headDy = -0.5
  } else if (o.state === 'celebrate' && reaction === 'none') {
    headTilt = Math.sin(o.t * 7.2) * 0.045
  } else if (reaction === 'tail') {
    earFlatten = clamp(0.85 * Math.exp(-elapsed * 1.5), 0.25, 0.85)
    headTilt = -0.05 + Math.sin(elapsed * 19) * 0.02
    headDx = -1.5
    headDy = -1
  } else if (reaction === 'pickup') {
    earFlatten = 0.55
    headTilt = -0.055 + Math.sin(o.t * 2.5) * 0.03
    headDy = -1
  } else if (reaction === 'pet') {
    headTilt = 0.065 + Math.sin(o.t * 3) * 0.024
    headDy = -1.4
    earFlatten = -0.08
  } else if (reaction === 'drop') {
    earFlatten = 0.2 * Math.exp(-elapsed * 6)
    headTilt = 0.04 * Math.exp(-elapsed * 7) * Math.cos(elapsed * 20)
  }

  const eyeLookX = thinkLook ? 0.55 : lookX
  const eyeLookY = thinkLook ? -0.7 : lookY

  drawHead(
    ctx,
    o,
    {
      tilt: headTilt,
      dx: headDx,
      dy: headDy,
      expr: face.expr,
      mouth: face.mouth,
      earFlatten,
      blush: face.blush,
      lookX: eyeLookX,
      lookY: eyeLookY,
      twitch: o.tailTwitch ?? 0
    },
    pal,
    species
  )

  drawEffects(ctx, o, reaction, elapsed)
  ctx.restore()
}

function sleepingBodyPath(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.moveTo(-66, -13)
  ctx.bezierCurveTo(-70, -34, -49, -50, -23, -52)
  ctx.bezierCurveTo(0, -54, 22, -47, 33, -33)
  ctx.bezierCurveTo(43, -20, 34, -6, 14, -4)
  ctx.lineTo(-46, -4)
  ctx.bezierCurveTo(-60, -4, -66, -8, -66, -13)
  ctx.closePath()
}

function drawSleeping(
  ctx: CanvasRenderingContext2D,
  o: DrawPetOpts,
  pal: PetPalette,
  species: PetSpecies
): void {
  ctx.save()
  ctx.translate(o.x, o.baselineY)
  ctx.scale(o.dir >= 0 ? PET_SCALE : -PET_SCALE, PET_SCALE)
  drawShadow(ctx, 0, 0, 1.12, 0.32)

  const breath = Math.sin(o.t * 1.5)
  ctx.translate(0, -Math.abs(breath) * 0.6)

  ctx.save()
  sleepingBodyPath(ctx)
  const bg = ctx.createLinearGradient(-52, -52, 26, -2)
  bg.addColorStop(0, pal.furLight)
  bg.addColorStop(0.45, pal.fur)
  bg.addColorStop(1, pal.furDeep)
  ctx.fillStyle = bg
  ctx.fill()

  ctx.save()
  ctx.clip()
  const shade = ctx.createLinearGradient(0, -36, 0, -3)
  shade.addColorStop(0, 'rgba(92, 40, 8, 0)')
  shade.addColorStop(1, 'rgba(78, 32, 6, 0.32)')
  ctx.fillStyle = shade
  ctx.fillRect(-72, -44, 125, 44)

  if (species === 'cat') {
    drawStripe(ctx, -60, -35, 22, 4.6, -0.35, pal.stripe)
    drawStripe(ctx, -53, -23, 24, 4.9, -0.1, pal.stripe)
    drawStripe(ctx, -39, -42, 21, 4.2, 0.28, pal.stripe)
  }

  ctx.beginPath()
  ctx.moveTo(8, -40)
  ctx.bezierCurveTo(26, -42, 38, -28, 34, -12)
  ctx.bezierCurveTo(24, -6, 10, -11, 4, -23)
  ctx.closePath()
  const cg = ctx.createLinearGradient(8, -38, 32, -8)
  cg.addColorStop(0, pal.creamLight)
  cg.addColorStop(1, pal.creamDeep)
  ctx.fillStyle = cg
  ctx.fill()
  ctx.restore()

  sleepingBodyPath(ctx)
  ctx.strokeStyle = pal.outline
  ctx.lineWidth = 2.4
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.restore()

  if (species !== 'bunny') {
    const wrapPts: Point[] = []
    for (let i = 0; i <= 22; i++) {
      wrapPts.push(
        cubicPoint(
          { x: -62, y: -17 },
          { x: -48, y: 2 },
          { x: -8, y: 8 },
          { x: 22 - breath * 0.8, y: -4 },
          i / 22
        )
      )
    }
    drawShadedTail(
      ctx,
      wrapPts,
      { x: -62, y: -18 },
      { x: 22, y: -4 },
      pal,
      species === 'cat'
    )
  }

  ctx.save()
  ctx.translate(31 - breath * 0.5, -7)
  ctx.beginPath()
  ctx.ellipse(0, 0, 15, 7, 0.05, 0, Math.PI * 2)
  const pg = ctx.createLinearGradient(-10, -8, 10, 7)
  pg.addColorStop(0, pal.creamLight)
  pg.addColorStop(1, pal.creamDeep)
  ctx.fillStyle = pg
  ctx.fill()
  ctx.strokeStyle = pal.outline
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.strokeStyle = 'rgba(74, 42, 23, 0.55)'
  ctx.lineWidth = 1.3
  ctx.beginPath()
  ctx.moveTo(-5, 1)
  ctx.quadraticCurveTo(-4, 3.4, -3, 5)
  ctx.moveTo(3, 1)
  ctx.quadraticCurveTo(4, 3.4, 5, 5)
  ctx.stroke()
  ctx.restore()

  ctx.save()
  ctx.translate(28, 68 + breath * 0.55)
  ctx.rotate(0.09 + breath * 0.008)
  ctx.scale(0.86, 0.86)
  drawHead(ctx, o, {
    tilt: 0,
    dx: 0,
    dy: 0,
    expr: 'closed',
    mouth: 'normal',
    earFlatten: 0,
    blush: 0.42,
    lookX: 0,
    lookY: 0,
    twitch: 0
  }, pal, species)
  ctx.restore()

  for (let i = 0; i < 3; i++) {
    const phase = (o.t * 0.28 + i / 3) % 1
    const zx = 58 + phase * 22
    const zy = -74 - phase * 38
    const size = Math.round(13 + phase * 9)
    ctx.globalAlpha = (1 - phase) * 0.82
    ctx.fillStyle = '#f1f5f9'
    ctx.font = `700 ${size}px "Segoe UI", system-ui, sans-serif`
    ctx.fillText('z', zx, zy)
  }
  ctx.globalAlpha = 1
  ctx.restore()
}

function birdBodyPath(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.moveTo(-2, -118)
  ctx.bezierCurveTo(-32, -115, -47, -92, -44, -62)
  ctx.bezierCurveTo(-42, -33, -23, -15, 2, -15)
  ctx.bezierCurveTo(28, -15, 45, -34, 44, -62)
  ctx.bezierCurveTo(43, -91, 24, -114, -2, -118)
  ctx.closePath()
}

function drawBirdTail(
  ctx: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  sway: number,
  flick: number,
  lengthScale = 1
): void {
  const feathers = [
    { angle: 0.28, len: 58, width: 9, tip: '#74cfe9' },
    { angle: 0.08, len: 72, width: 11, tip: '#b4ebf9' },
    { angle: -0.16, len: 58, width: 9, tip: '#5cbddc' }
  ]
  ctx.save()
  ctx.translate(baseX, baseY)
  ctx.rotate(sway * 0.22 + flick * 0.38)
  for (const f of feathers) {
    ctx.save()
    ctx.rotate(f.angle)
    const L = f.len * lengthScale
    const w = f.width * lengthScale
    ctx.beginPath()
    ctx.moveTo(5, -w * 0.5)
    ctx.bezierCurveTo(-L * 0.34, -w * 1.25, -L * 0.78, -w * 0.62, -L, 0)
    ctx.bezierCurveTo(-L * 0.78, w * 0.62, -L * 0.34, w * 1.25, 5, w * 0.5)
    ctx.closePath()
    const g = ctx.createLinearGradient(4, 0, -L, 0)
    g.addColorStop(0, BIRD.bodyDeep)
    g.addColorStop(0.58, BIRD.body)
    g.addColorStop(1, f.tip)
    ctx.fillStyle = g
    ctx.fill()
    ctx.strokeStyle = BIRD.outline
    ctx.lineWidth = 2.2
    ctx.lineJoin = 'round'
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(-L * 0.74, 0)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)'
    ctx.lineWidth = 1.3 * lengthScale
    ctx.lineCap = 'round'
    ctx.stroke()
    ctx.restore()
  }
  ctx.restore()
}

function drawBirdLeg(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  footX: number,
  lift: number
): void {
  const footY = -3 - lift
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const trace = (): void => {
    ctx.beginPath()
    ctx.moveTo(hipX, -23)
    ctx.quadraticCurveTo((hipX + footX) / 2, -12, footX, footY)
  }
  ctx.strokeStyle = BIRD.outline
  ctx.lineWidth = 6.4
  trace()
  ctx.stroke()
  ctx.strokeStyle = BIRD.feet
  ctx.lineWidth = 3.6
  trace()
  ctx.stroke()
  for (const off of [-6, 0, 6]) {
    ctx.beginPath()
    ctx.moveTo(footX, footY)
    ctx.lineTo(footX + off, footY + 3)
    ctx.strokeStyle = BIRD.outline
    ctx.lineWidth = 5
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(footX, footY)
    ctx.lineTo(footX + off, footY + 3)
    ctx.strokeStyle = BIRD.feet
    ctx.lineWidth = 2.6
    ctx.stroke()
  }
  ctx.restore()
}

function drawBirdCrest(ctx: CanvasRenderingContext2D): void {
  const feathers: [number, number, number, number, number, number][] = [
    [-4, -162, -9, -180, -13, -190],
    [6, -166, 3, -186, 5, -198],
    [15, -162, 22, -180, 26, -189]
  ]
  for (const [x0, y0, cx, cy, x1, y1] of feathers) {
    ctx.beginPath()
    ctx.moveTo(x0 - 4.5, y0)
    ctx.quadraticCurveTo(cx - 4, cy, x1, y1)
    ctx.quadraticCurveTo(cx + 4, cy, x0 + 4.5, y0)
    ctx.closePath()
    const g = ctx.createLinearGradient(x0, y0, x1, y1)
    g.addColorStop(0, BIRD.body)
    g.addColorStop(1, BIRD.bodyLight)
    ctx.fillStyle = g
    ctx.fill()
    ctx.strokeStyle = BIRD.outline
    ctx.lineWidth = 2.1
    ctx.lineJoin = 'round'
    ctx.stroke()
  }
}

function drawBirdWing(ctx: CanvasRenderingContext2D, flap: number): void {
  ctx.save()
  ctx.translate(-16, -70)
  ctx.rotate(0.34 + flap)
  ctx.beginPath()
  ctx.ellipse(0, 0, 16, 30, 0, 0, Math.PI * 2)
  const g = ctx.createLinearGradient(-10, -26, 10, 26)
  g.addColorStop(0, BIRD.wing)
  g.addColorStop(1, BIRD.wingDeep)
  ctx.fillStyle = g
  ctx.fill()
  ctx.strokeStyle = BIRD.outline
  ctx.lineWidth = 2.3
  ctx.stroke()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)'
  ctx.lineWidth = 1.4
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-3, -16)
  ctx.quadraticCurveTo(6, -4, 2, 15)
  ctx.moveTo(-8, -8)
  ctx.quadraticCurveTo(1, 3, -2, 17)
  ctx.stroke()
  ctx.restore()
}

function drawBirdBeak(ctx: CanvasRenderingContext2D, mouth: MouthMode): void {
  const open = mouth === 'open' ? 1 : mouth === 'happy' ? 0.58 : mouth === 'annoyed' ? 0.12 : 0.16
  ctx.save()
  ctx.translate(34, -130)
  ctx.lineJoin = 'round'
  ctx.save()
  ctx.rotate(open * 0.42)
  ctx.beginPath()
  ctx.moveTo(-4, 1)
  ctx.lineTo(14, 4)
  ctx.lineTo(-2, 12)
  ctx.closePath()
  ctx.fillStyle = BIRD.beakDeep
  ctx.fill()
  ctx.strokeStyle = BIRD.outline
  ctx.lineWidth = 1.9
  ctx.stroke()
  ctx.restore()

  ctx.beginPath()
  ctx.moveTo(-2, -8)
  ctx.quadraticCurveTo(10, -8, 22, -1)
  ctx.quadraticCurveTo(8, 4, -2, 4)
  ctx.closePath()
  const g = ctx.createLinearGradient(-2, -8, 20, 2)
  g.addColorStop(0, '#ffd066')
  g.addColorStop(1, BIRD.beak)
  ctx.fillStyle = g
  ctx.fill()
  ctx.strokeStyle = BIRD.outline
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(2, -4)
  ctx.quadraticCurveTo(10, -4, 16, -1)
  ctx.strokeStyle = 'rgba(255, 247, 210, 0.55)'
  ctx.lineWidth = 1.2
  ctx.lineCap = 'round'
  ctx.stroke()
  ctx.restore()
}

function drawBirdSleeping(ctx: CanvasRenderingContext2D, o: DrawPetOpts): void {
  ctx.save()
  ctx.translate(o.x, o.baselineY)
  ctx.scale(o.dir >= 0 ? PET_SCALE : -PET_SCALE, PET_SCALE)
  drawShadow(ctx, 0, 0, 1.08, 0.32)

  const breath = Math.sin(o.t * 1.5)
  ctx.translate(0, -Math.abs(breath) * 0.6)

  drawBirdTail(ctx, -34, -33, -0.45, 0, 0.78)

  ctx.beginPath()
  ctx.ellipse(-2, -29, 50, 30, 0, 0, Math.PI * 2)
  const bg = ctx.createLinearGradient(-34, -58, 28, -2)
  bg.addColorStop(0, BIRD.bodyLight)
  bg.addColorStop(0.5, BIRD.body)
  bg.addColorStop(1, BIRD.bodyDeep)
  ctx.fillStyle = bg
  ctx.fill()

  ctx.save()
  ctx.beginPath()
  ctx.ellipse(-2, -29, 50, 30, 0, 0, Math.PI * 2)
  ctx.clip()
  ctx.beginPath()
  ctx.ellipse(18, -22, 28, 21, 0.08, 0, Math.PI * 2)
  const belly = ctx.createLinearGradient(0, -44, 22, -2)
  belly.addColorStop(0, BIRD.belly)
  belly.addColorStop(1, BIRD.bellyDeep)
  ctx.fillStyle = belly
  ctx.fill()
  ctx.restore()

  ctx.beginPath()
  ctx.ellipse(-2, -29, 50, 30, 0, 0, Math.PI * 2)
  ctx.strokeStyle = BIRD.outline
  ctx.lineWidth = 2.4
  ctx.lineJoin = 'round'
  ctx.stroke()

  ctx.save()
  ctx.translate(-15, -30)
  ctx.rotate(0.12)
  ctx.beginPath()
  ctx.ellipse(0, 0, 17, 25, 0, 0, Math.PI * 2)
  const wg = ctx.createLinearGradient(-10, -22, 10, 22)
  wg.addColorStop(0, BIRD.wing)
  wg.addColorStop(1, BIRD.wingDeep)
  ctx.fillStyle = wg
  ctx.fill()
  ctx.strokeStyle = BIRD.outline
  ctx.lineWidth = 2.2
  ctx.stroke()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)'
  ctx.lineWidth = 1.3
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-3, -14)
  ctx.quadraticCurveTo(5, 0, 1, 13)
  ctx.stroke()
  ctx.restore()

  ctx.save()
  ctx.translate(21, -57)
  ctx.rotate(0.12 + breath * 0.012)
  const crest: [number, number, number][] = [
    [-7, -11, -8],
    [0, -17, 0],
    [7, -12, 9]
  ]
  for (const [bx, ty, tx] of crest) {
    ctx.beginPath()
    ctx.moveTo(bx - 4, 2)
    ctx.quadraticCurveTo(bx - 4, ty * 0.7, tx, ty)
    ctx.quadraticCurveTo(bx + 4, ty * 0.7, bx + 4, 2)
    ctx.closePath()
    ctx.fillStyle = BIRD.bodyLight
    ctx.fill()
    ctx.strokeStyle = BIRD.outline
    ctx.lineWidth = 1.9
    ctx.stroke()
  }
  ctx.restore()

  ctx.save()
  ctx.translate(27, -38 + breath * 0.35)
  ctx.beginPath()
  ctx.arc(0, 0, 23, 0, Math.PI * 2)
  const hg = ctx.createLinearGradient(-18, -20, 16, 20)
  hg.addColorStop(0, BIRD.bodyLight)
  hg.addColorStop(0.5, BIRD.body)
  hg.addColorStop(1, BIRD.bodyDeep)
  ctx.fillStyle = hg
  ctx.fill()
  ctx.strokeStyle = BIRD.outline
  ctx.lineWidth = 2.3
  ctx.stroke()

  ctx.beginPath()
  ctx.arc(4, 7, 12, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(247, 143, 157, 0.2)'
  ctx.fill()

  ctx.beginPath()
  ctx.moveTo(-6, -1)
  ctx.quadraticCurveTo(1, 4, 8, -1)
  ctx.strokeStyle = BIRD.outline
  ctx.lineWidth = 2.5
  ctx.lineCap = 'round'
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(8, -1)
  ctx.lineTo(11, -3)
  ctx.strokeStyle = 'rgba(47, 42, 51, 0.65)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(16, 1)
  ctx.lineTo(29, 4)
  ctx.lineTo(17, 11)
  ctx.closePath()
  ctx.fillStyle = BIRD.beak
  ctx.fill()
  ctx.strokeStyle = BIRD.outline
  ctx.lineWidth = 1.8
  ctx.stroke()
  ctx.restore()

  for (let i = 0; i < 3; i++) {
    const phase = (o.t * 0.28 + i / 3) % 1
    const zx = 54 + phase * 22
    const zy = -74 - phase * 38
    const size = Math.round(13 + phase * 9)
    ctx.globalAlpha = (1 - phase) * 0.82
    ctx.fillStyle = '#f1f5f9'
    ctx.font = `700 ${size}px "Segoe UI", system-ui, sans-serif`
    ctx.fillText('z', zx, zy)
  }
  ctx.globalAlpha = 1
  ctx.restore()
}

function drawBird(ctx: CanvasRenderingContext2D, o: DrawPetOpts): void {
  const reaction = o.reaction ?? 'none'
  const elapsed = Math.max(0, o.reactionElapsed ?? 0)
  if (o.state === 'sleep' && reaction === 'none') {
    drawBirdSleeping(ctx, o)
    return
  }

  const lookX = clamp(o.lookX ?? 0, -1, 1)
  const lookY = clamp(o.lookY ?? 0, -1, 1)
  const face = resolveFace(o, reaction, elapsed)
  const thinkLook = reaction === 'none' && o.state === 'think'

  let bob = 0
  let jump = 0
  let lift = 0
  let tilt = 0
  let squash = 0

  if (reaction === 'pet') {
    bob = 0.4 + Math.sin(o.t * 7.8) * 0.45
    tilt = 0.025
  } else if (reaction === 'tail') {
    jump = elapsed < 0.42 ? Math.sin((elapsed / 0.42) * Math.PI) * 11 : 0
    tilt = -0.06 * Math.exp(-elapsed * 4) * Math.cos(elapsed * 18)
  } else if (reaction === 'pickup') {
    lift = 8
    tilt = Math.sin(o.t * 2.5) * 0.04
  } else if (reaction === 'drop') {
    squash = 0.075 * Math.exp(-elapsed * 7) * Math.cos(elapsed * 22)
    lift = Math.max(0, Math.exp(-elapsed * 12) * 2)
  } else if (o.state === 'celebrate') {
    jump = Math.abs(Math.sin(o.t * 7.2)) * 16
    tilt = Math.sin(o.t * 7.2) * 0.03
  } else if (o.state === 'walk') {
    bob = Math.abs(Math.sin(o.t * 9.5)) * 3.2
    tilt = Math.sin(o.t * 9.5) * 0.016
  } else if (o.state === 'think') {
    bob = 0.6 + Math.sin(o.t * 2) * 0.5
    tilt = Math.sin(o.t * 1.6) * 0.04 - 0.03
  } else {
    bob = 0.7 + Math.sin(o.t * 2.1) * 0.8
  }

  const shadowLift = jump + (reaction === 'pickup' ? 11 : 0)
  const shadowScale = 1 - Math.min(0.28, shadowLift / 55) + (reaction === 'drop' ? squash * 2.2 : 0)
  const shadowAlpha = 0.34 - Math.min(0.16, shadowLift / 110)

  ctx.save()
  ctx.translate(o.x, o.baselineY)
  ctx.scale(o.dir >= 0 ? PET_SCALE : -PET_SCALE, PET_SCALE)
  drawShadow(ctx, 0, 0, shadowScale, shadowAlpha)
  ctx.translate(0, -bob - jump - lift)
  if (tilt !== 0) {
    ctx.translate(0, -78)
    ctx.rotate(tilt)
    ctx.translate(0, 78)
  }
  if (squash !== 0) ctx.scale(1 + squash, 1 - squash)

  let tailSway = Math.sin(o.t * 2.2) * 0.25 + lookX * 0.16
  let tailFlick = (o.tailTwitch ?? 0) * Math.sin(o.t * 38) * 0.34
  if (o.state === 'walk' && reaction === 'none') {
    tailSway = Math.sin(o.t * 6.5) * 0.55 + lookX * 0.12
  } else if (reaction === 'tail') {
    tailFlick += Math.sin(elapsed * 27) * Math.exp(-elapsed * 4.1) * 1.2 + (elapsed < 0.55 ? 0.35 : 0)
  } else if (reaction === 'pet') {
    tailSway = Math.sin(o.t * 7) * 0.5 + 0.2
  } else if (reaction === 'pickup') {
    tailSway = Math.sin(o.t * 3.4) * 0.65
  } else if (o.state === 'celebrate' && reaction === 'none') {
    tailSway = Math.sin(o.t * 10) * 0.75
  } else if (o.state === 'think' && reaction === 'none') {
    tailSway = Math.sin(o.t * 1.6) * 0.16
  }

  const walking = o.state === 'walk' && reaction === 'none'
  const stride = walking ? Math.sin(o.t * 9.5) : 0
  let leftLift = 0
  let rightLift = 0
  let leftX = -8
  let rightX = 15
  if (walking) {
    leftX = -8 + stride * 3.2
    rightX = 15 - stride * 3.2
    leftLift = Math.max(0, stride) * 4.6
    rightLift = Math.max(0, -stride) * 4.6
  } else if (reaction === 'pickup') {
    const sway = Math.sin(o.t * 5.2)
    leftX = -8 + sway * 1.6
    rightX = 15 - sway * 1.6
    leftLift = 4.5 + sway * 1.2
    rightLift = 4.5 - sway * 1.2
  } else if (reaction === 'tail' && elapsed < 0.6) {
    const brace = Math.max(0, Math.sin((elapsed / 0.3) * Math.PI)) * 2.2
    leftLift = brace
    rightLift = brace
  }

  drawBirdTail(ctx, -28, -68, tailSway, tailFlick)
  drawBirdLeg(ctx, -8, leftX, leftLift)
  drawBirdLeg(ctx, 14, rightX, rightLift)

  birdBodyPath(ctx)
  const bg = ctx.createLinearGradient(-34, -114, 30, -18)
  bg.addColorStop(0, BIRD.bodyLight)
  bg.addColorStop(0.48, BIRD.body)
  bg.addColorStop(1, BIRD.bodyDeep)
  ctx.fillStyle = bg
  ctx.fill()

  ctx.save()
  birdBodyPath(ctx)
  ctx.clip()
  ctx.beginPath()
  ctx.ellipse(13, -60, 27, 38, 0.02, 0, Math.PI * 2)
  const belly = ctx.createLinearGradient(0, -92, 22, -24)
  belly.addColorStop(0, BIRD.belly)
  belly.addColorStop(1, BIRD.bellyDeep)
  ctx.fillStyle = belly
  ctx.fill()
  ctx.strokeStyle = 'rgba(180, 142, 81, 0.18)'
  ctx.lineWidth = 1.2
  for (let i = 0; i < 3; i++) {
    ctx.beginPath()
    ctx.arc(8 + (i % 2) * 13, -69 + i * 11, 6, 0.15, Math.PI - 0.15)
    ctx.stroke()
  }
  ctx.restore()

  birdBodyPath(ctx)
  ctx.strokeStyle = BIRD.outline
  ctx.lineWidth = 2.4
  ctx.lineJoin = 'round'
  ctx.stroke()

  let wingFlap = 0
  if (walking) wingFlap = Math.sin(o.t * 9.5) * 0.12
  else if (reaction === 'pet') wingFlap = Math.sin(o.t * 7) * 0.16
  else if (reaction === 'pickup') wingFlap = -0.2 + Math.sin(o.t * 8) * 0.18
  else if (o.state === 'celebrate' && reaction === 'none') wingFlap = Math.sin(o.t * 12) * 0.3
  drawBirdWing(ctx, wingFlap)

  let headTilt = Math.sin(o.t * 1.2) * 0.018 + lookX * 0.025
  if (o.state === 'walk' && reaction === 'none') {
    headTilt = Math.sin(o.t * 9.5) * 0.02 + lookX * 0.02
  } else if (o.state === 'think' && reaction === 'none') {
    headTilt = -0.06 + Math.sin(o.t * 1.5) * 0.05
  } else if (o.state === 'celebrate' && reaction === 'none') {
    headTilt = Math.sin(o.t * 7.2) * 0.05
  } else if (reaction === 'tail') {
    headTilt = -0.05 + Math.sin(elapsed * 19) * 0.025
  } else if (reaction === 'pickup') {
    headTilt = -0.055 + Math.sin(o.t * 2.5) * 0.035
  } else if (reaction === 'pet') {
    headTilt = 0.06 + Math.sin(o.t * 3) * 0.03
  } else if (reaction === 'drop') {
    headTilt = 0.04 * Math.exp(-elapsed * 7) * Math.cos(elapsed * 20)
  }

  const eyeLookX = thinkLook ? 0.55 : lookX
  const eyeLookY = thinkLook ? -0.7 : lookY

  ctx.save()
  ctx.translate(8, -114)
  ctx.rotate(headTilt)
  ctx.translate(-8, 114)

  drawBirdCrest(ctx)

  ctx.beginPath()
  ctx.arc(8, -136, 36, 0, Math.PI * 2)
  const hg = ctx.createLinearGradient(-16, -166, 28, -102)
  hg.addColorStop(0, BIRD.bodyLight)
  hg.addColorStop(0.48, BIRD.body)
  hg.addColorStop(1, BIRD.bodyDeep)
  ctx.fillStyle = hg
  ctx.fill()

  ctx.save()
  ctx.beginPath()
  ctx.arc(8, -136, 36, 0, Math.PI * 2)
  ctx.clip()
  ctx.beginPath()
  ctx.ellipse(17, -118, 24, 16, 0.08, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(255, 247, 226, 0.58)'
  ctx.fill()
  const blushAlpha = 0.22 + face.blush * 0.4
  for (const bx of [-15, 29]) {
    const bg2 = ctx.createRadialGradient(bx, -127, 1, bx, -127, 14)
    bg2.addColorStop(0, `rgba(247, 124, 137, ${blushAlpha})`)
    bg2.addColorStop(1, 'rgba(247, 124, 137, 0)')
    ctx.fillStyle = bg2
    ctx.fillRect(bx - 15, -142, 30, 30)
  }
  ctx.restore()

  ctx.beginPath()
  ctx.arc(8, -136, 36, 0, Math.PI * 2)
  ctx.strokeStyle = BIRD.outline
  ctx.lineWidth = 2.4
  ctx.lineJoin = 'round'
  ctx.stroke()

  ctx.beginPath()
  ctx.ellipse(-4, -151, 15, 6, -0.36, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)'
  ctx.fill()

  drawBirdBeak(ctx, face.mouth)
  drawEye(ctx, -6, -139, -1, face.expr, eyeLookX, eyeLookY)
  drawEye(ctx, 21, -138, 1, face.expr, eyeLookX, eyeLookY)
  ctx.restore()

  drawEffects(ctx, o, reaction, elapsed)
  ctx.restore()
}

function distanceToSegment(px: number, py: number, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lenSq = dx * dx + dy * dy
  if (lenSq === 0) return Math.hypot(px - a.x, py - a.y)
  const t = clamp(((px - a.x) * dx + (py - a.y) * dy) / lenSq, 0, 1)
  const x = a.x + dx * t
  const y = a.y + dy * t
  return Math.hypot(px - x, py - y)
}

function inEllipse(px: number, py: number, cx: number, cy: number, rx: number, ry: number): boolean {
  const nx = (px - cx) / rx
  const ny = (py - cy) / ry
  return nx * nx + ny * ny <= 1
}

export function hitTestPet(
  lx: number,
  ly: number,
  sleeping = false,
  species: PetSpecies = 'cat'
): PetHit {
  if (sleeping) {
    if (species === 'bird') {
      if (distanceToSegment(lx, ly, { x: -34, y: -33 }, { x: -92, y: -37 }) <= 20) return 'tail'
      if (inEllipse(lx, ly, 22, -63, 20, 15)) return 'ear'
      if (inEllipse(lx, ly, 27, -38, 26, 25)) return 'head'
      if (inEllipse(lx, ly, -2, -29, 51, 31)) return 'body'
      return 'none'
    }

    if (species === 'bunny') {
      if (inEllipse(lx, ly, 31, -7, 18, 11)) return 'tail'
      if (
        inEllipse(lx, ly, 35, -85, 18, 38) ||
        inEllipse(lx, ly, 64, -84, 18, 38) ||
        inEllipse(lx, ly, 10, -72, 20, 18) ||
        inEllipse(lx, ly, 56, -67, 16, 18)
      ) {
        return 'ear'
      }
      if (inEllipse(lx, ly, 34, -36, 47, 42)) return 'head'
      if (inEllipse(lx, ly, -16, -27, 55, 31)) return 'body'
      return 'none'
    }

    const wrappedTail: Point[] = []
    for (let i = 0; i <= 18; i++) {
      wrappedTail.push(
        cubicPoint(
          { x: -62, y: -17 },
          { x: -48, y: 2 },
          { x: -8, y: 8 },
          { x: 22, y: -4 },
          i / 18
        )
      )
    }
    for (let i = 1; i < wrappedTail.length; i++) {
      if (distanceToSegment(lx, ly, wrappedTail[i - 1], wrappedTail[i]) <= 14) return 'tail'
    }
    if (inEllipse(lx, ly, 10, -72, 20, 18) || inEllipse(lx, ly, 56, -67, 16, 18)) return 'ear'
    if (inEllipse(lx, ly, 34, -36, 47, 42)) return 'head'
    if (inEllipse(lx, ly, -16, -27, 55, 31)) return 'body'
    return 'none'
  }

  if (species === 'bird') {
    if (distanceToSegment(lx, ly, { x: -34, y: -68 }, { x: -94, y: -68 }) <= 22) return 'tail'
    if (lx >= -26 && lx <= 35 && ly >= -25 && ly <= 12) return 'legs'
    if (inEllipse(lx, ly, 8, -176, 22, 18)) return 'ear'
    if (inEllipse(lx, ly, 8, -136, 40, 39)) return 'head'
    if (inEllipse(lx, ly, 0, -62, 48, 58)) return 'body'
    return 'none'
  }

  if (species === 'bunny') {
    if (inEllipse(lx, ly, -48, -43, 20, 19)) return 'tail'
    if (inEllipse(lx, ly, -8, -177, 14, 42) || inEllipse(lx, ly, 26, -177, 14, 42)) {
      return 'ear'
    }
    if (lx >= -52 && lx <= 42 && ly >= -38 && ly <= 12) return 'legs'
    if (inEllipse(lx, ly, 7, -124, 48, 42)) return 'head'
    if (inEllipse(lx, ly, -2, -52, 55, 60)) return 'body'
    return 'none'
  }

  const tail = tailCenterline(0, 0, 0)
  for (let i = 3; i < tail.length; i++) {
    if (distanceToSegment(lx, ly, tail[i - 1], tail[i]) <= 19) return 'tail'
  }
  if (species === 'dog') {
    if (inEllipse(lx, ly, -40, -124, 16, 34) || inEllipse(lx, ly, 50, -124, 16, 34)) {
      return 'ear'
    }
  } else if (inEllipse(lx, ly, -25, -162, 19, 22) || inEllipse(lx, ly, 36, -163, 19, 22)) {
    return 'ear'
  }
  if (lx >= -52 && lx <= 42 && ly >= -38 && ly <= 12) return 'legs'
  if (inEllipse(lx, ly, 7, -124, 48, 42)) return 'head'
  if (inEllipse(lx, ly, -2, -52, 55, 60)) return 'body'
  return 'none'
}
