import { inVersion } from './versions'
import { isNumberCallout, nextCalloutNumber } from './callout'
/**
 * 사건 현장 마커의 계산. 증거 표지만 90도 단위로 돌고 나머지는 0~359도로
 * 자유롭게 돈다. 크기는 혈흔만 비율 없이, 나머지는 비율을 지키며 바꾼다.
 */
import { clamp, MIN_SIZE, type Box, type ResizeHandle } from './geometry'
import { BODY_SIZE, EVIDENCE_SIZE } from './markerShapes'
import {
  BLOOD_PATTERNS,
  BLOOD_SIZE,
  type BloodPattern,
  FOOTPRINT_STYLES,
  type FootprintStyle,
} from './traceShapes'
import type {
  BloodMarkerObject,
  FootprintMarkerObject,
  MarkerKind,
  MarkerObject,
  NumberedMarkerKind,
  NumberedMarkerObject,
  PlanObject,
  Point,
  Size,
  Version,
} from './types'

export const DEFAULT_FOOTPRINT = 'sneaker'
/** 발자국 종류의 값. 모르는 종류는 기본 종류다. */
export const footprintStyle = (style: unknown) =>
  FOOTPRINT_STYLES.find((s) => s.style === style) ??
  FOOTPRINT_STYLES.find((s) => s.style === DEFAULT_FOOTPRINT)!

/**
 * 발자국의 종류를 바꾼다. 중심과 높이를 두고 너비만 그 종류의 비율로 정한다.
 * 너비를 0.02 단위로 잡아, 거듭 바꿔도 저장할 때의 반올림에 중심이 밀리지 않는다.
 */
export function restyleFootprint(
  marker: FootprintMarkerObject,
  style: FootprintStyle,
): FootprintMarkerObject {
  if (marker.style === style) return marker
  const { size } = footprintStyle(style)
  const width = Math.round((marker.height * size.width * 50) / size.height) / 50
  const x = Math.round((marker.x + (marker.width - width) / 2) * 100) / 100
  return { ...marker, style, x, width }
}

/** 발자국 마커의 크기 배율(%). 그 종류의 기본 높이에 대한 비율이다. */
export const footprintScale = (marker: FootprintMarkerObject) =>
  Math.round((marker.height / footprintStyle(marker.style).size.height) * 100)

/** 발자국 마커를 중심을 두고 배율(%)에 맞는 크기로 바꾼다. */
export function rescaleFootprint(
  marker: FootprintMarkerObject,
  percent: number,
): FootprintMarkerObject {
  const { size } = footprintStyle(marker.style)
  const height = Math.round(size.height * percent) / 100
  const width = Math.round((height * size.width * 50) / size.height) / 50
  if (width === marker.width && height === marker.height) return marker
  return {
    ...marker,
    width,
    height,
    x: Math.round((marker.x + (marker.width - width) / 2) * 100) / 100,
    y: Math.round((marker.y + (marker.height - height) / 2) * 100) / 100,
  }
}

/**
 * 혈흔의 패턴을 바꾼다. 손대지 않은 크기면 새 패턴의 크기로 중심을 두고
 * 바꾸고, 크기를 고친 혈흔은 그대로 둔다.
 */
export function restyleBlood(
  marker: BloodMarkerObject,
  pattern: BloodPattern,
): BloodMarkerObject {
  if (marker.pattern === pattern) return marker
  const sideOf = (p: BloodPattern) =>
    BLOOD_PATTERNS.find((b) => b.pattern === p)!.side
  const from = sideOf(marker.pattern)
  const to = sideOf(pattern)
  if (marker.width !== from || marker.height !== from) {
    return { ...marker, pattern }
  }
  return {
    ...marker,
    pattern,
    width: to,
    height: to,
    x: marker.x + (from - to) / 2,
    y: marker.y + (from - to) / 2,
  }
}

export const ARROW_LENGTH_RANGE = { min: 20, max: 200 }
export const DEFAULT_ARROW_LENGTH = 60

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
  blood: {
    name: '혈흔 마커',
    label: '혈흔',
    size: BLOOD_SIZE,
    minHeight: MIN_SIZE,
  },
  footprint: {
    name: '발자국 마커',
    label: '발자국',
    size: footprintStyle(DEFAULT_FOOTPRINT).size,
    minHeight: 20,
  },
}

/** 설명 목록에서 종류를 늘어놓는 순서 */
const LIST_ORDER: NumberedMarkerKind[] = ['evidence', 'body']

export const isNumbered = (object: PlanObject): object is NumberedMarkerObject =>
  object.type === 'marker' &&
  (object.kind === 'body' || object.kind === 'evidence')

/** 증거 표지 말고는 어느 각도로든 돈다. */
export const turnsFreely = (marker: MarkerObject) => marker.kind !== 'evidence'

export const MARKER_NUMBER_RANGE = { min: 1, max: 999 }
/** 회전 손잡이를 Shift와 함께 끌 때 붙는 각도 */
export const SNAP_ANGLE = 15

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
 * 비율을 지키며 높이에 맞춘 마커의 크기. 시신과 증거는 늘 종류의 비율로
 * 계산해 반올림 오차가 쌓이지 않는다. 혈흔과 발자국은 종류를 바꿔도 크기가
 * 남으므로 지금 비율을 쓴다.
 */
const sizeFor = (marker: MarkerObject, height: number): Size => {
  const size = isNumbered(marker) ? MARKER_KINDS[marker.kind].size : marker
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
  kind: NumberedMarkerKind,
): number {
  const used = new Set(
    // 파일에서 읽는 중이라 kind가 아직 없는 마커는 시신이다.
    objects.flatMap((o) =>
      o.type === 'marker' && (o.kind ?? 'body') === kind
        ? [(o as NumberedMarkerObject).number]
        : [],
    ),
  )
  let number = MARKER_NUMBER_RANGE.min
  while (used.has(number)) number++
  return number
}

/** 복제하거나 붙인 마커와 번호형 콜아웃에 빈 번호를 차례로 준다. */
export function numberCopies(
  copies: PlanObject[],
  objects: PlanObject[],
): PlanObject[] {
  const all = [...objects]
  return copies.map((copy) => {
    const next = isNumbered(copy)
      ? { ...copy, number: nextMarkerNumber(all, copy.kind) }
      : isNumberCallout(copy)
        ? { ...copy, number: nextCalloutNumber(all) }
        : copy
    all.push(next)
    return next
  })
}

/** 설명 목록의 순서: 종류, 번호. 번호가 같으면 놓인 순서다. */
export const listedMarkers = (objects: PlanObject[]): NumberedMarkerObject[] =>
  objects
    .filter(isNumbered)
    .sort(
      (a, b) =>
        LIST_ORDER.indexOf(a.kind) - LIST_ORDER.indexOf(b.kind) ||
        a.number - b.number,
    )

/** 어느 시간대에서든 숨기지 않고 보이는 때가 있는지 */
const everShown = (marker: NumberedMarkerObject) =>
  marker.states
    ? Object.values(marker.states).some((state) => !state.hidden)
    : !marker.hidden

/**
 * 그림과 설명 표에 쓸 번호. version에 보이는 마커끼리 종류마다 1번부터 다시
 * 매기며, 저장한 번호의 순서를 지키고 같은 번호는 같게 둔다. 시간대가 달라도
 * 번호가 같도록 시트의 모든 객체를 받는다.
 */
export function exportNumbers(
  objects: PlanObject[],
  version: Version,
): Map<string, number> {
  const shown = objects
    .filter(isNumbered)
    .filter((m) => inVersion(m, version) && everShown(m))
  const numbers = new Map<string, number>()
  for (const kind of LIST_ORDER) {
    const same = shown.filter((m) => m.kind === kind)
    const used = [...new Set(same.map((m) => m.number))].sort((a, b) => a - b)
    for (const m of same) numbers.set(m.id, used.indexOf(m.number) + 1)
  }
  return numbers
}

/** 마커에 적는 번호의 글자 크기. 세 자리 번호도 표지 안에 들어가게 줄인다. */
export const numberFontSize = (
  { kind, height }: NumberedMarkerObject,
  number: number,
) =>
  kind === 'evidence'
    ? Math.round(height * (number > 99 ? 0.4 : 0.56))
    : number > 99
      ? 9
      : 12

/** 회전 손잡이를 at까지 끌었을 때의 각도. 손잡이는 머리 쪽(0도에서 위)이다. */
export function angleAt(body: Box, at: Point, snap: boolean) {
  const center = centerOf(body)
  const angle =
    (Math.atan2(at.y - center.y, at.x - center.x) * 180) / Math.PI + 90
  const step = snap ? SNAP_ANGLE : 1
  return normalizeAngle(Math.round(angle / step) * step)
}

/**
 * 비율에 묶이지 않고 모서리를 끈 마커. 맞은편 모서리를 제자리에 두고, 돌아간
 * 몸의 가로·세로를 따로 바꾼다. 도면 밖으로는 더 나가지 않는다.
 */
function stretchMarker(
  marker: MarkerObject,
  { dx, dy }: ResizeHandle,
  delta: Point,
  canvas: Size,
): MarkerObject {
  const { width, height, rotation } = marker
  const center = centerOf(marker)
  const offset = turn({ x: (-dx * width) / 2, y: (-dy * height) / 2 }, rotation)
  const anchor = { x: center.x + offset.x, y: center.y + offset.y }
  const local = turn(delta, -rotation)

  const sized = (w: number, h: number): MarkerObject => {
    const half = turn({ x: (dx * w) / 2, y: (dy * h) / 2 }, rotation)
    return {
      ...marker,
      width: w,
      height: h,
      x: round(anchor.x + half.x - w / 2),
      y: round(anchor.y + half.y - h / 2),
    }
  }
  /** 이미 걸쳐 있던 만큼까지는 둔다. */
  const before = markerBounds(marker)
  const left = Math.min(0, before.x) - 0.02
  const top = Math.min(0, before.y) - 0.02
  const right = Math.max(canvas.width, before.x + before.width) + 0.02
  const bottom = Math.max(canvas.height, before.y + before.height) + 0.02
  const fits = (next: MarkerObject) => {
    const box = markerBounds(next)
    return (
      box.x >= left &&
      box.y >= top &&
      box.x + box.width <= right &&
      box.y + box.height <= bottom
    )
  }
  /** from에서 to 쪽으로 가며 도면 안에 남는 가장 먼 길이 */
  const reach = (
    from: number,
    to: number,
    make: (value: number) => MarkerObject,
  ) => {
    if (fits(make(to))) return to
    let low = from
    let high = to
    for (let i = 0; i < 30; i++) {
      const middle = (low + high) / 2
      if (fits(make(middle))) low = middle
      else high = middle
    }
    return Math.floor(low)
  }

  const aimW = Math.max(MIN_SIZE, Math.round(width + dx * local.x))
  const aimH = Math.max(MIN_SIZE, Math.round(height + dy * local.y))
  const w = reach(width, aimW, (value) => sized(value, height))
  const h = reach(height, aimH, (value) => sized(w, value))
  return sized(w, h)
}

/**
 * 모서리 손잡이를 delta만큼 끌었을 때의 마커. keepRatio면 비율을 지킨다.
 * 맞은편 모서리를 제자리에 두고 도면 밖으로는 늘어나지 않는다.
 */
export function resizeMarker(
  marker: MarkerObject,
  handle: ResizeHandle,
  delta: Point,
  canvas: Size,
  keepRatio: boolean,
): MarkerObject {
  if (!keepRatio) return stretchMarker(marker, handle, delta, canvas)
  const { dx, dy } = handle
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
  const size = sizeFor(marker, next)
  return {
    ...marker,
    ...size,
    x: round(anchor.x + (diagonal.x * ratio) / 2 - size.width / 2),
    y: round(anchor.y + (diagonal.y * ratio) / 2 - size.height / 2),
  }
}

/** 속성 단에서 너비나 높이를 넣는다. 중심을 두며, 혈흔 말고는 비율을 지킨다. */
export function sizeMarker(
  marker: MarkerObject,
  side: 'width' | 'height',
  value: number,
  canvas: Size,
): MarkerObject {
  const center = centerOf(marker)
  const placed = (size: Size): MarkerObject => ({
    ...marker,
    ...size,
    x: round(center.x - size.width / 2),
    y: round(center.y - size.height / 2),
  })
  if (marker.kind === 'blood') {
    return placed({
      width: marker.width,
      height: marker.height,
      [side]: clamp(round(value), MIN_SIZE, canvas[side]),
    })
  }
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
  return placed(sizeFor(marker, marker.height * ratio))
}
