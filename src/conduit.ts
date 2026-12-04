/**
 * 선형 배관·덕트의 계산. 객체는 찍은 점과 너비만 갖고, 양옆 선은 그릴 때마다
 * 여기에서 구한다. 끝은 직각으로 마감한다.
 */
import { boundingBox, type Box } from './geometry'
import type { ConduitKind, ConduitObject, Point } from './types'

export const CONDUIT_KINDS: Record<
  ConduitKind,
  { name: string; width: number; range: { min: number; max: number } }
> = {
  pipe: { name: '배관', width: 8, range: { min: 4, max: 20 } },
  duct: { name: '덕트', width: 30, range: { min: 10, max: 60 } },
}

export const conduitWidth = ({ kind, bandWidth }: ConduitObject) =>
  bandWidth ?? CONDUIT_KINDS[kind].width

/** 모서리를 맞대면 너무 뾰족해지는 꺾임. 이보다 날카로우면 깎는다. */
const SHARP = 0.25
/** 접힌 고리로 보는 길이. 너비의 몇 배까지인지다. */
const FOLD = 4

const normal = (from: Point, to: Point): Point => {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1
  return { x: (from.y - to.y) / length, y: (to.x - from.x) / length }
}

/** 중심선에서 by만큼 옆으로 민 선 */
function offsetLine(points: Point[], by: number): Point[] {
  const normals = points.slice(1).map((p, i) => normal(points[i], p))
  return points.flatMap((p, i) => {
    const a = normals[i - 1] ?? normals[i]
    const b = normals[i] ?? a
    const k = 1 + a.x * b.x + a.y * b.y
    const shift = (n: Point, d: number) => ({
      x: p.x + n.x * d,
      y: p.y + n.y * d,
    })
    return k < SHARP
      ? [shift(a, by), shift(b, by)]
      : [shift({ x: a.x + b.x, y: a.y + b.y }, by / k)]
  })
}

/** 선분 ab와 cd가 만나는 점. 만나지 않으면 null이다. */
function crossing(a: Point, b: Point, c: Point, d: Point): Point | null {
  const r = { x: b.x - a.x, y: b.y - a.y }
  const s = { x: d.x - c.x, y: d.y - c.y }
  const area = r.x * s.y - r.y * s.x
  if (!area) return null
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / area
  const u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / area
  if (t < 0 || t > 1 || u < 0 || u > 1) return null
  return { x: a.x + r.x * t, y: a.y + r.y * t }
}

const span = (points: Point[]) =>
  points
    .slice(1)
    .reduce(
      (sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.y - points[i].y),
      0,
    )

/**
 * 구간이 너비보다 짧으면 꺾임 안쪽의 선이 접혀 작은 고리가 생긴다. 고리를
 * 잘라낸다. limit보다 긴 고리는 경로가 스스로 가로지른 것이라 둔다.
 */
function unfold(line: Point[], limit: number): Point[] {
  const out = [...line]
  for (let i = 0; i < out.length - 3; i++) {
    for (let j = out.length - 2; j > i + 1; j--) {
      const at = crossing(out[i], out[i + 1], out[j], out[j + 1])
      if (!at) continue
      if (span([at, ...out.slice(i + 1, j + 1), at]) > limit) continue
      out.splice(i + 1, j - i, at)
      break
    }
  }
  return out
}

/** 양옆 선. 둘 다 첫 점에서 마지막 점 쪽으로 간다. */
export function conduitSides(conduit: ConduitObject): [Point[], Point[]] {
  const width = conduitWidth(conduit)
  const side = (by: number) =>
    unfold(offsetLine(conduit.points, by), width * FOLD)
  return [side(width / 2), side(-width / 2)]
}

export const conduitReach = (conduit: ConduitObject): Box =>
  boundingBox(conduitSides(conduit).flat())
