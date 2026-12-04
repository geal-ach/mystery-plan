/**
 * 시야의 벽 가림. 그릴 때만 계산하며 시야의 저장 값은 바꾸지 않는다.
 * 벽선을 보이는 모양(두께, 둥근 끝, 뾰족한 이음)대로 볼록 다각형으로 나누고,
 * 부채꼴 안에서 광선을 쏴 가장 가까운 변까지를 보이는 영역으로 잡는다.
 */
import { pointToward, sightAngle, sightDistance } from './sight'
import type { Point, SightObject, WallObject } from './types'

/** 두 끝점 */
type Edge = [Point, Point]

/** 둥근 끝 반원을 나누는 수 */
const CAP_STEPS = 4
/** Konva의 기본 뾰족 이음 한계 */
const MITER_LIMIT = 10
/** 호를 긋는 광선 간격(도) */
const ARC_STEP = 2
/** 모서리의 바로 앞뒤를 보는 각도(도) */
const NUDGE = 0.001
/** 벽 면에 붙었다고 보는 거리(도면 px) */
const TOUCH = 0.5

const sub = (a: Point, b: Point) => ({ x: a.x - b.x, y: a.y - b.y })
const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y

/** 벽 한 칸. 양끝이 둥근 막대 모양이다. */
function capsule(a: Point, b: Point, half: number): Point[] {
  const angle = Math.atan2(b.y - a.y, b.x - a.x)
  const cap = (center: Point, from: number) =>
    Array.from({ length: CAP_STEPS + 1 }, (_, i) => {
      const at = from + (Math.PI * i) / CAP_STEPS
      return {
        x: center.x + Math.cos(at) * half,
        y: center.y + Math.sin(at) * half,
      }
    })
  return [...cap(b, angle - Math.PI / 2), ...cap(a, angle + Math.PI / 2)]
}

/** 꺾인 자리 바깥의 뾰족한 이음. 곧거나 너무 날카로우면 null이다. */
function miter(a: Point, joint: Point, b: Point, half: number) {
  const unit = (v: Point) => {
    const length = Math.hypot(v.x, v.y) || 1
    return { x: v.x / length, y: v.y / length }
  }
  const into = unit(sub(joint, a))
  const out = unit(sub(b, joint))
  const turn = cross(into, out)
  if (Math.abs(turn) < 1e-6) return null
  const side = turn > 0 ? -half : half
  const corner = (d: Point) => ({
    x: joint.x - d.y * side,
    y: joint.y + d.x * side,
  })
  const first = corner(into)
  const second = corner(out)
  const t = cross(sub(second, first), out) / turn
  const tip = { x: first.x + into.x * t, y: first.y + into.y * t }
  return Math.hypot(tip.x - joint.x, tip.y - joint.y) > MITER_LIMIT * half
    ? null
    : [joint, first, tip, second]
}

const shapesCache = new WeakMap<WallObject, Point[][]>()

/** 벽이 차지하는 볼록 다각형들 */
function wallShapes(wall: WallObject): Point[][] {
  let shapes = shapesCache.get(wall)
  if (!shapes) {
    const { points, thickness } = wall
    const half = thickness / 2
    shapes = points
      .slice(1)
      .map((end, i) => capsule(points[i], end, half))
    for (let i = 1; i < points.length - 1; i++) {
      const join = miter(points[i - 1], points[i], points[i + 1], half)
      if (join) shapes.push(join)
    }
    shapesCache.set(wall, shapes)
  }
  return shapes
}

function distanceToEdge(p: Point, [a, b]: Edge) {
  const along = sub(b, a)
  const t = Math.max(
    0,
    Math.min(1, dot(sub(p, a), along) / (dot(along, along) || 1)),
  )
  return Math.hypot(p.x - a.x - along.x * t, p.y - a.y - along.y * t)
}

/**
 * 시야를 막는 변. 밖에서 보면 중심 쪽을 향한 변만으로 그림자가 정해진다.
 * 중심이 벽 안이나 면에 있으면 그 벽은 보는 쪽의 뒷면만 막는다. 그래서 벽에
 * 단 카메라는 향한 쪽을 본다.
 */
function blockingEdges(
  shape: Point[],
  origin: Point,
  facing: Point,
): Edge[] {
  const center = {
    x: shape.reduce((sum, p) => sum + p.x, 0) / shape.length,
    y: shape.reduce((sum, p) => sum + p.y, 0) / shape.length,
  }
  const sides = shape.map((a, i) => {
    const b = shape[(i + 1) % shape.length]
    let normal = { x: b.y - a.y, y: a.x - b.x }
    if (dot(normal, sub(a, center)) < 0) {
      normal = { x: -normal.x, y: -normal.y }
    }
    return { edge: [a, b] as Edge, normal }
  })
  const inside =
    sides.every(({ edge, normal }) => dot(sub(origin, edge[0]), normal) <= 0) ||
    sides.some(({ edge }) => distanceToEdge(origin, edge) <= TOUCH)
  return sides
    .filter(({ edge, normal }) =>
      inside
        ? dot(normal, facing) < -1e-6
        : dot(sub(origin, edge[0]), normal) > 0,
    )
    .map(({ edge }) => edge)
}

/** 두 변이 만나는 점 */
function meet([a, b]: Edge, [c, d]: Edge): Point | null {
  const r = sub(b, a)
  const s = sub(d, c)
  const denom = cross(r, s)
  if (Math.abs(denom) < 1e-9) return null
  const t = cross(sub(c, a), s) / denom
  const u = cross(sub(c, a), r) / denom
  return t < 0 || t > 1 || u < 0 || u > 1
    ? null
    : { x: a.x + r.x * t, y: a.y + r.y * t }
}

/** 변이 반지름 radius의 원과 만나는 점들 */
function meetCircle([a, b]: Edge, center: Point, radius: number): Point[] {
  const d = sub(b, a)
  const f = sub(a, center)
  const qa = dot(d, d)
  const qb = 2 * dot(f, d)
  const root = qb * qb - 4 * qa * (dot(f, f) - radius * radius)
  if (qa === 0 || root < 0) return []
  return [-1, 1]
    .map((sign) => (-qb + sign * Math.sqrt(root)) / (2 * qa))
    .filter((t) => t >= 0 && t <= 1)
    .map((t) => ({ x: a.x + d.x * t, y: a.y + d.y * t }))
}

/**
 * 벽에 가려지고 남는 영역의 점들(중심부터). 닿는 벽이 없으면 null이라
 * 부채꼴을 그대로 그린다.
 */
export function visibleArea(
  sight: SightObject,
  walls: WallObject[],
): Point[] | null {
  const origin = { x: sight.x, y: sight.y }
  const radius = sightDistance(sight)
  const half = sightAngle(sight) / 2
  const facing = pointToward({ x: 0, y: 0 }, sight.rotation, 1)
  // shape는 같은 다각형의 변끼리 만나는 점을 찾지 않으려고 둔다.
  const blocks = walls
    .filter(
      (w) =>
        w.x - w.thickness <= origin.x + radius &&
        w.x + w.width + w.thickness >= origin.x - radius &&
        w.y - w.thickness <= origin.y + radius &&
        w.y + w.height + w.thickness >= origin.y - radius,
    )
    .flatMap(wallShapes)
    .flatMap((shape, id) =>
      blockingEdges(shape, origin, facing).map((edge) => ({
        edge,
        shape: id,
        left: Math.min(edge[0].x, edge[1].x),
        right: Math.max(edge[0].x, edge[1].x),
        top: Math.min(edge[0].y, edge[1].y),
        bottom: Math.max(edge[0].y, edge[1].y),
      })),
    )
    .filter(({ edge }) => distanceToEdge(origin, edge) < radius)
  if (!blocks.length) return null

  // 부채꼴 가운데를 0으로 한 각도. 범위 밖이면 광선을 쏘지 않는다.
  const angles = [-half, half]
  for (let a = -half + ARC_STEP; a < half; a += ARC_STEP) angles.push(a)
  const aim = (p: Point) => {
    const bearing =
      (Math.atan2(p.x - origin.x, origin.y - p.y) * 180) / Math.PI
    const off = ((((bearing - sight.rotation) % 360) + 540) % 360) - 180
    for (const a of [off - NUDGE, off, off + NUDGE]) {
      if (a > -half && a < half) angles.push(a)
    }
  }
  blocks.forEach((block, i) => {
    const { edge } = block
    aim(edge[0])
    aim(edge[1])
    meetCircle(edge, origin, radius).forEach(aim)
    // 겹치거나 맞닿은 벽의 안쪽 모서리
    for (let j = i + 1; j < blocks.length; j++) {
      const other = blocks[j]
      if (
        other.shape === block.shape ||
        other.left > block.right ||
        other.right < block.left ||
        other.top > block.bottom ||
        other.bottom < block.top
      ) {
        continue
      }
      const at = meet(edge, other.edge)
      if (at) aim(at)
    }
  })

  // 광선마다 모든 변을 보므로 수치만 늘어놓아 객체를 만들지 않는다.
  const lines = blocks.map(({ edge: [a, b] }) => ({
    x: a.x - origin.x,
    y: a.y - origin.y,
    dx: b.x - a.x,
    dy: b.y - a.y,
  }))

  const points = angles
    .sort((a, b) => a - b)
    .map((angle) => {
      const radian = ((sight.rotation + angle) * Math.PI) / 180
      const rx = Math.sin(radian)
      const ry = -Math.cos(radian)
      let reach = radius
      for (const { x, y, dx, dy } of lines) {
        const denom = rx * dy - ry * dx
        if (denom > -1e-12 && denom < 1e-12) continue
        const u = (x * ry - y * rx) / denom
        if (u < -1e-9 || u > 1 + 1e-9) continue
        const t = (x * dy - y * dx) / denom
        if (t >= 0 && t < reach) reach = t
      }
      return { x: origin.x + rx * reach, y: origin.y + ry * reach }
    })
  return [origin, ...points]
}
