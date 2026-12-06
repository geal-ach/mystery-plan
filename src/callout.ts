/**
 * 콜아웃의 계산. 객체는 기준점과 라벨의 영역만 갖고, 연결선의 끝은 그릴 때마다
 * 여기에서 구한다.
 */
import { boundingBox, clamp, type Box } from './geometry'
import { TEXT_BOX_MIN } from './text'
import { COLORS, DETAIL_WIDTH } from './theme'
import type {
  CalloutObject,
  NoteCalloutObject,
  NumberCalloutObject,
  PlanObject,
  Point,
  TextBoxObject,
} from './types'

export const CALLOUT_NUMBER_RANGE = { min: 1, max: 999 }
/** 번호형 라벨(원)의 지름(도면 px) */
export const NUMBER_DIAMETER = 28
/** 처음 놓는 설명 상자의 크기와 줄일 수 있는 가장 작은 크기 */
export const NOTE_SIZE = { width: 160, height: 72 }
export const NOTE_MIN = TEXT_BOX_MIN
export const NOTE_PADDING = 8
export const NOTE_FONT_SIZE = 14
/** 연결선과 라벨 테두리의 굵기 */
export const CALLOUT_LINE_WIDTH = DETAIL_WIDTH
/** 기준점에 찍는 점의 반지름 */
export const DOT_RADIUS = 4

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

/** 기준점과 라벨을 모두 감싼 영역. 도면 안에 남아야 하는 범위다. */
export const calloutBounds = (callout: CalloutObject): Box =>
  boundingBox([
    callout.anchor,
    { x: callout.x, y: callout.y },
    { x: callout.x + callout.width, y: callout.y + callout.height },
  ])

/** 기준점의 점과 선 두께까지 눈에 보이게 차지하는 영역 */
export function calloutReach(callout: CalloutObject): Box {
  const { anchor } = callout
  const edge = DOT_RADIUS + CALLOUT_LINE_WIDTH / 2
  const label = labelBox(callout)
  return boundingBox([
    { x: anchor.x - edge, y: anchor.y - edge },
    { x: anchor.x + edge, y: anchor.y + edge },
    { x: label.x - CALLOUT_LINE_WIDTH / 2, y: label.y - CALLOUT_LINE_WIDTH / 2 },
    {
      x: label.x + label.width + CALLOUT_LINE_WIDTH / 2,
      y: label.y + label.height + CALLOUT_LINE_WIDTH / 2,
    },
  ])
}

/**
 * 기준점에서 라벨 가장자리까지의 직선. 번호형은 원 둘레에서, 설명형은 상자
 * 둘레에서 라벨 가운데를 향해 끝난다. 기준점이 라벨 안에 있으면 그을 선이 없다.
 */
export function leaderLine(callout: CalloutObject): [Point, Point] | null {
  const { anchor } = callout
  const label = labelBox(callout)
  const center = centerOf(label)
  const dx = center.x - anchor.x
  const dy = center.y - anchor.y

  if (callout.form === 'number') {
    const radius = label.width / 2
    const length = Math.hypot(dx, dy)
    if (length <= radius) return null
    return [
      anchor,
      {
        x: center.x - (dx / length) * radius,
        y: center.y - (dy / length) * radius,
      },
    ]
  }

  const inside =
    anchor.x >= label.x &&
    anchor.x <= label.x + label.width &&
    anchor.y >= label.y &&
    anchor.y <= label.y + label.height
  if (inside) return null
  // 기준점에서 가운데로 가는 선이 상자에 처음 닿는 자리
  const enter = (from: number, start: number, size: number, step: number) => {
    if (step === 0) return -Infinity
    const a = (start - from) / step
    const b = (start + size - from) / step
    return Math.min(a, b)
  }
  const t = clamp(
    Math.max(
      enter(anchor.x, label.x, label.width, dx),
      enter(anchor.y, label.y, label.height, dy),
    ),
    0,
    1,
  )
  return [anchor, { x: anchor.x + dx * t, y: anchor.y + dy * t }]
}

/** 번호가 세 자리면 원 안에 들어가게 줄인다. */
export const numberFontSize = (number: number) => (number > 99 ? 11 : 14)

/** 라벨에 적는 글의 글꼴 설정과 내용 */
export const calloutFont = (callout: CalloutObject) =>
  callout.form === 'number'
    ? {
        content: String(callout.number),
        font: 'suit' as const,
        fontSize: numberFontSize(callout.number),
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
export const noteText = (
  note: NoteCalloutObject,
  content = note.content,
): TextBoxObject => ({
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
  padding: NOTE_PADDING,
  wrap: true,
  verticalAlign: 'top',
  background: COLORS.background,
  backgroundOpacity: 100,
  borderColor: COLORS.line,
  borderWidth: CALLOUT_LINE_WIDTH,
})
