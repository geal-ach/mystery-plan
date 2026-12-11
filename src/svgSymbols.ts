/**
 * 기호 폴더(/symbols)의 SVG 파일을 라이브러리 물건과 설계도로 읽는다.
 * 파일 하나가 기호 하나이고, 같은 이름의 JSON 파일이 이름·분류 같은 메타를 준다.
 * 규칙은 기획서의 "SVG 기호 파일 규칙" 절에 있다.
 *
 * SVG는 그림으로 붙이지 않고 코드 기호와 같은 부품(SymbolPart)으로 바꾼다.
 * 그래서 화면·미리보기·썸네일·내보내기 테마·선 두께·색 고르기가 코드 기호와 똑같이 듣는다.
 */
import type { SymbolPart } from './symbols'
import { COLORS } from './theme'

const SVG_FILES = import.meta.glob<string>('/symbols/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
})
const META_FILES = import.meta.glob<unknown>('/symbols/*.json', {
  import: 'default',
  eager: true,
})

/** 파일에서 읽은 기호 하나. 크기는 방향 0일 때의 도면 px이다. */
export interface SvgSymbol {
  id: `svg:${string}`
  name: string
  category: string
  width: number
  height: number
  flippable: boolean
  area: boolean
  parts: SymbolPart[]
}

/** 파일 이름(확장자 뺀 것)에 쓸 수 있는 글자 */
const STEM = /^[a-z0-9_-]+$/

export const SVG_ID_PREFIX = 'svg:'

/** 저장된 종류 ID가 SVG 기호의 꼴인지. 파일이 없어도 꼴만 맞으면 참이다. */
export const isSvgId = (value: string): value is `svg:${string}` =>
  value.startsWith(SVG_ID_PREFIX) && STEM.test(value.slice(SVG_ID_PREFIX.length))

const warn = (file: string, message: string) =>
  console.warn(`[기호] ${file}: ${message}`)

// ─── 행렬 ────────────────────────────────────────────────────────────

/** [a, b, c, d, e, f]: x' = a·x + c·y + e, y' = b·x + d·y + f */
type Matrix = [number, number, number, number, number, number]

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0]

const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
]

const apply = (m: Matrix, x: number, y: number): [number, number] => [
  m[0] * x + m[2] * y + m[4],
  m[1] * x + m[3] * y + m[5],
]

/** 행렬이 넓이를 늘리는 배율의 제곱근. 선 굵기와 점선 간격에 곱한다. */
const lengthScale = (m: Matrix) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]))

/** 돌리거나 기울이지 않는 행렬인지 */
const isAxisAligned = (m: Matrix) =>
  Math.abs(m[1]) < 1e-9 && Math.abs(m[2]) < 1e-9

const NUMBER = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g

const numbers = (text: string | null | undefined) =>
  (text?.match(NUMBER) ?? []).map(Number)

function parseTransform(text: string | null): Matrix {
  let m = IDENTITY
  if (!text) return m
  for (const [, name, args] of text.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const v = numbers(args)
    let t: Matrix = IDENTITY
    if (name === 'matrix' && v.length === 6) {
      t = v as Matrix
    } else if (name === 'translate') {
      t = [1, 0, 0, 1, v[0] ?? 0, v[1] ?? 0]
    } else if (name === 'scale') {
      t = [v[0] ?? 1, 0, 0, v[1] ?? v[0] ?? 1, 0, 0]
    } else if (name === 'rotate') {
      const a = ((v[0] ?? 0) * Math.PI) / 180
      const [cx, cy] = [v[1] ?? 0, v[2] ?? 0]
      const cos = Math.cos(a)
      const sin = Math.sin(a)
      t = [cos, sin, -sin, cos, cx - cos * cx + sin * cy, cy - sin * cx - cos * cy]
    } else if (name === 'skewX') {
      t = [1, 0, Math.tan(((v[0] ?? 0) * Math.PI) / 180), 1, 0, 0]
    } else if (name === 'skewY') {
      t = [1, Math.tan(((v[0] ?? 0) * Math.PI) / 180), 0, 1, 0, 0]
    }
    m = multiply(m, t)
  }
  return m
}

// ─── 경로 ────────────────────────────────────────────────────────────

/** 절대 좌표의 M, L, C, Q, Z만 쓰는 경로 마디 */
type Segment = { command: 'M' | 'L' | 'C' | 'Q' | 'Z'; points: number[] }

/** 타원 호를 90도 이하 조각의 3차 곡선(제어점 둘과 끝점)으로 나눈다. */
function arcToCubics(
  x1: number,
  y1: number,
  rxIn: number,
  ryIn: number,
  degree: number,
  large: boolean,
  sweep: boolean,
  x2: number,
  y2: number,
): number[][] {
  let rx = Math.abs(rxIn)
  let ry = Math.abs(ryIn)
  if (!rx || !ry) return [[x1, y1, x2, y2, x2, y2]]
  const phi = (degree * Math.PI) / 180
  const cos = Math.cos(phi)
  const sin = Math.sin(phi)
  const dx = (x1 - x2) / 2
  const dy = (y1 - y2) / 2
  const xp = cos * dx + sin * dy
  const yp = -sin * dx + cos * dy
  const lambda = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry)
  if (lambda > 1) {
    rx *= Math.sqrt(lambda)
    ry *= Math.sqrt(lambda)
  }
  const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp
  const den = rx * rx * yp * yp + ry * ry * xp * xp
  const coef = (large !== sweep ? 1 : -1) * Math.sqrt(Math.max(0, num / den))
  const cxp = (coef * rx * yp) / ry
  const cyp = (-coef * ry * xp) / rx
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2
  const cy = sin * cxp + cos * cyp + (y1 + y2) / 2
  const angle = (ux: number, uy: number, vx: number, vy: number) =>
    Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  const ux = (xp - cxp) / rx
  const uy = (yp - cyp) / ry
  const start = angle(1, 0, ux, uy)
  let sweepAngle = angle(ux, uy, (-xp - cxp) / rx, (-yp - cyp) / ry)
  if (!sweep && sweepAngle > 0) sweepAngle -= 2 * Math.PI
  if (sweep && sweepAngle < 0) sweepAngle += 2 * Math.PI
  const count = Math.max(1, Math.ceil(Math.abs(sweepAngle) / (Math.PI / 2) - 1e-9))
  const delta = sweepAngle / count
  const k = (4 / 3) * Math.tan(delta / 4)
  const point = (a: number) => [
    cx + rx * Math.cos(a) * cos - ry * Math.sin(a) * sin,
    cy + rx * Math.cos(a) * sin + ry * Math.sin(a) * cos,
  ]
  const tangent = (a: number) => [
    -rx * Math.sin(a) * cos - ry * Math.cos(a) * sin,
    -rx * Math.sin(a) * sin + ry * Math.cos(a) * cos,
  ]
  const curves: number[][] = []
  for (let i = 0; i < count; i++) {
    const a1 = start + i * delta
    const a2 = a1 + delta
    const [p1x, p1y] = point(a1)
    const [t1x, t1y] = tangent(a1)
    const [p2x, p2y] = i === count - 1 ? [x2, y2] : point(a2)
    const [t2x, t2y] = tangent(a2)
    curves.push([
      p1x + k * t1x,
      p1y + k * t1y,
      p2x - k * t2x,
      p2y - k * t2y,
      p2x,
      p2y,
    ])
  }
  return curves
}

/** SVG 경로 문자열을 절대 좌표의 M, L, C, Q, Z 마디로 푼다. 틀리면 예외를 던진다. */
function parsePath(d: string): Segment[] {
  const out: Segment[] = []
  const number = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y
  let i = 0
  const skip = () => {
    while (i < d.length && /[\s,]/.test(d[i])) i++
  }
  const read = () => {
    skip()
    number.lastIndex = i
    const match = number.exec(d)
    if (!match) throw new Error(`경로의 ${i}번째 글자를 읽을 수 없다`)
    i = number.lastIndex
    return Number(match[0])
  }
  // 호의 큰 호·방향 표시는 띄어 쓰지 않고 붙여 쓰기도 한다.
  const flag = () => {
    skip()
    const c = d[i++]
    if (c !== '0' && c !== '1') throw new Error('호의 표시가 0이나 1이 아니다')
    return c === '1'
  }

  let x = 0
  let y = 0
  let startX = 0
  let startY = 0
  /** S·T가 되비출 직전 제어점 */
  let lastCubic: [number, number] | null = null
  let lastQuad: [number, number] | null = null
  let command = ''

  while (true) {
    skip()
    if (i >= d.length) break
    if (/[a-zA-Z]/.test(d[i])) {
      command = d[i++]
    } else if (!command) {
      throw new Error('경로가 명령으로 시작하지 않는다')
    }
    const relative = command === command.toLowerCase()
    const ox = relative ? x : 0
    const oy = relative ? y : 0
    const upper = command.toUpperCase()
    let cubic: [number, number] | null = null
    let quad: [number, number] | null = null

    if (upper === 'Z') {
      out.push({ command: 'Z', points: [] })
      x = startX
      y = startY
      command = ''
    } else if (upper === 'M') {
      x = startX = read() + ox
      y = startY = read() + oy
      out.push({ command: 'M', points: [x, y] })
      // 이어지는 좌표 쌍은 선분이다.
      command = relative ? 'l' : 'L'
    } else if (upper === 'L') {
      x = read() + ox
      y = read() + oy
      out.push({ command: 'L', points: [x, y] })
    } else if (upper === 'H') {
      x = read() + ox
      out.push({ command: 'L', points: [x, y] })
    } else if (upper === 'V') {
      y = read() + oy
      out.push({ command: 'L', points: [x, y] })
    } else if (upper === 'C' || upper === 'S') {
      let c1x: number
      let c1y: number
      if (upper === 'C') {
        c1x = read() + ox
        c1y = read() + oy
      } else {
        ;[c1x, c1y] = lastCubic ? [2 * x - lastCubic[0], 2 * y - lastCubic[1]] : [x, y]
      }
      const c2x = read() + ox
      const c2y = read() + oy
      x = read() + ox
      y = read() + oy
      out.push({ command: 'C', points: [c1x, c1y, c2x, c2y, x, y] })
      cubic = [c2x, c2y]
    } else if (upper === 'Q' || upper === 'T') {
      let cx: number
      let cy: number
      if (upper === 'Q') {
        cx = read() + ox
        cy = read() + oy
      } else {
        ;[cx, cy] = lastQuad ? [2 * x - lastQuad[0], 2 * y - lastQuad[1]] : [x, y]
      }
      x = read() + ox
      y = read() + oy
      out.push({ command: 'Q', points: [cx, cy, x, y] })
      quad = [cx, cy]
    } else if (upper === 'A') {
      const rx = read()
      const ry = read()
      const degree = read()
      const large = flag()
      const sweep = flag()
      const nx = read() + ox
      const ny = read() + oy
      for (const points of arcToCubics(x, y, rx, ry, degree, large, sweep, nx, ny)) {
        out.push({ command: 'C', points })
      }
      x = nx
      y = ny
    } else {
      throw new Error(`알 수 없는 경로 명령 ${command}`)
    }
    lastCubic = cubic
    lastQuad = quad
  }
  return out
}

/** 소수 셋째 자리까지, 지수 표기 없이. 설계도 경로는 숫자를 x, y 차례로만 읽는다. */
const format = (v: number) => {
  const rounded = Math.round(v * 1000) / 1000
  return String(Object.is(rounded, -0) ? 0 : rounded)
}

function serialize(segments: Segment[], m: Matrix): string {
  return segments
    .map(({ command, points }) => {
      const coords: string[] = []
      for (let i = 0; i < points.length; i += 2) {
        const [px, py] = apply(m, points[i], points[i + 1])
        coords.push(format(px), format(py))
      }
      return [command, ...coords].join(' ')
    })
    .join(' ')
}

// ─── 모양새 ───────────────────────────────────────────────────────────

interface Style {
  fill: string | null
  stroke: string | null
  strokeWidth: number
  dash: number[] | null
  cap: string
  fillRule: string
  fillOpacity: number
  strokeOpacity: number
}

/** SVG 기본값. 채움은 검정, 선은 없다. */
const DEFAULT_STYLE: Style = {
  fill: '#000000',
  stroke: null,
  strokeWidth: 1,
  dash: null,
  cap: 'butt',
  fillRule: 'nonzero',
  fillOpacity: 1,
  strokeOpacity: 1,
}

const NAMED: Record<string, string> = {
  black: '#000000',
  white: '#FFFFFF',
  currentcolor: '#000000',
}

/** 색을 #RRGGBB로 맞춘다. none이면 null, 읽을 수 없으면 그대로 돌려준다. */
function normalizeColor(value: string): string | null {
  const v = value.trim().toLowerCase()
  if (v === 'none' || v === 'transparent' || v.startsWith('url(')) return null
  if (NAMED[v]) return NAMED[v]
  const hex = v.match(/^#([0-9a-f]{3,8})$/)?.[1]
  if (hex) {
    const full =
      hex.length <= 4 ? [...hex].map((c) => c + c).join('') : hex
    if (full.length === 8 && full.slice(6) === '00') return null
    return `#${full.slice(0, 6).toUpperCase()}`
  }
  const rgb = v.match(/^rgba?\(([^)]*)\)$/)?.[1]
  if (rgb) {
    const [r, g, b, a = 1] = numbers(rgb)
    if (a === 0) return null
    return `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('').toUpperCase()}`
  }
  return value.trim()
}

/** style 속성의 선언과 표현 속성을 함께 읽는다. 선언이 이긴다. */
function declarations(el: Element) {
  const map = new Map<string, string>()
  for (const declaration of (el.getAttribute('style') ?? '').split(';')) {
    const at = declaration.indexOf(':')
    if (at > 0) {
      map.set(declaration.slice(0, at).trim(), declaration.slice(at + 1).trim())
    }
  }
  return (name: string) => {
    const value = map.get(name) ?? el.getAttribute(name) ?? undefined
    return value === 'inherit' ? undefined : value
  }
}

function readStyle(el: Element, parent: Style): Style {
  const get = declarations(el)
  const style = { ...parent }
  const fill = get('fill')
  if (fill !== undefined) style.fill = normalizeColor(fill)
  const stroke = get('stroke')
  if (stroke !== undefined) style.stroke = normalizeColor(stroke)
  const width = get('stroke-width')
  if (width !== undefined) style.strokeWidth = numbers(width)[0] ?? 1
  const dash = get('stroke-dasharray')
  if (dash !== undefined) {
    const v = numbers(dash)
    style.dash = v.length && v.some((n) => n > 0) ? v : null
  }
  const cap = get('stroke-linecap')
  if (cap !== undefined) style.cap = cap
  const rule = get('fill-rule')
  if (rule !== undefined) style.fillRule = rule
  const fillOpacity = get('fill-opacity')
  if (fillOpacity !== undefined) style.fillOpacity = numbers(fillOpacity)[0] ?? 1
  const strokeOpacity = get('stroke-opacity')
  if (strokeOpacity !== undefined) {
    style.strokeOpacity = numbers(strokeOpacity)[0] ?? 1
  }
  return style
}

/** 안 보이는 요소인지. 투명도 0과 display:none을 본다. */
function isHidden(el: Element) {
  const get = declarations(el)
  return (
    get('display') === 'none' ||
    get('visibility') === 'hidden' ||
    numbers(get('opacity'))[0] === 0
  )
}

/** 부품의 선·채움 값 */
type Look = {
  strokeWidth: number
  fill?: string
  role?: 'trim'
  evenOdd?: boolean
  dashed?: boolean
  dash?: [number, number]
}

/**
 * 부품의 선·채움. 선은 색과 상관없이 선 색으로 그리고, 채움은 검정이면 선 색을 따르는
 * 작은 부품, #F5F5F5면 채우기 색을 받는 회색 면, 흰색이면 흰 면이다.
 */
function paint(style: Style, scale: number): Look | null {
  const stroke = style.stroke && style.strokeOpacity > 0 && style.strokeWidth > 0
  const fill = style.fillOpacity > 0 ? style.fill : null
  if (!stroke && !fill) return null
  const part: Look = {
    strokeWidth: stroke ? style.strokeWidth * scale : 0,
  }
  if (fill) {
    part.fill = fill
    if (fill === COLORS.line) part.role = 'trim'
    if (style.fillRule === 'evenodd') part.evenOdd = true
  }
  if (stroke && style.dash) {
    const [dash, gap = dash] = style.dash
    part.dashed = true
    part.dash = [dash * scale, gap * scale]
  }
  return part
}

// ─── 요소 ────────────────────────────────────────────────────────────

/** 그리지 않는 요소. 정의·잘라내기·가리기는 읽지 않는다. */
const SKIPPED = new Set([
  'defs',
  'clipPath',
  'mask',
  'title',
  'desc',
  'metadata',
  'style',
  'symbol',
  'pattern',
  'linearGradient',
  'radialGradient',
  'marker',
  'filter',
  'namedview',
])

const attr = (el: Element, name: string, fallback = 0) =>
  numbers(el.getAttribute(name))[0] ?? fallback

/** 둥근 모서리 사각형을 경로로 */
function rectPath(x: number, y: number, w: number, h: number, rx: number, ry: number) {
  if (!rx || !ry) return `M ${x} ${y} H ${x + w} V ${y + h} H ${x} Z`
  return [
    `M ${x + rx} ${y} H ${x + w - rx}`,
    `A ${rx} ${ry} 0 0 1 ${x + w} ${y + ry} V ${y + h - ry}`,
    `A ${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h} H ${x + rx}`,
    `A ${rx} ${ry} 0 0 1 ${x} ${y + h - ry} V ${y + ry}`,
    `A ${rx} ${ry} 0 0 1 ${x + rx} ${y} Z`,
  ].join(' ')
}

const ellipsePath = (cx: number, cy: number, rx: number, ry: number) =>
  `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`

interface Context {
  file: string
  /** 파일 좌표를 기호 좌표로 옮기는 행렬. 선 굵기에는 듣지 않는다. */
  root: Matrix
  parts: SymbolPart[]
}

/** 요소 하나를 부품으로 바꾼다. local은 파일 안 변환을 모두 곱한 행렬이다. */
function shapePart(el: Element, local: Matrix, style: Style, ctx: Context) {
  const look = paint(style, lengthScale(local))
  if (!look) return
  const m = multiply(ctx.root, local)
  const tag = el.localName
  const asPath = (d: string) => {
    let segments: Segment[]
    try {
      segments = parsePath(d)
    } catch (error) {
      warn(ctx.file, `${tag} 경로를 읽지 못했다 (${(error as Error).message})`)
      return
    }
    if (!segments.some((s) => s.command !== 'M')) return
    ctx.parts.push({ shape: 'path', d: serialize(segments, m), ...look })
  }

  if (tag === 'path') {
    asPath(el.getAttribute('d') ?? '')
  } else if (tag === 'rect') {
    const x = attr(el, 'x')
    const y = attr(el, 'y')
    const w = attr(el, 'width')
    const h = attr(el, 'height')
    if (w <= 0 || h <= 0) return
    let rx = attr(el, 'rx', NaN)
    let ry = attr(el, 'ry', NaN)
    rx = Math.min(Number.isNaN(rx) ? (Number.isNaN(ry) ? 0 : ry) : rx, w / 2)
    ry = Math.min(Number.isNaN(ry) ? rx : ry, h / 2)
    const uniform = Math.abs(Math.abs(m[0]) - Math.abs(m[3])) < 1e-9
    if (isAxisAligned(m) && (rx === ry || !rx) && (uniform || !rx)) {
      const [x1, y1] = apply(m, x, y)
      const [x2, y2] = apply(m, x + w, y + h)
      ctx.parts.push({
        shape: 'rect',
        x: Math.min(x1, x2),
        y: Math.min(y1, y2),
        width: Math.abs(x2 - x1),
        height: Math.abs(y2 - y1),
        ...(rx ? { radius: rx * Math.abs(m[0]) } : {}),
        ...look,
      })
    } else {
      asPath(rectPath(x, y, w, h, rx, ry))
    }
  } else if (tag === 'circle' || tag === 'ellipse') {
    const cx = attr(el, 'cx')
    const cy = attr(el, 'cy')
    const rx = tag === 'circle' ? attr(el, 'r') : attr(el, 'rx')
    const ry = tag === 'circle' ? rx : attr(el, 'ry')
    if (rx <= 0 || ry <= 0) return
    if (isAxisAligned(m)) {
      const [x, y] = apply(m, cx, cy)
      const radiusX = rx * Math.abs(m[0])
      const radiusY = ry * Math.abs(m[3])
      ctx.parts.push(
        Math.abs(radiusX - radiusY) < 1e-9
          ? { shape: 'circle', x, y, radius: radiusX, ...look }
          : { shape: 'ellipse', x, y, radiusX, radiusY, ...look },
      )
    } else {
      asPath(ellipsePath(cx, cy, rx, ry))
    }
  } else if (tag === 'line') {
    if (!look.strokeWidth) return
    const [x1, y1] = apply(m, attr(el, 'x1'), attr(el, 'y1'))
    const [x2, y2] = apply(m, attr(el, 'x2'), attr(el, 'y2'))
    ctx.parts.push({
      shape: 'line',
      points: [x1, y1, x2, y2],
      ...(style.cap === 'round' ? { cap: 'round' as const } : {}),
      strokeWidth: look.strokeWidth,
      ...(look.dash ? { dashed: true, dash: look.dash } : {}),
    })
  } else if (tag === 'polyline' || tag === 'polygon') {
    const v = numbers(el.getAttribute('points'))
    if (v.length < 4) return
    const pairs: string[] = []
    for (let i = 0; i + 1 < v.length; i += 2) pairs.push(`${v[i]} ${v[i + 1]}`)
    asPath(`M ${pairs.join(' L ')}${tag === 'polygon' ? ' Z' : ''}`)
  }
}

function walk(el: Element, parentMatrix: Matrix, parentStyle: Style, ctx: Context) {
  const tag = el.localName
  if (SKIPPED.has(tag) || isHidden(el)) return
  if (el.hasAttribute('mask')) {
    warn(ctx.file, '가리기(mask)는 읽지 않는다. 피그마에서 선 정렬을 가운데로 두고 내보낸다')
  }
  const style = readStyle(el, parentStyle)
  const local = multiply(parentMatrix, parseTransform(el.getAttribute('transform')))
  if (tag === 'g' || tag === 'a' || tag === 'switch') {
    for (const child of el.children) walk(child, local, style, ctx)
  } else if (
    ['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon'].includes(tag)
  ) {
    shapePart(el, local, style, ctx)
  } else if (tag === 'text' || tag === 'use' || tag === 'image' || tag === 'svg') {
    warn(ctx.file, `${tag} 요소는 읽지 않는다`)
  }
}

/** 캔버스 전체를 덮는, 선 없는 흰 사각형. 피그마 프레임 배경이라 뺀다. */
const isBackground = (part: SymbolPart, width: number, height: number) =>
  part.shape === 'rect' &&
  !part.strokeWidth &&
  part.fill === COLORS.background &&
  Math.abs(part.x) < 0.01 &&
  Math.abs(part.y) < 0.01 &&
  Math.abs(part.width - width) < 0.01 &&
  Math.abs(part.height - height) < 0.01

/**
 * SVG 글을 부품으로 바꾼다. 캔버스(viewBox, 없으면 width·height)가 기호의 크기이고,
 * size를 주면 좌표만 그 크기로 늘린다(선 굵기는 그대로).
 */
export function parseSvg(
  text: string,
  file: string,
  size?: { width?: number; height?: number },
): { width: number; height: number; parts: SymbolPart[] } | null {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml')
  const root = doc.documentElement
  if (root.localName !== 'svg' || doc.querySelector('parsererror')) {
    warn(file, 'SVG로 읽을 수 없다')
    return null
  }
  const box = numbers(root.getAttribute('viewBox'))
  const [vx, vy, vw, vh] =
    box.length === 4 ? box : [0, 0, attr(root, 'width'), attr(root, 'height')]
  if (!(vw > 0 && vh > 0)) {
    warn(file, '캔버스 크기(viewBox나 width·height)가 없다')
    return null
  }
  const width = size?.width ?? vw
  const height = size?.height ?? vh
  const ctx: Context = {
    file,
    root: multiply([width / vw, 0, 0, height / vh, 0, 0], [1, 0, 0, 1, -vx, -vy]),
    parts: [],
  }
  const style = readStyle(root, DEFAULT_STYLE)
  for (const child of root.children) walk(child, IDENTITY, style, ctx)
  const parts = ctx.parts.filter((part) => !isBackground(part, width, height))
  if (!parts.length) {
    warn(file, '그릴 선이나 면이 없다')
    return null
  }
  // 선만 있는 기호도 안쪽을 눌러 고를 수 있게 캔버스 전체를 판정 영역으로 깐다.
  parts.push({ shape: 'rect', x: 0, y: 0, width, height, strokeWidth: 0, hit: true })
  return { width, height, parts }
}

// ─── 메타 ────────────────────────────────────────────────────────────

const isPositive = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0

/** 기호 폴더의 파일을 모두 읽는다. 분류가 categories에 없거나 형식이 틀린 파일은 빼고 경고한다. */
export function readSvgSymbols(categories: readonly string[]): SvgSymbol[] {
  const symbols: SvgSymbol[] = []
  for (const path of Object.keys(SVG_FILES).sort()) {
    const file = path.split('/').pop()!
    const stem = file.slice(0, -'.svg'.length)
    if (!STEM.test(stem)) {
      warn(file, '파일 이름은 영문 소문자·숫자·_·-만 쓴다')
      continue
    }
    const meta = META_FILES[path.replace(/\.svg$/, '.json')]
    if (typeof meta !== 'object' || meta === null) {
      warn(file, `같은 이름의 ${stem}.json이 없다`)
      continue
    }
    const m = meta as Record<string, unknown>
    if (typeof m.name !== 'string' || !m.name.trim()) {
      warn(file, 'name이 없다')
      continue
    }
    if (typeof m.category !== 'string' || !categories.includes(m.category)) {
      warn(file, `category는 ${categories.join('·')} 가운데 하나다`)
      continue
    }
    const drawn = parseSvg(SVG_FILES[path], file, {
      width: isPositive(m.width) ? m.width : undefined,
      height: isPositive(m.height) ? m.height : undefined,
    })
    if (!drawn) continue
    symbols.push({
      id: `${SVG_ID_PREFIX}${stem}`,
      name: m.name.trim(),
      category: m.category,
      width: drawn.width,
      height: drawn.height,
      flippable: m.flippable === true,
      area: m.area === true,
      parts: drawn.parts,
    })
  }
  return symbols
}
