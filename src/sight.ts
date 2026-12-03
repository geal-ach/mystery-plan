/**
 * 시야 범위의 모양 계산. x, y는 바라보는 위치이고 rotation은 위가 0인 시계
 * 방향 각도다. 부채꼴이 닿는 영역이 선택 상자와 정렬의 기준이다.
 */
import { boundingBox, type Box } from './geometry'
import { textSize } from './text'
import type { Point, SightObject } from './types'

export const SIGHT_ANGLE_RANGE = { min: 10, max: 180 }
export const DEFAULT_SIGHT_ANGLE = 90
export const SIGHT_DISTANCE_RANGE = { min: 40, max: 800 }
export const DEFAULT_SIGHT_DISTANCE = 240
/** 부채꼴 채움의 기본 투명도. 다른 객체의 기본(100)과 다르다. */
export const SIGHT_OPACITY = 20
/** R키 한 번에 도는 각도 */
export const SIGHT_TURN = 15
/** 중심 원의 반지름(도면 px) */
export const SIGHT_CENTER_RADIUS = 5
/** 중심에서 방향 눈금의 끝까지 */
export const SIGHT_TICK = 18
/** 이름표와 중심 원 사이 */
const LABEL_GAP = 4

export const sightAngle = (sight: SightObject) =>
  sight.angle ?? DEFAULT_SIGHT_ANGLE
export const sightDistance = (sight: SightObject) =>
  sight.distance ?? DEFAULT_SIGHT_DISTANCE

/** 중심에서 degree(위가 0, 시계 방향) 쪽으로 length만큼 간 점 */
export function pointToward(
  { x, y }: Point,
  degree: number,
  length: number,
): Point {
  const radian = (degree * Math.PI) / 180
  // 90도 단위에서 삼각함수의 오차가 남지 않게 다듬는다.
  const trim = (value: number) => Math.round(value * 1e6) / 1e6
  return {
    x: trim(x + Math.sin(radian) * length),
    y: trim(y - Math.cos(radian) * length),
  }
}

/** 0~359의 degree가 보는 범위 안인지 */
const within = (sight: SightObject, degree: number) => {
  const off = ((((degree - sight.rotation) % 360) + 540) % 360) - 180
  return Math.abs(off) <= sightAngle(sight) / 2
}

/** 부채꼴이 닿는 영역: 중심, 호의 두 끝, 호가 지나는 위·오른쪽·아래·왼쪽 끝 */
export function sightBounds(sight: SightObject): Box {
  const half = sightAngle(sight) / 2
  const degrees = [
    sight.rotation - half,
    sight.rotation + half,
    ...[0, 90, 180, 270].filter((degree) => within(sight, degree)),
  ]
  return boundingBox([
    { x: sight.x, y: sight.y },
    ...degrees.map((d) => pointToward(sight, d, sightDistance(sight))),
  ])
}

/** 점이 부채꼴이나 중심 원 위인지 */
export function sightContains(sight: SightObject, at: Point) {
  const dx = at.x - sight.x
  const dy = at.y - sight.y
  const length = Math.hypot(dx, dy)
  if (length <= SIGHT_CENTER_RADIUS) return true
  return (
    length <= sightDistance(sight) &&
    within(sight, (Math.atan2(dx, -dy) * 180) / Math.PI)
  )
}

/** 중심 오른쪽의 이름표 자리. 이름이 없으면 null이다. */
export function sightLabel(
  sight: SightObject,
  font: Parameters<typeof textSize>[0],
): (Box & { text: string }) | null {
  const { name, x, y } = sight
  if (!name) return null
  const size = textSize(font)
  return {
    text: name,
    x: x + SIGHT_CENTER_RADIUS + LABEL_GAP,
    y: y - size.height / 2,
    ...size,
  }
}
