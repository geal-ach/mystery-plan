/**
 * 발자국 경로의 계산. 경로는 점과 설정만 갖고, 발자국은 그릴 때마다 여기에서
 * 구한다.
 */
import { boundingBox, type Box } from './geometry'
import { footprintStyle } from './markers'
import type { FootpathObject, Point } from './types'

export const STEP_GAP_RANGE = { min: 30, max: 200 }
export const DEFAULT_STEP_GAP = 70
/** 발자국 크기 배율(%) */
export const FOOT_SCALE_RANGE = { min: 50, max: 200 }
export const DEFAULT_FOOT_SCALE = 100

/** 경로의 발 상자 크기. 종류의 크기에 배율을 곱한다. */
export function footSize({
  style,
  footScale = DEFAULT_FOOT_SCALE,
}: Pick<FootpathObject, 'style' | 'footScale'>) {
  const { width, height } = footprintStyle(style).size
  const k = footScale / 100
  return { width: width * k, height: height * k, scale: k }
}
/** 발 중심이 경로선에서 좌우로 벌어지는 거리(발 너비에 대한 배수) */
const SPREAD = 0.6
/** 경로 하나에 찍는 발의 상한. 아주 긴 경로가 화면을 멈추지 않게 한다. */
const MAX_FEET = 1000
/** 누적 거리를 견줄 때의 오차 */
const EPSILON = 1e-6

export interface Footstep {
  /** 발 상자의 중심 */
  x: number
  y: number
  /** 발끝이 향하는 각도. 위가 0이고 시계 방향이다. */
  angle: number
  /** 오른발이면 true(왼발 도형을 좌우로 뒤집는다) */
  mirrored: boolean
}

/** 길이가 있는 구간과, 그 구간이 시작하고 끝나는 누적 거리 */
function segmentsOf(points: Point[]) {
  const segments = []
  let from = 0
  for (let i = 1; i < points.length; i++) {
    const start = points[i - 1]
    const dx = points[i].x - start.x
    const dy = points[i].y - start.y
    const length = Math.hypot(dx, dy)
    if (length === 0) continue
    segments.push({
      start,
      ux: dx / length,
      uy: dy / length,
      from,
      to: from + length,
    })
    from += length
  }
  return segments
}

/**
 * 시작점부터 누적 거리 stepGap마다 한 발씩, 좌우를 번갈아 놓는다. 간격이
 * 남지 않은 끝에는 찍지 않는다. 꺾이는 점에 놓이는 발은 뒤 구간을 따른다.
 */
export function footsteps({
  points,
  style,
  footScale,
  stepGap = DEFAULT_STEP_GAP,
  startFoot,
}: Pick<
  FootpathObject,
  'points' | 'style' | 'stepGap' | 'startFoot' | 'footScale'
>): Footstep[] {
  const segments = segmentsOf(points)
  const last = segments.at(-1)
  if (!last) return []
  const spread = footSize({ style, footScale }).width * SPREAD
  const count = Math.min(
    MAX_FEET,
    Math.floor((last.to + EPSILON) / stepGap) + 1,
  )

  let index = 0
  return Array.from({ length: count }, (_, k) => {
    const along = k * stepGap
    while (index < segments.length - 1 && along >= segments[index].to - EPSILON) {
      index++
    }
    const { start, ux, uy, from } = segments[index]
    const right = (k % 2 === 1) !== (startFoot === 'right')
    // 화면 좌표에서 진행 방향 (ux, uy)의 왼쪽은 (uy, -ux)다.
    const side = right ? -spread : spread
    return {
      x: start.x + ux * (along - from) + uy * side,
      y: start.y + uy * (along - from) - ux * side,
      angle: (Math.atan2(ux, -uy) * 180) / Math.PI,
      mirrored: right,
    }
  })
}

/** 경로의 점과 모든 발 상자를 감싸는 영역. 선택 상자와 정렬의 기준이다. */
export function footpathReach(path: FootpathObject): Box {
  const { width, height } = footSize(path)
  const corners = footsteps(path).flatMap(({ x, y, angle }) => {
    const radian = (angle * Math.PI) / 180
    const cos = Math.abs(Math.cos(radian))
    const sin = Math.abs(Math.sin(radian))
    const halfX = (cos * width + sin * height) / 2
    const halfY = (sin * width + cos * height) / 2
    return [
      { x: x - halfX, y: y - halfY },
      { x: x + halfX, y: y + halfY },
    ]
  })
  return boundingBox([...path.points, ...corners])
}
