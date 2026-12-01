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

/** end를 start 기준 수평과 수직 중 더 가까운 쪽으로 붙인다. */
export const constrainToAxis = (start: Point, end: Point): Point =>
  Math.abs(end.x - start.x) >= Math.abs(end.y - start.y)
    ? { x: end.x, y: start.y }
    : { x: start.x, y: end.y }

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
