/**
 * 이동 경로의 모양 계산. 화면에 그릴 때와 객체가 차지하는 영역을 구할 때
 * 같은 값을 쓴다.
 */
import { boundingBox, type Box } from './geometry'
import { textSize } from './text'
import { OUTLINE_WIDTH } from './theme'
import type { Point, RouteObject } from './types'

/** 시작점 원의 반지름(도면 px) */
export const START_RADIUS = 4
/** 점선의 선과 빈 곳의 길이 */
export const ROUTE_DASH = [8, 6]
/** 이름표와 시작점 원 사이 */
const LABEL_GAP = 4
/** 화살촉이 이보다 작아지지 않는 길이와 너비. 치수선의 화살촉 크기이기도 하다. */
export const ARROW_MIN = { length: 16, width: 13 }
/** 화살표 머리의 길이와 너비. 선 두께의 배수이고 min보다 작아지지 않는다. */
const HEAD_LENGTH = { per: 5, min: ARROW_MIN.length }
const HEAD_WIDTH = { per: 4, min: ARROW_MIN.width }

/** tip이 뾰족한 끝이고 from 쪽으로 뻗는 삼각형 */
export function arrowHead(
  tip: Point,
  from: Point,
  headLength: number,
  headWidth: number,
): Point[] {
  const length = Math.hypot(tip.x - from.x, tip.y - from.y) || 1
  const ux = (tip.x - from.x) / length
  const uy = (tip.y - from.y) / length
  const x = tip.x - ux * headLength
  const y = tip.y - uy * headLength
  const half = headWidth / 2
  return [
    tip,
    { x: x + uy * half, y: y - ux * half },
    { x: x - uy * half, y: y + ux * half },
  ]
}

export const routeWidth = (route: RouteObject) =>
  route.strokeWidth ?? OUTLINE_WIDTH

const headSize = (route: RouteObject, { per, min }: typeof HEAD_LENGTH) =>
  Math.max(min, routeWidth(route) * per)

/** 화살표 머리들. 끝점이 뾰족한 끝인 삼각형이다. */
export function arrowHeads(route: RouteObject): Point[][] {
  const { points, arrows } = route
  if (arrows === 'none') return []
  const length = headSize(route, HEAD_LENGTH)
  const width = headSize(route, HEAD_WIDTH)
  const ends = points.slice(1).map((tip, i) => ({ from: points[i], tip }))
  return (arrows === 'each' ? ends : ends.slice(-1)).map(({ from, tip }) =>
    arrowHead(tip, from, length, width),
  )
}

/**
 * 그을 선의 점. 끝에 화살표가 있으면 선의 모서리가 뾰족한 끝 밖으로 나오지
 * 않게 머리 길이의 절반만큼 짧게 긋는다.
 */
export function routeLine(route: RouteObject): Point[] {
  const { points, arrows } = route
  if (arrows === 'none') return points
  const tip = points[points.length - 1]
  const from = points[points.length - 2]
  const length = Math.hypot(tip.x - from.x, tip.y - from.y) || 1
  const cut = Math.min(headSize(route, HEAD_LENGTH) / 2, length) / length
  return [
    ...points.slice(0, -1),
    { x: tip.x - (tip.x - from.x) * cut, y: tip.y - (tip.y - from.y) * cut },
  ]
}

/** 이름표의 글자 설정 */
export const routeLabelFont = (name: string) => ({
  content: name,
  font: 'suit' as const,
  fontSize: 13,
  bold: true,
  italic: false,
})

/** 시작점 오른쪽의 이름표 자리. 이름이 없으면 null이다. */
export function routeLabel(route: RouteObject): (Box & { text: string }) | null {
  const { name, points } = route
  if (!name) return null
  const size = textSize(routeLabelFont(name))
  return {
    text: name,
    x: points[0].x + START_RADIUS + LABEL_GAP,
    y: points[0].y - size.height / 2,
    ...size,
  }
}

/** 선·화살표·시작점·이름표를 모두 감싸는 영역. 선택 상자와 정렬의 기준이다. */
export function routeReach(route: RouteObject): Box {
  const half = routeWidth(route) / 2
  const around = ({ x, y }: Point, by: number) => [
    { x: x - by, y: y - by },
    { x: x + by, y: y + by },
  ]
  const label = routeLabel(route)
  return boundingBox([
    ...route.points.flatMap((p) => around(p, half)),
    ...around(route.points[0], START_RADIUS),
    ...arrowHeads(route).flat(),
    ...(label
      ? [label, { x: label.x + label.width, y: label.y + label.height }]
      : []),
  ])
}
