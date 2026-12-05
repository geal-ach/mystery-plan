/**
 * 곡선 소파와 화분 잎의 좌표. path 문자열은 절대 좌표의 M, L, Q, C, Z만
 * 써서, 숫자를 x, y 번갈아 곱하면 크기를 바꿀 수 있다.
 */
import type { Point } from './types'

const text = (value: number) => String(Math.round(value * 10) / 10)
const pair = (p: Point) => `${text(p.x)} ${text(p.y)}`
const along = (points: Point[]) => points.map(pair).join(' L ')

const STEPS = 90

/** 중심 (cx, cy)의 원호. 각도는 도이고 아래쪽이 90이다. */
function arc(cx: number, cy: number, r: number, from: number, to: number) {
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const angle = ((from + ((to - from) * i) / STEPS) * Math.PI) / 180
    return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) }
  })
}

function segment(a: Point, b: Point) {
  return Array.from({ length: STEPS + 1 }, (_, i) => ({
    x: a.x + ((b.x - a.x) * i) / STEPS,
    y: a.y + ((b.y - a.y) * i) / STEPS,
  }))
}

const join = (first: Point[], ...rest: Point[][]) =>
  first.concat(...rest.map((points) => points.slice(1)))

export interface SofaBand {
  /** 바깥 윤곽 */
  outline: string
  /** 등받이 안쪽 선 */
  back: string
  /** 팔걸이와 좌석을 나누는 선 */
  dividers: [number, number, number, number][]
}

const BACK_DEPTH = 18
/** 팔걸이 끝의 바깥·안쪽 모서리 둥글기 */
const END_OUTER = 14
const END_INNER = 5

/**
 * 중심선을 따라 깊이가 일정한 띠 모양의 소파. 등받이는 중심선의 바깥쪽이다.
 * breaks는 좌석을 나누는 자리를 중심선 길이로 준다. 결과는 왼쪽 위가
 * (0, 0)이 되게 옮긴다.
 */
function band(
  center: Point[],
  depth: number,
  breaks: (total: number, arm: number) => number[],
  arm = 20,
): SofaBand {
  const lengths = [0]
  for (let i = 1; i < center.length; i++) {
    const [a, b] = [center[i - 1], center[i]]
    lengths.push(lengths[i - 1] + Math.hypot(b.x - a.x, b.y - a.y))
  }
  const total = lengths[lengths.length - 1]
  const half = depth / 2
  /** 중심선을 d만큼 따라간 자리에서 바깥으로 off만큼 떨어진 점 */
  const at = (d: number, off: number): Point => {
    const on = Math.min(Math.max(d, 0), total)
    let i = lengths.findIndex((length, k) => k > 0 && length >= on)
    if (i < 0) i = lengths.length - 1
    const [a, b] = [center[i - 1], center[i]]
    const t = (on - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1)
    // 꺾이는 자리에서도 부드럽게 앞뒤 점으로 방향을 잡는다.
    const before = center[Math.max(0, i - 2)]
    const after = center[Math.min(center.length - 1, i + 1)]
    const tx = after.x - before.x
    const ty = after.y - before.y
    const n = Math.hypot(tx, ty)
    return {
      x: a.x + (b.x - a.x) * t + (ty / n) * off,
      y: a.y + (b.y - a.y) * t - (tx / n) * off,
    }
  }
  const run = (off: number, from: number, to: number) =>
    Array.from({ length: 161 }, (_, i) =>
      at(from + ((to - from) * i) / 160, off),
    )

  const edge = [...run(half, 0, total), ...run(-half, 0, total)]
  const left = Math.min(...edge.map((p) => p.x))
  const top = Math.min(...edge.map((p) => p.y))
  const move = (p: Point) => ({ x: p.x - left, y: p.y - top })
  const spot = (d: number, off: number) => pair(move(at(d, off)))
  const path = (off: number, from: number, to: number) =>
    along(run(off, from, to).map(move))
  const across = (d: number, off: number): [number, number, number, number] => {
    const a = move(at(d, off))
    const b = move(at(d, -half))
    return [a.x, a.y, b.x, b.y]
  }

  return {
    outline:
      `M ${path(half, END_OUTER, total - END_OUTER)}` +
      ` Q ${spot(total, half)} ${spot(total, half - END_OUTER)}` +
      ` L ${spot(total, -half + END_INNER)}` +
      ` Q ${spot(total, -half)} ${spot(total - END_INNER, -half)}` +
      ` L ${path(-half, total - END_INNER, END_INNER)}` +
      ` Q ${spot(0, -half)} ${spot(0, -half + END_INNER)}` +
      ` L ${spot(0, half - END_OUTER)}` +
      ` Q ${spot(0, half)} ${spot(END_OUTER, half)} Z`,
    back: `M ${path(half - BACK_DEPTH, arm, total - arm)}`,
    dividers: [
      across(arm, half),
      across(total - arm, half),
      ...breaks(total, arm).map((d) => across(d, half - BACK_DEPTH)),
    ],
  }
}

/** 팔걸이 사이를 같은 길이의 좌석 count개로 나눈다. */
const even = (count: number) => (total: number, arm: number) =>
  Array.from(
    { length: count - 1 },
    (_, i) => arm + ((total - 2 * arm) * (i + 1)) / count,
  )

/** 반달: 등과 앞이 반원 */
export const halfMoonSofa = () => band(arc(100, 100, 68, 180, 360), 64, even(3))

/** U자: 세 면이 감싼다. */
export function uSofa() {
  const r = 40
  const center = join(
    segment({ x: 35, y: 185 }, { x: 35, y: 35 + r }),
    arc(35 + r, 35 + r, r, 180, 270),
    segment({ x: 35 + r, y: 35 }, { x: 205 - r, y: 35 }),
    arc(205 - r, 35 + r, r, 270, 360),
    segment({ x: 205, y: 35 + r }, { x: 205, y: 185 }),
  )
  return band(center, 64, () => {
    const leg = 185 - 35 - r
    const corner = (r * Math.PI) / 2
    const top = 170 - 2 * r
    const s2 = leg + corner
    const s3 = s2 + top
    return [leg, s2, (s2 + s3) / 2, s3, s3 + corner]
  })
}

/** 둥근 코너: ㄱ자의 꺾이는 자리가 둥글다. */
export function cornerSofa() {
  const r = 76
  const center = join(
    segment({ x: 35, y: 200 }, { x: 35, y: 35 + r }),
    arc(35 + r, 35 + r, r, 180, 270),
    segment({ x: 35 + r, y: 35 }, { x: 215, y: 35 }),
  )
  return band(center, 70, () => {
    const leg = 200 - 35 - r
    return [leg, leg + (r * Math.PI) / 2]
  })
}

/** 곡선: 완만한 등에 양 끝이 앞으로 말려 든다. */
export function curlSofa() {
  const [big, small, bend, turn] = [330, 50, 9, 112]
  const [cx, cy] = [150, 390]
  const [from, to] = [270 - bend, 270 + bend]
  /** 큰 원호의 끝에 접하는 작은 원의 중심 */
  const end = (theta: number) => {
    const px = cx + big * Math.cos((theta * Math.PI) / 180)
    const py = cy + big * Math.sin((theta * Math.PI) / 180)
    return {
      x: px + ((cx - px) * small) / big,
      y: py + ((cy - py) * small) / big,
    }
  }
  const [l, r] = [end(from), end(to)]
  const center = join(
    arc(l.x, l.y, small, from - turn, from),
    arc(cx, cy, big, from, to),
    arc(r.x, r.y, small, to, to + turn),
  )
  return band(center, 58, even(3), 24)
}

/** (cx, cy)에서 angle 방향으로 뻗는 잎의 윤곽과 잎맥 */
export function leafShape(
  cx: number,
  cy: number,
  angle: number,
  length: number,
  width: number,
) {
  const rad = (angle * Math.PI) / 180
  const ux = Math.cos(rad)
  const uy = Math.sin(rad)
  const at = (t: number, n: number) =>
    pair({
      x: cx + ux * length * t - uy * width * n,
      y: cy + uy * length * t + ux * width * n,
    })
  return {
    outline:
      `M ${at(0.08, 0)} C ${at(0.3, 0.72)} ${at(0.72, 0.62)} ${at(1, 0)}` +
      ` C ${at(0.72, -0.62)} ${at(0.3, -0.72)} ${at(0.08, 0)} Z`,
    rib: `M ${at(0.08, 0)} L ${at(0.72, 0)}`,
  }
}
