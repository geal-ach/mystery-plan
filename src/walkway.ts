/**
 * 곡선 보행로의 계산. 객체는 찍은 점과 너비만 갖고, 중심선은 그릴 때마다
 * 여기에서 구한다.
 */
import { boundingBox, type Box } from './geometry'
import type { Point, WalkwayEnd, WalkwayObject } from './types'

export const WALKWAY_WIDTH_RANGE = { min: 20, max: 120 }
/** 직사각형 보행로의 높이와 같다. */
export const DEFAULT_WALKWAY_WIDTH = 40

/** 세 점이 한 줄이라고 보는 꺾임(라디안의 사인). 저장할 때의 반올림을 넘긴다. */
const STRAIGHT = 0.005
/** 곡선을 나누는 조각의 길이(도면 px)와 구간마다의 상한 */
const PIECE = 4
const MAX_PIECES = 64

export const walkwayWidth = (walkway: WalkwayObject) =>
  walkway.bandWidth ?? DEFAULT_WALKWAY_WIDTH

const unit = (from: Point, to: Point): Point => {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1
  return { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
}

/** a, b, c가 한 줄 위에서 같은 방향으로 이어지는지 */
function inLine(a: Point, b: Point, c: Point) {
  const u = unit(a, b)
  const v = unit(b, c)
  return Math.abs(u.x * v.y - u.y * v.x) < STRAIGHT && u.x * v.x + u.y * v.y > 0
}

/**
 * 찍은 점을 모두 지나는 중심선. 세 점 이상이 한 줄이면 그 구간은 곧고, 이어지는
 * 곡선은 곧은 구간의 방향에서 부드럽게 갈라진다. 나머지 점에서는 양옆 점을
 * 잇는 방향으로 휜다.
 */
export function walkwayLine(points: Point[]): Point[] {
  const count = points.length
  if (count < 3) return points
  // 구간 i는 점 i와 i+1 사이다.
  const straight = points
    .slice(1)
    .map(
      (_, i) =>
        (i > 0 && inLine(points[i - 1], points[i], points[i + 1])) ||
        (i + 2 < count && inLine(points[i], points[i + 1], points[i + 2])),
    )
  /** 점 i에서 구간 segment가 갖는 진행 방향 */
  const tangent = (i: number, segment: number): Point => {
    const other = segment === i ? i - 1 : i
    if (straight[other]) return unit(points[other], points[other + 1])
    return unit(
      points[Math.max(0, i - 1)],
      points[Math.min(count - 1, i + 1)],
    )
  }

  const line = [points[0]]
  for (let i = 0; i < count - 1; i++) {
    const a = points[i]
    const b = points[i + 1]
    if (straight[i]) {
      line.push(b)
      continue
    }
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    const out = tangent(i, i)
    const into = tangent(i + 1, i)
    const c = { x: a.x + (out.x * length) / 3, y: a.y + (out.y * length) / 3 }
    const d = { x: b.x - (into.x * length) / 3, y: b.y - (into.y * length) / 3 }
    const pieces = Math.min(MAX_PIECES, Math.max(4, Math.ceil(length / PIECE)))
    for (let k = 1; k <= pieces; k++) {
      const t = k / pieces
      const s = 1 - t
      const at = (p: 'x' | 'y') =>
        s * s * s * a[p] +
        3 * s * s * t * c[p] +
        3 * s * t * t * d[p] +
        t * t * t * b[p]
      line.push({ x: at('x'), y: at('y') })
    }
  }
  return line
}

/** 가장자리 선의 점 간격(도면 px) */
const EDGE_PIECE = 2

/** 점과 선분 사이의 거리 */
function distanceTo(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const t = Math.max(
    0,
    Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)),
  )
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t)
}

/**
 * 띠의 양쪽 가장자리 선들. 끝은 열어 둔다. 꺾임의 바깥은 둥글게 돌고, 띠
 * 안쪽으로 들어가는 부분(급한 꺾임의 안쪽, 길이 겹치는 곳)은 끊어 뺀다.
 */
export function walkwayEdges(points: Point[], width: number): Point[][] {
  const line = walkwayLine(points)
  const half = width / 2
  const inside = (p: Point) =>
    line.some((b, i) => i > 0 && distanceTo(p, line[i - 1], b) < half - 0.1)

  return [1, -1].flatMap((side) => {
    const edge: Point[] = []
    let before: number | null = null
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1]
      const b = line[i]
      const length = Math.hypot(b.x - a.x, b.y - a.y)
      if (length === 0) continue
      const heading = Math.atan2(b.y - a.y, b.x - a.x)
      const normal = heading + (side * Math.PI) / 2
      const at = (p: Point, angle: number) => ({
        x: p.x + Math.cos(angle) * half,
        y: p.y + Math.sin(angle) * half,
      })
      // 앞 구간에서 꺾인 만큼 점을 중심으로 돌아 잇는다.
      if (before !== null) {
        const turn = Math.atan2(
          Math.sin(normal - before),
          Math.cos(normal - before),
        )
        const steps = Math.ceil((Math.abs(turn) * half) / EDGE_PIECE)
        for (let k = 1; k < steps; k++) {
          edge.push(at(a, before + (turn * k) / steps))
        }
      }
      const pieces = Math.ceil(length / EDGE_PIECE)
      for (let k = 0; k <= pieces; k++) {
        const t = k / pieces
        edge.push(
          at({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, normal),
        )
      }
      before = normal
    }

    const runs: Point[][] = [[]]
    for (const p of edge) {
      if (!inside(p)) runs[runs.length - 1].push(p)
      else if (runs[runs.length - 1].length) runs.push([])
    }
    return runs.filter((run) => run.length > 1)
  })
}

/** 양 끝의 자리, 바깥을 보는 방향(라디안), 끝 모양. 첫 점 쪽이 먼저다. */
export function walkwayEnds(walkway: WalkwayObject) {
  const line = walkwayLine(walkway.points)
  const last = line.length - 1
  return [
    { at: line[0], next: line[1], shape: walkway.startEnd },
    { at: line[last], next: line[last - 1], shape: walkway.finishEnd },
  ].map(({ at, next, shape }) => ({
    at,
    shape,
    out: Math.atan2(at.y - next.y, at.x - next.x),
  }))
}

/**
 * 끝을 닫는 선. 각진 끝은 가로지르는 선이고 둥근 끝은 반원이다. 이어지는 끝은
 * 긋지 않는다.
 */
function walkwayCaps(walkway: WalkwayObject): Point[][] {
  const half = walkwayWidth(walkway) / 2
  const cap = (end: Point, out: number, shape: WalkwayEnd | undefined) => {
    const steps =
      shape === 'round'
        ? Math.max(8, Math.ceil((Math.PI * half) / EDGE_PIECE))
        : 1
    return Array.from({ length: steps + 1 }, (_, k) => {
      const angle = out - Math.PI / 2 + (Math.PI * k) / steps
      return {
        x: end.x + Math.cos(angle) * half,
        y: end.y + Math.sin(angle) * half,
      }
    })
  }
  return walkwayEnds(walkway).flatMap(({ at, out, shape }) =>
    shape === 'joined' ? [] : [cap(at, out, shape)],
  )
}

const outlines = new WeakMap<WalkwayObject, Point[][]>()

/** 띠의 윤곽선: 양쪽 가장자리와 양 끝. 객체마다 한 번만 계산한다. */
export function walkwayOutline(walkway: WalkwayObject): Point[][] {
  let outline = outlines.get(walkway)
  if (!outline) {
    outline = [
      ...walkwayEdges(walkway.points, walkwayWidth(walkway)),
      ...walkwayCaps(walkway),
    ]
    outlines.set(walkway, outline)
  }
  return outline
}

/** 띠 전체를 감싸는 영역. 선택 상자와 정렬의 기준이다. */
export const walkwayReach = (walkway: WalkwayObject): Box =>
  boundingBox(walkwayOutline(walkway).flat())

/**
 * 점을 감싼 영역을 box로 바꾼다. 점은 비율대로 옮기고 너비는 그대로다. 길이가
 * 없는 축은 늘리지 않는다.
 */
export function resizeWalkway(
  walkway: WalkwayObject,
  box: Box,
): WalkwayObject {
  const from = boundingBox(walkway.points)
  const along = (v: number, start: number, size: number, to: number, next: number) =>
    Math.round((size ? to + ((v - start) * next) / size : to) * 100) / 100
  const points = walkway.points.map((p) => ({
    x: along(p.x, from.x, from.width, box.x, box.width),
    y: along(p.y, from.y, from.height, box.y, box.height),
  }))
  return { ...walkway, points, ...boundingBox(points) }
}
