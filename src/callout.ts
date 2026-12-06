/**
 * 콜아웃의 계산. 객체는 기준점·경유점과 라벨의 영역만 갖고, 연결선의 끝은 그릴
 * 때마다 여기에서 구한다.
 */
import { boundingBox, clamp, distance, type Box } from './geometry'
import { arrowHead } from './route'
import { TEXT_BOX_MIN } from './text'
import { COLORS, DETAIL_WIDTH, OUTLINE_WIDTH } from './theme'
import type {
  CalloutEnd,
  CalloutObject,
  NoteCalloutObject,
  NumberCalloutObject,
  PlanObject,
  Point,
  TextBoxObject,
} from './types'

export const CALLOUT_NUMBER_RANGE = { min: 1, max: 999 }
/** 번호형 라벨(원·사각형)의 한 변 또는 지름(도면 px) */
export const NUMBER_DIAMETER = 28
/** 처음 놓는 설명 상자의 크기와 줄일 수 있는 가장 작은 크기 */
export const NOTE_SIZE = { width: 160, height: 72 }
export const NOTE_MIN = TEXT_BOX_MIN
export const NOTE_PADDING = 8
export const NOTE_FONT_SIZE = 14
/** 기준점에 찍는 점의 기본 반지름 */
export const DOT_RADIUS = 4
/** 꺾은선에 둘 수 있는 경유점의 수 */
export const MAX_BENDS = 8
/** 테두리 두께로 줄 수 있는 값. 0이면 테두리가 없다. */
export const CALLOUT_BORDER_RANGE = { min: 0, max: 10 }

export const isNumberCallout = (
  object: PlanObject,
): object is NumberCalloutObject =>
  object.type === 'callout' && object.form === 'number'

export const isNoteCallout = (object: PlanObject): object is NoteCalloutObject =>
  object.type === 'callout' && object.form === 'note'

/** 같은 시트의 번호형 콜아웃이 쓰지 않는 가장 작은 번호 */
export function nextCalloutNumber(objects: PlanObject[]): number {
  const used = new Set(objects.filter(isNumberCallout).map((o) => o.number))
  let number = CALLOUT_NUMBER_RANGE.min
  while (used.has(number)) number++
  return number
}

/** 라벨의 영역 */
export const labelBox = ({ x, y, width, height }: CalloutObject): Box => ({
  x,
  y,
  width,
  height,
})

const centerOf = ({ x, y, width, height }: Box): Point => ({
  x: x + width / 2,
  y: y + height / 2,
})

/** 라벨이 원형인지. 번호형만 원형과 사각형을 고르고, 설명형은 늘 상자다. */
export const isRoundLabel = (callout: CalloutObject) =>
  callout.form === 'number' && callout.shape !== 'square'

/** 꺾은선이면 경유점들, 직선이면 빈 목록 */
export const bendsOf = (callout: CalloutObject): Point[] =>
  callout.leader === 'bent' ? (callout.bends ?? []) : []

export const endOf = (callout: CalloutObject): CalloutEnd =>
  callout.end ?? 'dot'

/**
 * 선 두께의 값(속성 단에 보이는 값)을 그리는 두께로. 다른 객체의 세부선과
 * 같이 기본 두께일 때 DETAIL_WIDTH가 된다.
 */
const drawn = (width: number) => (width * DETAIL_WIDTH) / OUTLINE_WIDTH

/** 연결선의 두께 값. 값이 없으면 기본 두께다. */
export const leaderWidthOf = (callout: CalloutObject) =>
  callout.strokeWidth ?? OUTLINE_WIDTH

/** 라벨 테두리의 두께 값. 값이 없으면 연결선과 같다. */
export const borderWidthOf = (callout: CalloutObject) =>
  callout.borderWidth ?? leaderWidthOf(callout)

export const leaderStrokeWidth = (callout: CalloutObject) =>
  drawn(leaderWidthOf(callout))

export const borderStrokeWidth = (callout: CalloutObject) =>
  drawn(borderWidthOf(callout))

/** 라벨 테두리의 색과 투명도. 색을 고르기 전에는 연결선을 따른다. */
export function borderPaint(callout: CalloutObject) {
  const own = callout.borderColor !== undefined
  return {
    color: callout.borderColor ?? callout.strokeColor ?? COLORS.line,
    opacity: callout.borderOpacity ?? (own ? undefined : callout.strokeOpacity),
  }
}

/** 기준점에 찍는 점의 반지름. 굵은 선에서는 선보다 크게 둔다. */
export const dotRadius = (callout: CalloutObject) =>
  Math.max(DOT_RADIUS, leaderStrokeWidth(callout) * 1.5)

/** 화살표 머리의 길이와 너비 */
export function arrowSize(callout: CalloutObject) {
  const length = Math.max(10, leaderStrokeWidth(callout) * 4)
  return { length, width: length * 0.7 }
}

/** 기준점과 경유점, 라벨을 모두 감싼 영역. 도면 안에 남아야 하는 범위다. */
export const calloutBounds = (callout: CalloutObject): Box =>
  boundingBox([
    callout.anchor,
    ...bendsOf(callout),
    { x: callout.x, y: callout.y },
    { x: callout.x + callout.width, y: callout.y + callout.height },
  ])

/** 끝 모양과 선·테두리 두께까지 눈에 보이게 차지하는 영역 */
export function calloutReach(callout: CalloutObject): Box {
  const half = leaderStrokeWidth(callout) / 2
  const end = endOf(callout)
  const tip =
    end === 'dot'
      ? dotRadius(callout)
      : end === 'arrow'
        ? arrowSize(callout).length
        : half
  const edge = borderStrokeWidth(callout) / 2
  const label = labelBox(callout)
  const around = (p: Point, r: number) => [
    { x: p.x - r, y: p.y - r },
    { x: p.x + r, y: p.y + r },
  ]
  return boundingBox([
    ...around(callout.anchor, Math.max(tip, half)),
    ...bendsOf(callout).flatMap((p) => around(p, half)),
    { x: label.x - edge, y: label.y - edge },
    { x: label.x + label.width + edge, y: label.y + label.height + edge },
  ])
}

/**
 * from에서 라벨 가운데로 가는 선이 라벨 둘레에 처음 닿는 점. 원형 라벨은 원
 * 둘레, 그 밖은 상자 둘레다. from이 라벨 안이면 닿는 점이 없어 null이다.
 */
export function labelEdge(callout: CalloutObject, from: Point): Point | null {
  const label = labelBox(callout)
  const center = centerOf(label)
  const dx = center.x - from.x
  const dy = center.y - from.y

  if (isRoundLabel(callout)) {
    const radius = label.width / 2
    const length = Math.hypot(dx, dy)
    if (length <= radius) return null
    return {
      x: center.x - (dx / length) * radius,
      y: center.y - (dy / length) * radius,
    }
  }

  const inside =
    from.x >= label.x &&
    from.x <= label.x + label.width &&
    from.y >= label.y &&
    from.y <= label.y + label.height
  if (inside) return null
  // from에서 가운데로 가는 선이 상자에 처음 닿는 자리
  const enter = (at: number, start: number, size: number, step: number) => {
    if (step === 0) return -Infinity
    const a = (start - at) / step
    const b = (start + size - at) / step
    return Math.min(a, b)
  }
  const t = clamp(
    Math.max(
      enter(from.x, label.x, label.width, dx),
      enter(from.y, label.y, label.height, dy),
    ),
    0,
    1,
  )
  return { x: from.x + dx * t, y: from.y + dy * t }
}

/**
 * 연결선이 지나는 점: 기준점, 경유점, 라벨 둘레. 마지막 경유점이 라벨 안에
 * 있으면 거기서 끝난다. 그을 선이 없으면 null이다.
 */
export function leaderPoints(callout: CalloutObject): Point[] | null {
  const bends = bendsOf(callout)
  const edge = labelEdge(callout, bends.at(-1) ?? callout.anchor)
  const points = [callout.anchor, ...bends, ...(edge ? [edge] : [])]
  return points.length >= 2 ? points : null
}

/**
 * 실제로 그을 선의 점. 끝이 화살표면 선의 모서리가 뾰족한 끝 밖으로 나오지
 * 않게 머리 길이의 절반만큼 짧게 긋는다.
 */
export function leaderStroke(callout: CalloutObject): Point[] | null {
  const points = leaderPoints(callout)
  if (!points || endOf(callout) !== 'arrow') return points
  const [tip, next, ...rest] = points
  const length = distance(tip, next)
  if (!length) return points
  const cut = Math.min(arrowSize(callout).length / 2, length) / length
  return [
    { x: tip.x + (next.x - tip.x) * cut, y: tip.y + (next.y - tip.y) * cut },
    next,
    ...rest,
  ]
}

/** 기준점에 놓는 화살표 머리. 화살표가 아니거나 그을 선이 없으면 null이다. */
export function leaderArrow(callout: CalloutObject): Point[] | null {
  const points = leaderPoints(callout)
  if (!points || endOf(callout) !== 'arrow') return null
  const { length, width } = arrowSize(callout)
  return arrowHead(points[0], points[1], length, width)
}

/** 번호가 세 자리면 라벨 안에 들어가게 줄인다. */
export const defaultNumberFontSize = (number: number) =>
  number > 99 ? 11 : 14

/** 번호형 라벨의 한 변 또는 지름. 글자가 크면 그 두 배로 키운다. */
export const numberDiameter = ({ fontSize }: { fontSize?: number }) =>
  Math.max(NUMBER_DIAMETER, Math.round((fontSize ?? 0) * 2))

/** 라벨에 적는 글의 글꼴 설정과 내용 */
export const calloutFont = (callout: CalloutObject) =>
  callout.form === 'number'
    ? {
        content: String(callout.number),
        font: 'suit' as const,
        fontSize: callout.fontSize ?? defaultNumberFontSize(callout.number),
        bold: true,
        italic: false,
      }
    : {
        content: callout.content,
        font: 'suit' as const,
        fontSize: callout.fontSize,
        bold: false,
        italic: false,
      }

/**
 * 설명 상자를 글자 상자로 본 모습. 줄바꿈과 글 배치, 그림, 입력 칸을 글자
 * 상자와 같은 규칙으로 쓰기 위한 것이다. 글자 크기는 상자 크기와 상관없다.
 */
export function noteText(
  note: NoteCalloutObject,
  content = note.content,
): TextBoxObject {
  const border = borderPaint(note)
  const width = borderStrokeWidth(note)
  return {
    id: note.id,
    type: 'text',
    form: 'box',
    x: note.x,
    y: note.y,
    width: note.width,
    height: note.height,
    rotation: 0,
    content,
    font: 'suit',
    fontSize: note.fontSize,
    bold: false,
    italic: false,
    underline: false,
    align: 'left',
    color: note.color,
    colorOpacity: note.colorOpacity,
    padding: NOTE_PADDING,
    wrap: true,
    verticalAlign: 'top',
    background: note.background ?? COLORS.background,
    backgroundOpacity: note.backgroundOpacity ?? 100,
    // 두께가 0이면 테두리를 긋지 않는다.
    borderColor: width > 0 ? border.color : undefined,
    borderOpacity: border.opacity,
    borderWidth: width,
  }
}
