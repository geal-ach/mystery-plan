/**
 * 사건 현장 마커의 계산. 마커는 비율을 지키며 크기를 바꾸고, 시신 마커만
 * 0~359도로 자유롭게 돈다.
 */
import { clamp, type Box, type ResizeHandle } from './geometry'
import { BODY_SIZE, EVIDENCE_SIZE } from './markerShapes'
import type { MarkerKind, MarkerObject, PlanObject, Point, Size } from './types'

/** 종류마다의 이름, 기본 크기, 줄일 수 있는 가장 작은 높이(도면 px) */
export const MARKER_KINDS: Record<
  MarkerKind,
  { name: string; label: string; size: Size; minHeight: number }
> = {
  evidence: {
    name: '증거 마커',
    label: '증거',
    size: EVIDENCE_SIZE,
    minHeight: 16,
  },
  body: { name: '시신 마커', label: '시신', size: BODY_SIZE, minHeight: 40 },
}

/** 설명 목록에서 종류를 늘어놓는 순서 */
const LIST_ORDER: MarkerKind[] = ['evidence', 'body']

export const MARKER_NUMBER_RANGE = { min: 1, max: 999 }
/** 회전 손잡이를 Shift와 함께 끌 때 붙는 각도 */
const SNAP_ANGLE = 15

/** 0~359의 정수 각도 */
export const normalizeAngle = (angle: number) =>
  ((Math.round(angle) % 360) + 360) % 360

const turn = ({ x, y }: Point, degree: number): Point => {
  const rad = (degree * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  return { x: x * cos - y * sin, y: x * sin + y * cos }
}

/** 삼각함수의 오차를 없앤다. 90도 단위에서 정수 좌표가 정수로 남게 한다. */
const trim = (value: number) => Math.round(value * 1e6) / 1e6

const round = (value: number) => Math.round(value * 100) / 100

/**
 * 높이에 맞춘 마커의 크기. 너비는 늘 종류의 비율로 계산해, 크기를 거듭
 * 바꿔도 반올림 오차가 비율에 쌓이지 않는다.
 */
const sizeFor = (kind: MarkerKind, height: number): Size => {
  const { size } = MARKER_KINDS[kind]
  return {
    width: round((height * size.width) / size.height),
    height: round(height),
  }
}

export const centerOf = ({ x, y, width, height }: Box): Point => ({
  x: x + width / 2,
  y: y + height / 2,
})

/**
 * 돌아간 마커가 차지하는 영역. 마커의 x, y, width, height는 돌리기 전의
 * 몸이며, 그 중심을 축으로 돈다.
 */
export function markerBounds(marker: MarkerObject): Box {
  const { width, height, rotation } = marker
  const a = turn({ x: width, y: 0 }, rotation)
  const b = turn({ x: 0, y: height }, rotation)
  const w = Math.abs(a.x) + Math.abs(b.x)
  const h = Math.abs(a.y) + Math.abs(b.y)
  const center = centerOf(marker)
  return {
    x: trim(center.x - w / 2),
    y: trim(center.y - h / 2),
    width: trim(w),
    height: trim(h),
  }
}

/** 같은 종류의 마커가 쓰지 않는 가장 작은 번호 */
export function nextMarkerNumber(
  objects: PlanObject[],
  kind: MarkerKind,
): number {
  const used = new Set(
    // 파일에서 읽는 중이라 kind가 아직 없는 마커는 시신이다.
    objects.flatMap((o) =>
      o.type === 'marker' && (o.kind ?? 'body') === kind ? [o.number] : [],
    ),
  )
  let number = MARKER_NUMBER_RANGE.min
  while (used.has(number)) number++
  return number
}

/** 복제하거나 붙인 마커에 빈 번호를 차례로 준다. */
export function numberCopies(
  copies: PlanObject[],
  objects: PlanObject[],
): PlanObject[] {
  const all = [...objects]
  return copies.map((copy) => {
    const next =
      copy.type === 'marker'
        ? { ...copy, number: nextMarkerNumber(all, copy.kind) }
        : copy
    all.push(next)
    return next
  })
}

/** 설명 목록의 순서: 종류, 번호. 번호가 같으면 놓인 순서다. */
export const listedMarkers = (objects: PlanObject[]): MarkerObject[] =>
  objects
    .filter((o): o is MarkerObject => o.type === 'marker')
    .sort(
      (a, b) =>
        LIST_ORDER.indexOf(a.kind) - LIST_ORDER.indexOf(b.kind) ||
        a.number - b.number,
    )

/** 회전 손잡이를 at까지 끌었을 때의 각도. 손잡이는 머리 쪽(0도에서 위)이다. */
export function angleAt(marker: MarkerObject, at: Point, snap: boolean) {
  const center = centerOf(marker)
  const angle =
    (Math.atan2(at.y - center.y, at.x - center.x) * 180) / Math.PI + 90
  const step = snap ? SNAP_ANGLE : 1
  return normalizeAngle(Math.round(angle / step) * step)
}

/**
 * 모서리 손잡이를 delta만큼 끌었을 때의 마커. 비율을 지키고 맞은편 모서리를
 * 제자리에 둔다. 도면 밖으로는 늘어나지 않는다.
 */
export function resizeMarker(
  marker: MarkerObject,
  { dx, dy }: ResizeHandle,
  delta: Point,
  canvas: Size,
): MarkerObject {
  const { width, height, rotation } = marker
  const center = centerOf(marker)
  const offset = turn({ x: (-dx * width) / 2, y: (-dy * height) / 2 }, rotation)
  const anchor = { x: center.x + offset.x, y: center.y + offset.y }
  const diagonal = turn({ x: dx * width, y: dy * height }, rotation)
  // 끌린 모서리를 대각선에 내려 배율을 얻는다.
  const scale =
    1 +
    (delta.x * diagonal.x + delta.y * diagonal.y) /
      (diagonal.x ** 2 + diagonal.y ** 2)

  // 맞은편 모서리에서 네 모서리가 도면 끝에 닿기까지의 배율
  let largest = Infinity
  for (const [i, j] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const corner = turn({ x: (i * width) / 2, y: (j * height) / 2 }, rotation)
    const rel = { x: corner.x - offset.x, y: corner.y - offset.y }
    for (const [from, reach, limit] of [
      [anchor.x, rel.x, canvas.width],
      [anchor.y, rel.y, canvas.height],
    ]) {
      if (reach > 1e-6) largest = Math.min(largest, (limit - from) / reach)
      if (reach < -1e-6) largest = Math.min(largest, from / -reach)
    }
  }

  const next = Math.max(
    MARKER_KINDS[marker.kind].minHeight,
    Math.min(Math.round(height * scale), Math.floor(height * largest + 1e-6)),
  )
  const ratio = next / height
  const size = sizeFor(marker.kind, next)
  return {
    ...marker,
    ...size,
    x: round(anchor.x + (diagonal.x * ratio) / 2 - size.width / 2),
    y: round(anchor.y + (diagonal.y * ratio) / 2 - size.height / 2),
  }
}

/** 속성 단에서 너비나 높이를 넣는다. 비율을 지키고 중심을 둔다. */
export function sizeMarker(
  marker: MarkerObject,
  side: 'width' | 'height',
  value: number,
  canvas: Size,
): MarkerObject {
  const bounds = markerBounds(marker)
  const smallest = MARKER_KINDS[marker.kind].minHeight / marker.height
  const largest = Math.min(
    canvas.width / bounds.width,
    canvas.height / bounds.height,
  )
  const ratio = clamp(
    value / marker[side],
    smallest,
    Math.max(smallest, largest),
  )
  const size = sizeFor(marker.kind, marker.height * ratio)
  const center = centerOf(marker)
  return {
    ...marker,
    ...size,
    x: round(center.x - size.width / 2),
    y: round(center.y - size.height / 2),
  }
}
