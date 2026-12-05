/** 도면 좌표 계산. 화면과 상태에 의존하지 않는 순수 함수만 둔다. */
import type { Point, Size, SnapMode, View } from './types'

export interface Box extends Point, Size {}

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

/** value에서 가장 가까운 step의 배수 */
export const snapTo = (value: number, step: number) => Math.round(value / step) * step

export const screenToDrawing = (screen: Point, view: View): Point => ({
  x: (screen.x - view.x) / view.scale,
  y: (screen.y - view.y) / view.scale,
})

export const drawingToScreen = (point: Point, view: View): Point => ({
  x: point.x * view.scale + view.x,
  y: point.y * view.scale + view.y,
})

export const distance = (a: Point, b: Point) =>
  Math.hypot(a.x - b.x, a.y - b.y)

export const samePoint = (a: Point, b: Point) => a.x === b.x && a.y === b.y

/** 스냅 간격(px). 스냅이 꺼져 있으면 null이다. */
export const snapStep = (mode: SnapMode, gridSize: number): number | null =>
  ({
    full: gridSize,
    half: gridSize / 2,
    quarter: gridSize / 4,
    off: null,
  })[mode]

/**
 * 격자 위치와 도면의 오른쪽·아래 끝 위치 중 목표에 가까운 쪽. 같으면 끝이다.
 * 왼쪽·위 끝(0)은 항상 격자 위라 따로 보지 않는다.
 */
const gridOrEdge = (aim: number, onGrid: number, edge: number) =>
  Math.abs(edge - aim) <= Math.abs(onGrid - aim) ? edge : onGrid

/**
 * 입력 지점을 도면 경계 안으로 제한하고, 스냅 간격이 있으면 그 배수에 맞춘다.
 * 도면 크기가 간격의 배수가 아니어도 오른쪽·아래 끝에 닿을 수 있다.
 */
export function toInputPoint(
  point: Point,
  canvas: Size,
  step: number | null,
): Point {
  const axis = (value: number, limit: number) => {
    const aim = clamp(value, 0, limit)
    if (step === null) return aim
    const onGrid = clamp(snapTo(aim, step), 0, Math.floor(limit / step) * step)
    return gridOrEdge(aim, onGrid, limit)
  }

  return { x: axis(point.x, canvas.width), y: axis(point.y, canvas.height) }
}

/** 붙을 수 있는 세로선들의 x와 가로선들의 y */
export interface SnapLines {
  x: number[]
  y: number[]
}

/** 붙임 스냅의 대상과, 붙는 거리(도면 px) */
export interface Attach {
  targets: SnapLines
  threshold: number
}

/** 한 축에서 영역의 시작 변, 중앙선, 끝 변 */
export const axisLines = (start: number, size: number) => [
  start,
  start + size / 2,
  start + size,
]

/**
 * moving의 선 하나를 targets의 선에 맞추는 가장 작은 이동량.
 * threshold 안에 맞출 것이 없으면 null이다.
 */
export function attachOffset(
  moving: number[],
  targets: number[],
  threshold: number,
): number | null {
  let best: number | null = null
  for (const from of moving) {
    for (const to of targets) {
      const offset = to - from
      const size = Math.abs(offset)
      if (size <= threshold && (best === null || size < Math.abs(best))) {
        best = offset
      }
    }
  }
  return best
}

/** moving 가운데 대상 선과 겹친 선. 안내선을 긋는 자리다. */
export function alignedLines(moving: SnapLines, targets: SnapLines): SnapLines {
  const on = (values: number[], lines: number[]) => [
    ...new Set(
      values.filter((v) => lines.some((line) => Math.abs(line - v) < 1e-6)),
    ),
  ]
  return { x: on(moving.x, targets.x), y: on(moving.y, targets.y) }
}

/**
 * 객체를 옮길 이동량.
 * 경계 상자가 도면 밖으로 나가지 않게 제한하며,
 * 이미 걸쳐 있는 객체는 더 나가지만 못하게 한다.
 * 스냅 간격이 있으면 제한한 뒤의 경계 상자 원점이 그 배수에 오도록 보정한다.
 * 다만 상자가 도면의 오른쪽·아래 끝에 딱 붙는 위치가 드래그 목표에
 * 더 가깝거나 같은 거리면 배수가 아니어도 그 위치를 택한다.
 */
export function toMoveDelta(
  box: Box,
  raw: Point,
  canvas: Size,
  step: number | null,
): Point {
  const axis = (delta: number, start: number, size: number, limit: number) => {
    const min = Math.min(0, -start)
    const max = Math.max(0, limit - (start + size))
    const bounded = clamp(delta, min, max)
    if (step === null) return bounded

    // 보정한 위치가 경계를 넘으면 안쪽의 가장 가까운 배수를 택한다.
    const lowest = Math.min(start, 0)
    const highest = Math.max(start, limit - size)
    const aim = start + bounded
    const onGrid = clamp(
      snapTo(aim, step),
      Math.ceil(lowest / step) * step,
      Math.floor(highest / step) * step,
    )
    return gridOrEdge(aim, onGrid, limit - size) - start
  }

  return {
    x: axis(raw.x, box.x, box.width, canvas.width),
    y: axis(raw.y, box.y, box.height, canvas.height),
  }
}

/**
 * from에서 aim을 향한 각도를 45도 단위 중 가장 가까운 것으로 고정한 점.
 * snapped는 고정하지 않았을 때 찍힐 점이다. 수평·수직은 그 점의 움직이는
 * 좌표를 쓰고, 대각선은 x를 스냅 간격에 맞춘다. area를 벗어나지 않는다.
 */
export function constrainAngle(
  from: Point,
  aim: Point,
  snapped: Point,
  step: number | null,
  area: Box,
): Point {
  const dx = aim.x - from.x
  const dy = aim.y - from.y
  const angle = (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI) / 4
  const sx = Math.round(Math.cos(angle))
  const sy = Math.round(Math.sin(angle))
  if (!sy) return { x: snapped.x, y: from.y }
  if (!sx) return { x: from.x, y: snapped.y }
  let length = (dx * sx + dy * sy) / 2
  if (step !== null) {
    length = (snapTo(from.x + sx * length, step) - from.x) * sx
  }
  const room = (start: number, low: number, size: number, dir: number) =>
    dir > 0 ? low + size - start : start - low
  length = clamp(
    length,
    0,
    Math.min(
      room(from.x, area.x, area.width, sx),
      room(from.y, area.y, area.height, sy),
    ),
  )
  return { x: from.x + sx * length, y: from.y + sy * length }
}

export function boundingBox(points: Point[]): Box {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

/** 서로 다른 꼭짓점이 3개 이상이어야 다각형이 된다. */
export const canClosePolygon = (points: Point[]) =>
  new Set(points.map((p) => `${p.x},${p.y}`)).size >= 3

export const midpoint = (a: Point, b: Point): Point => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
})

/** p에서 선분 ab까지의 가장 짧은 거리 */
export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = dx * dx + dy * dy
  const t = length
    ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / length, 0, 1)
    : 0
  return distance(p, { x: a.x + dx * t, y: a.y + dy * t })
}

/**
 * 점 하나를 끌어 놓는 자리. 도면 안으로 제한하고, 축마다 격자와 붙임 가운데
 * 목표에 가까운 쪽에 맞춘다. 같으면 붙임이다.
 */
export function snapPoint(
  raw: Point,
  canvas: Size,
  step: number | null,
  attach?: Attach,
): Point {
  const loose = toInputPoint(raw, canvas, null)
  const onGrid = toInputPoint(raw, canvas, step)
  if (!attach) return onGrid
  const axis = (key: 'x' | 'y', limit: number) => {
    const offset = attachOffset(
      [loose[key]],
      attach.targets[key],
      attach.threshold,
    )
    if (offset === null) return onGrid[key]
    const attached = loose[key] + offset
    if (attached < 0 || attached > limit) return onGrid[key]
    const closer =
      step === null || Math.abs(offset) <= Math.abs(onGrid[key] - loose[key])
    return closer ? attached : onGrid[key]
  }
  return { x: axis('x', canvas.width), y: axis('y', canvas.height) }
}

/** 크기를 바꿀 때 끄는 손잡이. -1은 왼쪽·위, 1은 오른쪽·아래, 0은 그 축을 두지 않는다. */
export interface ResizeHandle {
  dx: -1 | 0 | 1
  dy: -1 | 0 | 1
}

export const MIN_SIZE = 10

/**
 * 손잡이를 delta만큼 끌었을 때의 영역. 반대쪽 변은 제자리에 둔다.
 * 끄는 변은 스냅 간격의 배수(또는 도면 끝)에 맞추고 도면 밖으로 나가지 않는다.
 * keepRatio면 원래 비율을 지키며, 더 많이 끈 축에 스냅을 건다.
 * attach가 있으면 끄는 변이 대상 선에도 붙고, 격자와 함께 걸리면
 * 더 가까운 쪽을 택한다. min보다 작게는 줄지 않는다.
 */
export function resizeBox(
  box: Box,
  { dx, dy }: ResizeHandle,
  delta: Point,
  canvas: Size,
  step: number | null,
  keepRatio: boolean,
  attach?: Attach,
  min: Size = { width: MIN_SIZE, height: MIN_SIZE },
): Box {
  const sizeAlong = (
    start: number,
    size: number,
    dir: number,
    moved: number,
    limit: number,
    targets: number[],
    smallest: number,
  ) => {
    if (dir === 0 || moved === 0) return size
    const fixed = dir > 0 ? start : start + size
    const low = dir > 0 ? fixed + smallest : 0
    const high = dir > 0 ? limit : fixed - smallest
    const aim = clamp((dir > 0 ? start + size : start) + moved, low, high)
    const offset = attach
      ? attachOffset([aim], targets, attach.threshold)
      : null
    const attached =
      offset !== null && aim + offset >= low && aim + offset <= high
        ? aim + offset
        : null

    const first = step === null ? 0 : Math.ceil(low / step) * step
    const last = step === null ? 0 : Math.floor(high / step) * step
    if (step === null || first > last) {
      return Math.abs((attached ?? aim) - fixed)
    }
    const onGrid = clamp(snapTo(aim, step), first, last)
    const grid = gridOrEdge(aim, onGrid, dir > 0 ? limit : 0)
    const closer =
      attached !== null && Math.abs(attached - aim) <= Math.abs(grid - aim)
    return Math.abs((closer ? attached : grid) - fixed)
  }

  let width = sizeAlong(
    box.x,
    box.width,
    dx,
    delta.x,
    canvas.width,
    attach?.targets.x ?? [],
    min.width,
  )
  let height = sizeAlong(
    box.y,
    box.height,
    dy,
    delta.y,
    canvas.height,
    attach?.targets.y ?? [],
    min.height,
  )

  if (keepRatio) {
    const byWidth =
      dy === 0 ||
      (dx !== 0 &&
        Math.abs(delta.x) / box.width >= Math.abs(delta.y) / box.height)
    // 고정한 변(또는 가운데)에서 도면 끝까지 늘릴 수 있는 길이
    const room = (start: number, size: number, dir: number, limit: number) => {
      if (dir > 0) return limit - start
      if (dir < 0) return start + size
      const center = start + size / 2
      return 2 * Math.min(center, limit - center)
    }
    const scale = clamp(
      byWidth ? width / box.width : height / box.height,
      Math.max(min.width / box.width, min.height / box.height),
      Math.min(
        room(box.x, box.width, dx, canvas.width) / box.width,
        room(box.y, box.height, dy, canvas.height) / box.height,
      ),
    )
    width = box.width * scale
    height = box.height * scale
  }

  const origin = (start: number, size: number, next: number, dir: number) => {
    if (dir > 0) return start
    if (dir < 0) return start + size - next
    return start + (size - next) / 2
  }
  return {
    x: origin(box.x, box.width, width, dx),
    y: origin(box.y, box.height, height, dy),
    width,
    height,
  }
}
