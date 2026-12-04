import { lengthText, type Unit } from './units'
/**
 * 치수선의 계산. 객체는 잰 두 점과 설정만 갖고, 치수선·보조선·화살표·숫자의
 * 자리는 그릴 때마다 여기에서 구한다.
 */
import { boundingBox, type Box } from './geometry'
import { ARROW_MIN, arrowHead } from './route'
import { textSize } from './text'
import type { DimensionMode, DimensionObject, Point } from './types'

/** 파일에 값이 없을 때의 치수선 거리(도면 px) */
export const DEFAULT_OFFSET = 40
export const DIMENSION_FONT_RANGE = { min: 10, max: 24 }
export const DEFAULT_DIMENSION_FONT = 13
/** 보조선이 치수선을 지나 더 나가는 길이 */
const OVERSHOOT = 4
/** 숫자 둘레의 종이 색 여백 */
const LABEL_PAD = { x: 4, y: 1 }

/**
 * 치수선이 기준선에서 떨어지는 방향. offset이 양수면 이쪽이다. 수평은 아래,
 * 수직은 오른쪽이고, 정렬은 첫 점에서 끝 점을 볼 때 화면의 오른손 쪽이다.
 * 정렬의 방향은 점을 끌어 돌려도 뛰지 않는다.
 */
export function offsetNormal(
  { start, end }: { start: Point; end: Point },
  mode: DimensionMode | undefined,
): Point {
  if (mode === 'horizontal') return { x: 0, y: 1 }
  if (mode === 'vertical') return { x: 1, y: 0 }
  const length = Math.hypot(end.x - start.x, end.y - start.y)
  if (length === 0) return { x: 0, y: 1 }
  return {
    x: (start.y - end.y) / length,
    y: (end.x - start.x) / length,
  }
}

export const dimensionOffset = (dimension: DimensionObject) =>
  dimension.offset ?? DEFAULT_OFFSET

/** 격자 스냅이 켜져 있으면 그 간격에, 꺼져 있으면 정수에 맞춘 거리 */
export const snapOffset = (value: number, step: number | null) =>
  // -0은 0으로 둔다.
  (step ? Math.round(value / step) * step : Math.round(value)) + 0

/** 기준선에서 at까지의 거리를 스냅한 값 */
export function offsetToward(
  points: { start: Point; end: Point },
  mode: DimensionMode | undefined,
  at: Point,
  step: number | null,
) {
  const normal = offsetNormal(points, mode)
  const { start } = points
  return snapOffset(
    (at.x - start.x) * normal.x + (at.y - start.y) * normal.y,
    step,
  )
}

/** 잰 거리(도면 px). 반올림은 보여 줄 때 한다. 정렬은 직선 거리, 수평·수직은 그 축의 차이다. */
export function dimensionValue({ start, end, mode }: DimensionObject) {
  const dx = Math.abs(end.x - start.x)
  const dy = Math.abs(end.y - start.y)
  if (mode === 'horizontal') return dx
  if (mode === 'vertical') return dy
  return Math.hypot(dx, dy)
}

/** 치수선의 양 끝. 수평·수직은 첫 점의 위치에서 거리를 잰다. */
export function dimensionEnds(dimension: DimensionObject): [Point, Point] {
  const { start, end, mode } = dimension
  const offset = dimensionOffset(dimension)
  if (mode === 'horizontal') {
    const y = start.y + offset
    return [
      { x: start.x, y },
      { x: end.x, y },
    ]
  }
  if (mode === 'vertical') {
    const x = start.x + offset
    return [
      { x, y: start.y },
      { x, y: end.y },
    ]
  }
  const normal = offsetNormal(dimension, mode)
  const away = ({ x, y }: Point) => ({
    x: x + normal.x * offset,
    y: y + normal.y * offset,
  })
  return [away(start), away(end)]
}

/** 잰 점에서 치수선을 4px 지난 곳까지의 보조선. 길이가 없으면 뺀다. */
export function extensionLines(dimension: DimensionObject): [Point, Point][] {
  if (dimension.showExtension === false) return []
  const [a, b] = dimensionEnds(dimension)
  return [
    [dimension.start, a],
    [dimension.end, b],
  ].flatMap(([point, foot]): [Point, Point][] => {
    const dx = foot.x - point.x
    const dy = foot.y - point.y
    const length = Math.hypot(dx, dy)
    if (length < 0.5) return []
    const by = (length + OVERSHOOT) / length
    return [[point, { x: point.x + dx * by, y: point.y + dy * by }]]
  })
}

/** 치수선 안쪽에 놓여 양 끝을 가리키는 화살촉 */
export function dimensionArrows(dimension: DimensionObject): Point[][] {
  if (dimension.showArrows === false) return []
  const [a, b] = dimensionEnds(dimension)
  if (Math.hypot(b.x - a.x, b.y - a.y) < 0.5) return []
  const { length, width } = ARROW_MIN
  return [arrowHead(a, b, length, width), arrowHead(b, a, length, width)]
}

/** 숫자의 글자 설정 */
export const dimensionFont = (dimension: DimensionObject, unit: Unit) => ({
  content: lengthText(dimensionValue(dimension), unit),
  font: 'suit' as const,
  fontSize: dimension.fontSize ?? DEFAULT_DIMENSION_FONT,
  bold: false,
  italic: false,
})

/** 선택 영역처럼 축척을 받지 않는 자리에서 쓰는 도면 단위 */
const PIXEL_UNIT: Unit = { gridSize: 1 }

/** 치수선 가운데의 숫자와 그 바탕. text는 글자의 자리다. */
export function dimensionLabel(dimension: DimensionObject, unit: Unit) {
  const [a, b] = dimensionEnds(dimension)
  const size = textSize(dimensionFont(dimension, unit))
  const text = {
    x: (a.x + b.x) / 2 - size.width / 2,
    y: (a.y + b.y) / 2 - size.height / 2,
    ...size,
  }
  const paper: Box = {
    x: text.x - LABEL_PAD.x,
    y: text.y - LABEL_PAD.y,
    width: text.width + LABEL_PAD.x * 2,
    height: text.height + LABEL_PAD.y * 2,
  }
  return { text, paper }
}

/** 점·치수선·보조선·화살촉·숫자를 모두 감싸는 영역 */
export function dimensionReach(dimension: DimensionObject): Box {
  const { paper } = dimensionLabel(dimension, PIXEL_UNIT)
  return boundingBox([
    dimension.start,
    dimension.end,
    ...dimensionEnds(dimension),
    ...extensionLines(dimension).flat(),
    ...dimensionArrows(dimension).flat(),
    paper,
    { x: paper.x + paper.width, y: paper.y + paper.height },
  ])
}
