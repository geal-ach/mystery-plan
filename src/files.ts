import { pruneGroups } from './groups'
import { readHiddenIn } from './versions'
import {
  CALLOUT_BORDER_RANGE,
  CALLOUT_NUMBER_RANGE,
  defaultNumberFontSize,
  MAX_BENDS,
  NOTE_FONT_SIZE,
  NOTE_MIN,
  nextCalloutNumber,
  numberDiameter,
} from './callout'
import { CONDUIT_KINDS } from './conduit'
import { CELL_CM_RANGE } from './units'
/**
 * 도면 파일. 저장·열기와 자동 보관이 같은 JSON 형식을 쓴다.
 * 형식에 맞지 않는 내용은 받아들이지 않는다.
 */
import {
  DEFAULT_FOOT_SCALE,
  DEFAULT_STEP_GAP,
  FOOT_SCALE_RANGE,
  STEP_GAP_RANGE,
} from './footpath'
import {
  DEFAULT_DIMENSION_FONT,
  DEFAULT_OFFSET,
  DIMENSION_FONT_RANGE,
} from './dimension'
import { boundingBox } from './geometry'
import {
  DEFAULT_SIGHT_ANGLE,
  DEFAULT_SIGHT_DISTANCE,
  SIGHT_ANGLE_RANGE,
  SIGHT_DISTANCE_RANGE,
  SIGHT_OPACITY,
} from './sight'
import { DEFAULT_WALKWAY_WIDTH, WALKWAY_WIDTH_RANGE } from './walkway'
import { isFloorPattern, isFloorScale } from './floor'
import { isLibraryItemId } from './library'
import { LINK_KINDS, pruneLinks } from './links'
import { MAX_SHEET_NAME, MAX_SHEETS, sheetName as sheetTitle } from './sheets'
import {
  commonOf,
  MAX_SCENE_NAME,
  MAX_SCENES,
  sceneName,
  STATE_KEYS,
  stateKeysOf,
  stateOf,
} from './scenes'
import { canHaveRoof, ROOF_SHAPES } from './roof'
import { BODY_POSES, DEFAULT_BODY_POSE } from './markerShapes'
import { BLOOD_PATTERNS } from './traceShapes'
import {
  MARKER_KINDS,
  MARKER_NUMBER_RANGE,
  ARROW_LENGTH_RANGE,
  DEFAULT_ARROW_LENGTH,
  footprintStyle,
  nextMarkerNumber,
  normalizeAngle,
} from './markers'
import {
  createText,
  DOOR_KINDS,
  WALL_MATERIALS,
  WINDOW_KINDS,
  WINDOW_OPEN_STATES,
} from './objects'
import {
  BORDER_WIDTH_RANGE,
  DEFAULT_BORDER_WIDTH,
  DEFAULT_PADDING,
  FONT_SIZE_RANGE,
  MAX_TEXT_LENGTH,
  OPACITY_RANGE,
  PADDING_RANGE,
  TEXT_ALIGNS,
  TEXT_BOX_DEFAULT,
  TEXT_BOX_MIN,
  TEXT_FONTS,
  turnSize,
  VERTICAL_ALIGNS,
} from './text'
import { LINE_WIDTH_RANGE, OUTLINE_WIDTH } from './theme'
import type {
  BodyMarkerObject,
  DocumentSnapshot,
  BloodMarkerObject,
  FootpathObject,
  RouteObject,
  WalkwayObject,
  ConduitObject,
  CalloutObject,
  DimensionObject,
  Point,
  SightObject,
  FootprintMarkerObject,
  MarkerObject,
  PlanObject,
  Project,
  Link,
  Scene,
  SceneState,
  Sheet,
  TextObject,
} from './types'

const FORMAT = 'mystery-plan'
/** 버전 1은 도면 하나, 2는 시트 목록이다. 저장은 늘 2로 한다. */
const VERSION = 2

export const DEFAULT_PROJECT_NAME = '제목 없음'

/** 파일에서 받아들이는 도면 크기와 격자 간격. 벗어나면 맞지 않는 파일이다. */
export const CANVAS_RANGE = { min: 100, max: 4000 }
export const GRID_RANGE = { min: 4, max: 200 }
/** 파일 하나에 받아들이는 객체 수 */
export const MAX_OBJECTS = 5000
/** 다각형 하나의 꼭짓점 수 */
export const MAX_POLYGON_POINTS = 200
/** 객체의 좌표·크기·각도·두께가 벗어나면 안 되는 크기 */
const MAX_VALUE = 10000

/** 좌표와 크기는 소수 둘째 자리까지만 남긴다. */
const round = (_key: string, value: unknown) =>
  typeof value === 'number' ? Math.round(value * 100) / 100 : value

const serializeSheet = ({ id, name, objects, scenes }: Sheet) => ({
  id,
  name,
  // 시간대를 만들지 않은 시트에는 적지 않는다.
  ...(scenes.length && { scenes }),
  // 시야 범위는 위를 보는 방향(0)을 적지 않는다.
  objects: objects.map((o) =>
    o.type === 'sight' && o.rotation === 0
      ? { ...o, rotation: undefined }
      : o,
  ),
})

export const serialize = ({ project, sheets, links }: DocumentSnapshot) =>
  JSON.stringify(
    {
      format: FORMAT,
      version: VERSION,
      project,
      sheets: sheets.map(serializeSheet),
      ...(links.length && { links }),
    },
    round,
    2,
  )

type Data = Record<string, unknown>

const isData = (value: unknown): value is Data =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)
const isWithin = (value: unknown, { min, max }: { min: number; max: number }) =>
  isNumber(value) && value >= min && value <= max
const isText = (value: unknown) => typeof value === 'string'
const isCoordinate = (value: unknown) =>
  isWithin(value, { min: -MAX_VALUE, max: MAX_VALUE })
const isLength = (value: unknown) =>
  isWithin(value, { min: 0, max: MAX_VALUE })
const isPositiveLength = (value: unknown) => isLength(value) && value !== 0
const isOptionalText = (value: unknown) => value === undefined || isText(value)
const isOneOf = (value: unknown, allowed: readonly unknown[]) =>
  allowed.includes(value)
const isPoints = (value: unknown, min: number, max = Infinity) =>
  Array.isArray(value) &&
  value.length >= min &&
  value.length <= max &&
  value.every((p) => isData(p) && isCoordinate(p.x) && isCoordinate(p.y))

/** 글자를 뺀 객체 종류마다 더 있어야 하는 값. 글자는 readText가 읽는다. */
const EXTRA: Record<
  Exclude<PlanObject['type'], 'text' | 'sight'>,
  (o: Data) => boolean
> = {
  rect: () => true,
  polygon: (o) => isPoints(o.points, 3, MAX_POLYGON_POINTS),
  wall: (o) =>
    isPoints(o.points, 2, 2) &&
    isPositiveLength(o.thickness) &&
    isOneOf(
      o.material,
      WALL_MATERIALS.map((m) => m.material),
    ),
  door: (o) =>
    isOneOf(
      o.kind,
      DOOR_KINDS.map((k) => k.kind),
    ) &&
    isPositiveLength(o.doorWidth) &&
    isOneOf(o.openDirection, ['left', 'right']),
  window: (o) =>
    isOneOf(
      o.kind,
      WINDOW_KINDS.map((k) => k.kind),
    ) &&
    isOneOf(
      o.openState,
      WINDOW_OPEN_STATES.map((s) => s.state),
    ),
  furniture: (o) =>
    isLibraryItemId(o.symbol) && typeof o.flipped === 'boolean',
  // 경로의 설정은 readFootpath가 기본값으로 채운다.
  footpath: (o) => isPoints(o.points, 2, MAX_POLYGON_POINTS),
  route: (o) => isPoints(o.points, 2, MAX_POLYGON_POINTS),
  walkway: (o) => isPoints(o.points, 2, MAX_POLYGON_POINTS),
  conduit: (o) =>
    isOneOf(o.kind, Object.keys(CONDUIT_KINDS)) &&
    isPoints(o.points, 2, MAX_POLYGON_POINTS),
  // 두 점 말고는 readDimension이 기본값으로 채운다.
  dimension: (o) => isPoints([o.start, o.end], 2, 2),
  // 번호와 글은 readCallout이 기본값으로 채운다.
  callout: (o) =>
    isOneOf(o.form, ['number', 'note']) &&
    isPoints([o.anchor], 1, 1) &&
    (o.bends === undefined || isPoints(o.bends, 0, MAX_BENDS)),
  // 마커의 나머지 값은 readMarker가 기본값으로 채운다.
  marker: (o) =>
    o.kind === undefined || isOneOf(o.kind, Object.keys(MARKER_KINDS)),
}

const isObject = (o: unknown) =>
  isData(o) &&
  isText(o.id) &&
  [o.x, o.y, o.rotation].every(isCoordinate) &&
  [o.width, o.height].every(isLength) &&
  [o.name, o.strokeColor, o.fillColor].every(isOptionalText) &&
  (o.floor === undefined || isFloorPattern(o.floor)) &&
  (o.floorScale === undefined || isFloorScale(o.floorScale)) &&
  Object.hasOwn(EXTRA, String(o.type)) &&
  EXTRA[o.type as keyof typeof EXTRA](o)

/** 시야 범위는 크기가 없고 방향이 빠질 수 있어 따로 본다. */
const isSight = (o: unknown) =>
  isData(o) &&
  o.type === 'sight' &&
  isText(o.id) &&
  [o.x, o.y].every(isCoordinate) &&
  (o.rotation === undefined || isCoordinate(o.rotation)) &&
  isOptionalText(o.name)

/** 파일의 시야 범위. 빠지거나 잘못된 설정은 기본값으로 둔다. */
function readSight(sight: SightObject): SightObject {
  const setting = (
    value: unknown,
    { min, max }: { min: number; max: number },
    fallback: number,
  ) => {
    if (!isNumber(value)) return undefined
    const next = Math.min(max, Math.max(min, Math.round(value)))
    return next === fallback ? undefined : next
  }
  const opacity = isNumber(sight.colorOpacity)
    ? Math.min(100, Math.max(0, sight.colorOpacity))
    : SIGHT_OPACITY
  return {
    ...sight,
    name: sight.name?.trim() || undefined,
    rotation: normalizeAngle(sight.rotation ?? 0),
    angle: setting(sight.angle, SIGHT_ANGLE_RANGE, DEFAULT_SIGHT_ANGLE),
    distance: setting(
      sight.distance,
      SIGHT_DISTANCE_RANGE,
      DEFAULT_SIGHT_DISTANCE,
    ),
    color: /^#[0-9a-f]{6}$/i.test(String(sight.color))
      ? sight.color
      : undefined,
    colorOpacity: opacity === SIGHT_OPACITY ? undefined : opacity,
    occlusion: sight.occlusion === false ? false : undefined,
    hidden: sight.hidden === true ? true : undefined,
  }
}

/** 글자로 보여 줄 것이 없는 글자 객체에 넣는 내용 */
const EMPTY_TEXT = '텍스트'

/**
 * 파일의 글자 객체. 빠지거나 잘못된 값은 기본값으로 채워, 글자 하나 때문에
 * 파일을 못 여는 일이 없게 한다. used에 있는 id는 새로 붙인다.
 */
function readText(data: Data, used: Set<unknown>): TextObject {
  const base = createText({ x: 0, y: 0 })
  const pick = <T>(value: unknown, allowed: readonly T[], fallback: T) =>
    isOneOf(value, allowed) ? (value as T) : fallback
  const optional = (value: unknown) =>
    typeof value === 'string' ? value : undefined
  const coordinate = (value: unknown) =>
    isCoordinate(value) ? (value as number) : 0

  const id =
    typeof data.id === 'string' && data.id && !used.has(data.id)
      ? data.id
      : base.id
  used.add(id)
  const content =
    typeof data.content === 'string'
      ? data.content.replace(/\r\n?/g, '\n').slice(0, MAX_TEXT_LENGTH)
      : ''
  const within = (
    value: unknown,
    { min, max }: { min: number; max: number },
    fallback: number,
  ) => (isNumber(value) ? Math.min(max, Math.max(min, value)) : fallback)
  const color = (value: unknown) =>
    typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
      ? value
      : undefined

  const text = {
    ...base,
    id,
    name: optional(data.name),
    x: coordinate(data.x),
    y: coordinate(data.y),
    rotation: pick(data.rotation, [0, 90, 180, 270], 0),
    content: content.trim() ? content : EMPTY_TEXT,
    font: pick(
      data.font,
      TEXT_FONTS.map((f) => f.font),
      base.font,
    ),
    fontSize: within(data.fontSize, FONT_SIZE_RANGE, base.fontSize),
    bold: data.bold === true,
    italic: data.italic === true,
    underline: data.underline === true,
    align: pick(data.align, TEXT_ALIGNS, base.align),
    color: color(data.color),
    colorOpacity: readOpacity(data.colorOpacity),
  }
  if (data.form !== 'box') return text

  // 크기는 화면에서 차지하는 영역이라 90도·270도에서는 가로세로가 바뀐다.
  const min = turnSize(TEXT_BOX_MIN, text.rotation)
  const fallback = turnSize(TEXT_BOX_DEFAULT, text.rotation)
  const length = (side: 'width' | 'height') =>
    isLength(data[side])
      ? Math.max(min[side], data[side] as number)
      : fallback[side]
  return {
    ...text,
    form: 'box',
    width: length('width'),
    height: length('height'),
    padding: within(data.padding, PADDING_RANGE, DEFAULT_PADDING),
    wrap: data.wrap !== false,
    verticalAlign: pick(data.verticalAlign, VERTICAL_ALIGNS, 'top'),
    background: color(data.background),
    backgroundOpacity: within(
      data.backgroundOpacity,
      OPACITY_RANGE,
      OPACITY_RANGE.max,
    ),
    borderColor: color(data.borderColor),
    borderWidth: within(
      data.borderWidth,
      BORDER_WIDTH_RANGE,
      DEFAULT_BORDER_WIDTH,
    ),
    borderOpacity: readOpacity(data.borderOpacity),
  }
}

/** 파일의 투명도. 0~100으로 맞추며, 불투명하거나 숫자가 아니면 두지 않는다. */
const readOpacity = (value: unknown) =>
  isNumber(value) && value < OPACITY_RANGE.max
    ? Math.max(OPACITY_RANGE.min, value)
    : undefined

/** 파일의 선 두께. 범위로 맞추며, 기본 두께이거나 숫자가 아니면 두지 않는다. */
function readLineWidth(value: unknown) {
  if (!isNumber(value)) return undefined
  const { min, max } = LINE_WIDTH_RANGE
  const width = Math.min(max, Math.max(min, value))
  return width === OUTLINE_WIDTH ? undefined : width
}

/** 글자가 아닌 객체의 투명도와 선 두께만 다듬는다. 값이 없으면 그대로다. */
function readShape(data: PlanObject): PlanObject {
  // 모르는 벽 끝 모양은 둥근 끝이다.
  if (data.type === 'wall' && data.cap !== undefined && data.cap !== 'square') {
    return readShape({ ...data, cap: undefined })
  }
  const extra = ['strokeOpacity', 'fillOpacity', 'strokeWidth']
  if (!extra.some((key) => key in data)) return data
  return {
    ...data,
    strokeOpacity: readOpacity(data.strokeOpacity),
    fillOpacity: readOpacity(data.fillOpacity),
    strokeWidth:
      data.type === 'wall' ? undefined : readLineWidth(data.strokeWidth),
  }
}

/** 파일의 지붕 형태. 지붕이 없는 물건이거나 모르는 값이면 두지 않는다. */
function readRoof(data: PlanObject): PlanObject {
  if (data.type !== 'furniture' || !('roof' in data)) return data
  const known =
    canHaveRoof(data.symbol) && ROOF_SHAPES.some((r) => r.shape === data.roof)
  return { ...data, roof: known ? data.roof : undefined }
}

/** 파일의 발자국 경로. 빠지거나 잘못된 설정은 기본값으로 둔다. */
function readFootpath(path: FootpathObject): FootpathObject {
  const { min, max } = STEP_GAP_RANGE
  const gap = isNumber(path.stepGap)
    ? Math.min(max, Math.max(min, Math.round(path.stepGap)))
    : DEFAULT_STEP_GAP
  const scale = isNumber(path.footScale)
    ? Math.min(
        FOOT_SCALE_RANGE.max,
        Math.max(FOOT_SCALE_RANGE.min, Math.round(path.footScale)),
      )
    : DEFAULT_FOOT_SCALE
  return {
    ...path,
    ...boundingBox(path.points),
    name: undefined,
    rotation: 0,
    style: footprintStyle(path.style).style,
    stepGap: gap === DEFAULT_STEP_GAP ? undefined : gap,
    footScale: scale === DEFAULT_FOOT_SCALE ? undefined : scale,
    startFoot: path.startFoot === 'right' ? 'right' : undefined,
    color: /^#[0-9a-f]{6}$/i.test(String(path.color)) ? path.color : undefined,
    colorOpacity: readOpacity(path.colorOpacity),
    hidden: path.hidden === true ? true : undefined,
  }
}

/** 파일의 이동 경로. 선 두께는 readShape가 다듬는다. */
function readRoute(route: RouteObject): RouteObject {
  const name = route.name?.trim()
  return {
    ...route,
    ...boundingBox(route.points),
    name: name || undefined,
    rotation: 0,
    lineStyle: route.lineStyle === 'dashed' ? 'dashed' : undefined,
    arrows:
      route.arrows === 'each' || route.arrows === 'none'
        ? route.arrows
        : undefined,
    color: /^#[0-9a-f]{6}$/i.test(String(route.color))
      ? route.color
      : undefined,
    colorOpacity: readOpacity(route.colorOpacity),
    hidden: route.hidden === true ? true : undefined,
  }
}

/** 파일의 보행로 끝 모양. 각진 끝이거나 모르는 값이면 두지 않는다. */
const readEnd = (value: unknown) =>
  value === 'round' || value === 'joined' ? value : undefined

/** 파일의 곡선 보행로. 너비는 범위로 맞추고 기본이면 두지 않는다. */
function readWalkway(walkway: WalkwayObject): WalkwayObject {
  const { min, max } = WALKWAY_WIDTH_RANGE
  const width = isNumber(walkway.bandWidth)
    ? Math.min(max, Math.max(min, Math.round(walkway.bandWidth)))
    : DEFAULT_WALKWAY_WIDTH
  return {
    ...walkway,
    ...boundingBox(walkway.points),
    rotation: 0,
    bandWidth: width === DEFAULT_WALKWAY_WIDTH ? undefined : width,
    startEnd: readEnd(walkway.startEnd),
    finishEnd: readEnd(walkway.finishEnd),
  }
}

/** 파일의 배관·덕트. 너비는 종류의 범위로 맞추고 기본이면 두지 않는다. */
function readConduit(conduit: ConduitObject): ConduitObject {
  const { width: base, range } = CONDUIT_KINDS[conduit.kind]
  const width = isNumber(conduit.bandWidth)
    ? Math.min(range.max, Math.max(range.min, Math.round(conduit.bandWidth)))
    : base
  return {
    ...conduit,
    ...boundingBox(conduit.points),
    rotation: 0,
    bandWidth: width === base ? undefined : width,
  }
}

/** 파일의 치수선. 빠지거나 잘못된 설정은 기본값으로 둔다. */
function readDimension(dimension: DimensionObject): DimensionObject {
  const point = ({ x, y }: Point) => ({ x, y })
  const start = point(dimension.start)
  const end = point(dimension.end)
  const { mode, offset, fontSize, color } = dimension
  const size = isNumber(fontSize)
    ? Math.min(
        DIMENSION_FONT_RANGE.max,
        Math.max(DIMENSION_FONT_RANGE.min, Math.round(fontSize)),
      )
    : DEFAULT_DIMENSION_FONT
  return {
    ...dimension,
    ...boundingBox([start, end]),
    name: undefined,
    rotation: 0,
    start,
    end,
    mode: mode === 'horizontal' || mode === 'vertical' ? mode : undefined,
    offset:
      isCoordinate(offset) && offset !== DEFAULT_OFFSET ? offset : undefined,
    fontSize: size === DEFAULT_DIMENSION_FONT ? undefined : size,
    showArrows: dimension.showArrows === false ? false : undefined,
    showExtension: dimension.showExtension === false ? false : undefined,
    color: /^#[0-9a-f]{6}$/i.test(String(color)) ? color : undefined,
    colorOpacity: readOpacity(dimension.colorOpacity),
    hidden: dimension.hidden === true ? true : undefined,
  }
}

/**
 * 파일의 콜아웃. 번호형 라벨은 늘 정해진 크기라 가운데를 두고 맞추고, 번호가
 * 없거나 범위 밖이면 others의 번호형이 쓰지 않는 가장 작은 번호를 준다. 모양과
 * 색 설정은 모르는 값이면 기본으로 둔다.
 */
function readCallout(
  callout: CalloutObject,
  others: PlanObject[],
): CalloutObject {
  const point = ({ x, y }: Point) => ({ x, y })
  const bent = callout.leader === 'bent'
  const bends = bent && Array.isArray(callout.bends) ? callout.bends.map(point) : []
  const color = (value: unknown) =>
    typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : undefined
  const between = (value: unknown, { min, max }: { min: number; max: number }) =>
    isNumber(value) ? Math.min(max, Math.max(min, value)) : undefined
  const common = {
    ...callout,
    name: callout.name?.trim() || undefined,
    rotation: 0,
    anchor: point(callout.anchor),
    leader: bent ? ('bent' as const) : undefined,
    bends: bends.length ? bends : undefined,
    end:
      callout.end === 'none' || callout.end === 'arrow' ? callout.end : undefined,
    color: color(callout.color),
    colorOpacity: readOpacity(callout.colorOpacity),
    background: color(callout.background),
    backgroundOpacity: between(callout.backgroundOpacity, OPACITY_RANGE),
    borderColor: color(callout.borderColor),
    borderOpacity: readOpacity(callout.borderOpacity),
    borderWidth: between(callout.borderWidth, CALLOUT_BORDER_RANGE),
  }
  if (callout.form === 'number') {
    const { min, max } = CALLOUT_NUMBER_RANGE
    const numbered =
      Number.isInteger(callout.number) &&
      callout.number >= min &&
      callout.number <= max
    const number = numbered ? callout.number : nextCalloutNumber(others)
    // 자릿수에 맞춘 기본 크기와 같은 값은 두지 않는다.
    const size = between(callout.fontSize, FONT_SIZE_RANGE)
    const fontSize =
      size === undefined || Math.round(size) === defaultNumberFontSize(number)
        ? undefined
        : Math.round(size)
    // 라벨은 글자 크기가 정한 크기라 가운데를 두고 맞춘다.
    const diameter = numberDiameter({ fontSize })
    return {
      ...common,
      form: 'number',
      x: callout.x + (callout.width - diameter) / 2,
      y: callout.y + (callout.height - diameter) / 2,
      width: diameter,
      height: diameter,
      number,
      shape: callout.shape === 'square' ? ('square' as const) : undefined,
      fontSize,
    }
  }
  const { min, max } = FONT_SIZE_RANGE
  return {
    ...common,
    form: 'note',
    width: Math.max(NOTE_MIN.width, callout.width),
    height: Math.max(NOTE_MIN.height, callout.height),
    content:
      typeof callout.content === 'string'
        ? callout.content.replace(/\r\n?/g, '\n').slice(0, MAX_TEXT_LENGTH)
        : '',
    fontSize: isNumber(callout.fontSize)
      ? Math.min(max, Math.max(min, callout.fontSize))
      : NOTE_FONT_SIZE,
  }
}

/** 설명. 줄바꿈을 맞추고 길이를 자르며, 비어 있으면 두지 않는다. */
function readDescription(value: unknown) {
  if (typeof value !== 'string') return undefined
  const text = value.replace(/\r\n?/g, '\n').slice(0, MAX_TEXT_LENGTH)
  return text.trim() ? text : undefined
}

/** 파일의 혈흔·발자국. 번호와 설명은 두지 않는다. */
function readTrace(
  marker: BloodMarkerObject | FootprintMarkerObject,
): MarkerObject {
  const size =
    marker.kind === 'footprint'
      ? footprintStyle(marker.style).size
      : MARKER_KINDS.blood.size
  const common = {
    width: marker.width || size.width,
    height: marker.height || size.height,
    rotation: normalizeAngle(marker.rotation),
    hidden: marker.hidden === true,
    color: /^#[0-9a-f]{6}$/i.test(String(marker.color))
      ? marker.color
      : undefined,
    colorOpacity: readOpacity(marker.colorOpacity),
    number: undefined,
    description: undefined,
  }
  if (marker.kind === 'footprint') {
    return {
      ...marker,
      ...common,
      style: footprintStyle(marker.style).style,
      flipped: marker.flipped === true,
    }
  }
  const angle = isNumber(marker.directionAngle)
    ? normalizeAngle(marker.directionAngle)
    : 0
  const { min, max } = ARROW_LENGTH_RANGE
  const length = isNumber(marker.arrowLength)
    ? Math.min(max, Math.max(min, Math.round(marker.arrowLength)))
    : DEFAULT_ARROW_LENGTH
  return {
    ...marker,
    ...common,
    pattern:
      BLOOD_PATTERNS.find((p) => p.pattern === marker.pattern)?.pattern ??
      'pool',
    showDirection: marker.showDirection === true ? true : undefined,
    directionAngle: angle || undefined,
    arrowLength: length === DEFAULT_ARROW_LENGTH ? undefined : length,
  }
}

/**
 * 시신의 선 색과 면 색. 전에 저장한 한 가지 색(color)은 그때 칠하던 자리,
 * 실루엣이면 면, 외곽선이면 선으로 옮긴다.
 */
function bodyPaint(
  marker: PlanObject,
  color: string | undefined,
  opacity: number | undefined,
) {
  const solid = (marker as BodyMarkerObject).style !== 'outline'
  const old = color !== undefined || opacity !== undefined
  return {
    color: undefined,
    colorOpacity: undefined,
    strokeColor: marker.strokeColor ?? (old && !solid ? color : undefined),
    strokeOpacity:
      readOpacity(marker.strokeOpacity) ?? (solid ? undefined : opacity),
    fillColor: marker.fillColor ?? (old && solid ? color : undefined),
    fillOpacity:
      readOpacity(marker.fillOpacity) ?? (solid ? opacity : undefined),
  }
}

/**
 * 파일의 마커. 빠지거나 잘못된 값은 기본값으로 채운다. 번호가 없으면
 * others의 같은 종류가 쓰지 않는 가장 작은 번호를 준다.
 */
function readMarker(data: PlanObject, others: PlanObject[]): MarkerObject {
  const marker = data as MarkerObject
  if (marker.kind === 'blood' || marker.kind === 'footprint') {
    return readTrace(marker)
  }
  const kind = marker.kind ?? 'body'
  const { size } = MARKER_KINDS[kind]
  const { min, max } = MARKER_NUMBER_RANGE
  const numbered =
    Number.isInteger(marker.number) &&
    marker.number >= min &&
    marker.number <= max
  const common = {
    number: numbered ? marker.number : nextMarkerNumber(others, kind),
    description: readDescription(marker.description),
    hidden: marker.hidden === true,
    color: /^#[0-9a-f]{6}$/i.test(String(marker.color))
      ? marker.color
      : undefined,
    colorOpacity: readOpacity(marker.colorOpacity),
  }
  if (marker.kind === 'evidence') {
    // 증거 표지는 정사각이고 90도 단위로만 돈다.
    const side = marker.width || marker.height || size.width
    const turned = [0, 90, 180, 270].includes(marker.rotation)
    return {
      ...marker,
      width: side,
      height: side,
      rotation: turned ? marker.rotation : 0,
      ...common,
    }
  }
  return {
    ...marker,
    kind: 'body',
    width: marker.width || size.width,
    height: marker.height || size.height,
    rotation: normalizeAngle(marker.rotation),
    style: marker.style === 'outline' ? 'outline' : 'solid',
    pose: BODY_POSES.some((p) => p.pose === marker.pose)
      ? marker.pose
      : DEFAULT_BODY_POSE,
    ...common,
    ...bodyPaint(marker, common.color, common.colorOpacity),
    hideNumber:
      (marker as BodyMarkerObject).hideNumber === true ? true : undefined,
  }
}

const isTextData = (o: unknown): o is Data => isData(o) && o.type === 'text'

const isProject = (p: unknown) =>
  isData(p) &&
  isText(p.name) &&
  isWithin(p.gridSize, GRID_RANGE) &&
  isData(p.canvas) &&
  isWithin(p.canvas.width, CANVAS_RANGE) &&
  isWithin(p.canvas.height, CANVAS_RANGE) &&
  (p.cellCm === undefined || isWithin(p.cellCm, CELL_CM_RANGE))

const isValid = (o: unknown) => isTextData(o) || isSight(o) || isObject(o)

/** 검사를 통과한 객체 하나를 읽는다. 마커 번호를 줄 때는 others를 피한다. */
function readObject(data: unknown, used: Set<unknown>) {
  return isTextData(data)
    ? readText(data, used)
    : readRoof(readShape(data as PlanObject))
}

/** 종류마다의 설정을 채운다. */
function readSettings(o: PlanObject, others: PlanObject[]): PlanObject {
  if (o.type === 'marker') return readMarker(o, others)
  if (o.type === 'footpath') return readFootpath(o)
  if (o.type === 'route') return readRoute(o)
  if (o.type === 'walkway') return readWalkway(o)
  if (o.type === 'conduit') return readConduit(o)
  if (o.type === 'sight') return readSight(o)
  if (o.type === 'dimension') return readDimension(o)
  if (o.type === 'callout') return readCallout(o, others)
  return o
}

/** 파일의 시간대. 없으면 빈 목록이고, 형식에 맞지 않으면 null이다. */
function readScenes(value: unknown): Scene[] | null {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > MAX_SCENES) return null
  const valid = value.every(
    (s) => isData(s) && isText(s.id) && s.id !== '' && isText(s.name),
  )
  if (!valid) return null
  const scenes = (value as Scene[]).map(({ id, name }, i) => ({
    id,
    name: name.trim().slice(0, MAX_SCENE_NAME) || sceneName(i + 1),
  }))
  return new Set(scenes.map((s) => s.id)).size === scenes.length
    ? scenes
    : null
}

/** 상태 값이 객체의 것과 같은 종류인지. 글자는 객체 검사가 값을 보지 않는다. */
const isStateValue = (key: (typeof STATE_KEYS)[number], value: unknown) =>
  key === 'x' || key === 'y' || key === 'rotation'
    ? isCoordinate(value)
    : key === 'width' || key === 'height'
      ? isLength(value)
      : true

/**
 * 한 시간대의 상태가 온전한지. 객체에 있는 위치·크기·모양은 상태에도 모두
 * 있어야 한다. 치수선의 간격(offset)과 콜아웃의 경유점(bends)만은 없을 수 있다.
 */
const isWholeState = (raw: Data, state: Data) =>
  stateKeysOf(raw.type).every((key) =>
    state[key] === undefined
      ? key === 'offset' || key === 'bends' || raw[key] === undefined
      : isStateValue(key, state[key]),
  )

/**
 * 객체의 시간대별 상태. 상태를 입힌 객체를 객체와 같은 방식으로 검사하고
 * 다듬는다. states가 아예 없으면 모든 시간대에 같은 모습으로 있는 것으로 보고,
 * 일부 시간대만 있으면 나머지에는 없는 것이다. 손상되었으면 이유를 돌려준다.
 */
function readStates(
  raw: Data,
  read: PlanObject,
  scenes: Scene[],
): Record<string, SceneState> | string {
  const states: Record<string, SceneState> = {}
  if (raw.states === undefined) {
    for (const { id } of scenes) states[id] = stateOf(read)
    return states
  }
  const given = raw.states
  if (!isData(given) || !Object.keys(given).length) {
    return '시간대 상태가 비어 있거나 형식이 잘못되었습니다.'
  }
  if (!refersTo(given, scenes)) return UNKNOWN_SCENE
  for (const { id, name } of scenes) {
    if (!Object.hasOwn(given, id)) continue
    const broken = `‘${name}’ 시간대의 상태가 불완전하거나 손상되었습니다.`
    const state = given[id]
    if (!isData(state) || !isWholeState(raw, state)) return broken
    const variant: Data = commonOf(raw)
    for (const key of stateKeysOf(raw.type)) {
      if (state[key] !== undefined) variant[key] = state[key]
    }
    if (!isValid(variant)) return broken
    const next = stateOf(
      readSettings(readObject(variant, new Set()), []),
    )
    states[id] = { ...next, hidden: state.hidden === true ? true : undefined }
  }
  return states
}

const UNKNOWN_SCENE = '시간대 상태가 없는 시간대를 가리킵니다.'

/** 상태가 가리키는 시간대가 모두 있는지 */
const refersTo = (states: Data, scenes: Scene[]) =>
  Object.keys(states).every((key) => scenes.some(({ id }) => id === key))

interface SheetData extends Data {
  id: string
  name: string
  objects: unknown[]
}

const isSheetData = (s: unknown): s is SheetData =>
  isData(s) &&
  typeof s.id === 'string' &&
  s.id !== '' &&
  typeof s.name === 'string' &&
  Array.isArray(s.objects)

/** 파일의 시트 목록. 버전 1은 도면 전체가 시트 한 장이다. */
function sheetsData(data: Data): SheetData[] | null {
  const first = {
    id: crypto.randomUUID(),
    name: sheetTitle(1),
    objects: data.objects,
    scenes: data.scenes,
  }
  const sheets =
    data.version === 1
      ? [first]
      : data.version === VERSION
        ? data.sheets
        : null
  if (!Array.isArray(sheets) || !sheets.every(isSheetData)) return null
  return sheets.length && sheets.length <= MAX_SHEETS ? sheets : null
}

/**
 * 끝 모양을 시간대마다 두던 때 저장한 콜아웃은 공통 값이 비어 있을 수 있다.
 * 그럼 상태에 적힌 끝 모양 가운데 첫 번째를 공통 값으로 옮겨 잃지 않게 한다.
 */
function withSharedEnd(object: unknown): unknown {
  if (!isData(object) || object.type !== 'callout') return object
  if (object.end !== undefined || !isData(object.states)) return object
  const found = Object.values(object.states).find(
    (state) => isData(state) && state.end !== undefined,
  )
  return isData(found) ? { ...object, end: found.end } : object
}

/**
 * 객체 검사를 마친 시트 하나를 읽는다. 형식에 맞지 않으면 null이고, 시간대
 * 상태가 손상되었으면 이유를 돌려준다.
 */
function readSheet(
  data: SheetData,
  index: number,
  used: Set<unknown>,
): Sheet | string | null {
  const objects = data.objects.map(withSharedEnd)
  const scenes = readScenes(data.scenes)
  if (!scenes) return null
  const name =
    data.name.trim().slice(0, MAX_SHEET_NAME) || sheetTitle(index + 1)
  const list: PlanObject[] = objects.map((o) => readObject(o, used))
  // 번호가 없는 마커가 다른 마커의 번호를 피하도록 모두 읽은 뒤에 다듬는다.
  list.forEach((o, i) => {
    list[i] = readSettings(o, list)
  })
  for (const [i, o] of list.entries()) {
    const raw = objects[i] as Data
    const next = { ...o }
    delete next.states
    const hiddenIn = readHiddenIn(raw.hiddenIn)
    if (hiddenIn) next.hiddenIn = hiddenIn
    else delete next.hiddenIn
    if (typeof raw.groupId === 'string' && raw.groupId) {
      next.groupId = raw.groupId
    } else delete next.groupId
    // 마커의 숨김은 readMarker가 읽었다.
    if (next.type !== 'marker') {
      if (raw.hidden === true) next.hidden = true
      else delete next.hidden
    }
    const damaged = (reason: string) => `‘${name}’ 시트: ${reason}`
    if (scenes.length > 1) {
      const states = readStates(raw, next, scenes)
      if (typeof states === 'string') return damaged(states)
      next.states = states
    } else if (
      // 시간대가 하나 이하면 상태는 쓰지 않지만, 없는 시간대를 가리키면
      // 시간대 목록이 어긋난 파일이다.
      raw.states !== undefined &&
      !(isData(raw.states) && refersTo(raw.states, scenes))
    ) {
      return damaged(UNKNOWN_SCENE)
    }
    list[i] = next
  }
  return { id: data.id, name, objects: pruneGroups(list), scenes }
}

const isLink = (l: unknown): l is Link =>
  isData(l) &&
  typeof l.id === 'string' &&
  typeof l.a === 'string' &&
  typeof l.b === 'string' &&
  LINK_KINDS.some(({ kind }) => kind === l.kind)

/** 라이브러리에서 뺀 물건과 대신 읽을 물건 */
const REPLACED_SYMBOLS: Record<string, string> = {
  sofa_3: 'sofa_square',
  plant: 'pot_small',
  plant_small: 'pot_small',
  plant_big: 'pot_large',
  sink: 'washbasin_square',
  fridge: 'fridge_basic',
  wardrobe: 'wardrobe_rail_1',
  wardrobe_single: 'wardrobe_rail_1',
  tv: 'tv_stand',
  entry_door_basic: 'svg:entry_door_swing_90',
}

/**
 * 옛 TV는 스탠드형 TV의 기본 크기(120×8)로 읽는다. 늘려 읽으면 패널이
 * 찌그러지므로 가운데를 맞춰 기본 크기로 바꾼다.
 */
function toDefaultTv(box: unknown) {
  if (!isData(box)) return
  const { x, y, width, height, rotation } = box
  if (
    typeof x !== 'number' ||
    typeof y !== 'number' ||
    typeof width !== 'number' ||
    typeof height !== 'number'
  ) {
    return
  }
  // 방향 90·270은 가로세로가 바뀐 모습이 상자의 크기다.
  const turned = rotation === 90 || rotation === 270
  const w = turned ? 8 : 120
  const h = turned ? 120 : 8
  box.x = x + (width - w) / 2
  box.y = y + (height - h) / 2
  box.width = w
  box.height = h
}

/** 새 물건에 문 개폐 반경이 더해진 옛 물건 */
const WITHOUT_SWING = new Set(['fridge', 'wardrobe'])

/**
 * 옛 냉장고와 옷장에는 문 앞의 개폐 반경이 없었다. 몸체는 제자리에 두고 문 쪽으로
 * 깊이를 두 배로 늘린다. 값이 숫자가 아니면 두어 검사에서 걸리게 한다.
 */
function addSwingDepth(box: unknown) {
  if (!isData(box)) return
  const { x, y, width, height, rotation } = box
  if (
    typeof x !== 'number' ||
    typeof y !== 'number' ||
    typeof width !== 'number' ||
    typeof height !== 'number'
  ) {
    return
  }
  // 방향 0은 문이 아래, 90은 왼쪽, 180은 위, 270은 오른쪽이다.
  if (rotation === 90 || rotation === 270) box.width = width * 2
  else box.height = height * 2
  if (rotation === 90) box.x = x - width
  if (rotation === 180) box.y = y - height
}

/**
 * 외짝 옷장은 좁고 깊어 늘리면 모양이 찌그러지므로 옷장 1단의 기본 크기(문
 * 개폐 반경까지 120×120)로 읽는다. 뒷면은 제자리에 두고 가운데를 맞춘다.
 */
function toDefaultWardrobe(box: unknown) {
  if (!isData(box)) return
  const { x, y, width, height, rotation } = box
  if (
    typeof x !== 'number' ||
    typeof y !== 'number' ||
    typeof width !== 'number' ||
    typeof height !== 'number'
  ) {
    return
  }
  const size = 120
  // 방향 0은 뒷면이 위, 90은 오른쪽, 180은 아래, 270은 왼쪽이다.
  const alongX = rotation === 90 || rotation === 270
  box.x = alongX
    ? rotation === 90
      ? x + width - size
      : x
    : x + (width - size) / 2
  box.y = alongX
    ? y + (height - size) / 2
    : rotation === 180
      ? y + height - size
      : y
  box.width = size
  box.height = size
}

/** 옛 물건을 새 물건으로 바꾼다. 검사와 시간대 읽기보다 먼저 한다. */
function replaceSymbol(data: unknown) {
  if (!isData(data) || data.type !== 'furniture') return
  const { symbol, states } = data
  const reshape =
    symbol === 'wardrobe_single'
      ? toDefaultWardrobe
      : symbol === 'tv'
        ? toDefaultTv
        : typeof symbol === 'string' && WITHOUT_SWING.has(symbol)
        ? addSwingDepth
        : null
  if (reshape) {
    reshape(data)
    if (isData(states)) Object.values(states).forEach(reshape)
  }
  if (typeof symbol === 'string' && Object.hasOwn(REPLACED_SYMBOLS, symbol)) {
    data.symbol = REPLACED_SYMBOLS[symbol]
  }
}

/**
 * 파일 내용을 도면으로 읽는다. 형식에 맞지 않으면 null이다. 사용자에게 알릴
 * 이유가 있으면 explain으로 넘긴다.
 */
export function parseDocument(
  text: string,
  explain?: (reason: string) => void,
): DocumentSnapshot | null {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  if (!isData(data) || data.format !== FORMAT) return null
  const { project } = data
  const raw = sheetsData(data)
  if (!isProject(project) || !raw) return null
  const all = raw.flatMap((sheet) => sheet.objects)
  all.forEach(replaceSymbol)
  if (all.length > MAX_OBJECTS || !all.every(isValid)) return null
  // 글자의 id가 다른 객체와 겹치면 글자 쪽에 새 id를 붙인다.
  const used = new Set<unknown>(
    all.filter((o) => !isTextData(o)).map((o) => (o as PlanObject).id),
  )
  const sheets: Sheet[] = []
  for (const [index, entry] of raw.entries()) {
    const sheet = readSheet(entry, index, used)
    if (!sheet) return null
    if (typeof sheet === 'string') {
      explain?.(sheet)
      return null
    }
    sheets.push(sheet)
  }
  // 시트와 객체의 id는 프로젝트 전체에서 겹치지 않는다.
  const ids = sheets.flatMap((sheet) => sheet.objects.map((o) => o.id))
  if (new Set(ids).size !== ids.length) return null
  if (new Set(sheets.map((s) => s.id)).size !== sheets.length) return null
  const links = data.links ?? []
  if (!Array.isArray(links) || !links.every(isLink)) return null
  // 대상이 없는 연결은 버린다.
  const kept = pruneLinks(
    links.map(({ id, kind, a, b }) => ({ id, kind, a, b })),
    sheets,
  )
  return { project: project as Project, sheets, links: kept }
}

/** 파일 이름에 쓸 수 없는 글자를 바꾼다. */
const safeName = (name: string) => name.replace(/[\\/:*?"<>|]/g, '_').trim()

/** 시트 이름을 주면 "도면이름_시트이름"이 된다. */
export const fileName = (
  projectName: string,
  extension: string,
  ...parts: (string | undefined)[]
) => {
  const base = safeName(projectName) || DEFAULT_PROJECT_NAME
  const suffix = parts.map((p) => (p ? `_${safeName(p)}` : '')).join('')
  return `${base}${suffix}.${extension}`
}

/** 만든 내용을 파일로 내려받는다. */
export function downloadFile(content: Blob, name: string) {
  const url = URL.createObjectURL(content)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  // 내려받기가 시작된 뒤에 주소를 없앤다.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const downloadDocument = (doc: DocumentSnapshot) =>
  downloadFile(
    new Blob([serialize(doc)], { type: 'application/json' }),
    fileName(doc.project.name, 'json'),
  )

/** 계정별로 나누기 전의 보관 키. 처음 로그인한 계정으로 옮기고 비운다. */
const LEGACY_KEY = 'mystery-plan:document'

const storageKey = (userId: string) => `${LEGACY_KEY}:${userId}`

/** 읽지 못한 보관 내용을 옮겨 두는 키의 앞부분. 뒤에 계정과 시각이 붙는다. */
const BACKUP_PREFIX = 'mystery-plan:backup:'

export type Autosave =
  | { status: 'none' }
  | { status: 'ok'; doc: DocumentSnapshot }
  /** 읽지 못했다. backupKey가 null이면 백업도 만들지 못했다. */
  | { status: 'broken'; backupKey: string | null }

/**
 * 이전 보관본을 이 계정의 키로 옮긴다. 계정에 이미 보관본이 있으면 두 쪽 다
 * 그대로 둔다. 저장 공간이 두 벌을 담지 못할 수 있어 먼저 지우고 쓰며,
 * 쓰지 못하면 되돌려 놓는다.
 */
function adoptLegacy(userId: string) {
  const text = localStorage.getItem(LEGACY_KEY)
  if (text === null || localStorage.getItem(storageKey(userId)) !== null) return
  localStorage.removeItem(LEGACY_KEY)
  try {
    localStorage.setItem(storageKey(userId), text)
  } catch (error) {
    localStorage.setItem(LEGACY_KEY, text)
    throw error
  }
}

/**
 * 이 계정으로 브라우저에 보관한 마지막 작업. 읽을 수 없는 내용은 백업 키로
 * 옮긴다. 자동 보관은 백업 키를 쓰지 않으므로 백업은 덮어써지지 않는다.
 */
export function loadAutosave(userId: string): Autosave {
  try {
    adoptLegacy(userId)
    const text = localStorage.getItem(storageKey(userId))
    if (text === null) return { status: 'none' }
    const doc = parseDocument(text)
    if (doc) return { status: 'ok', doc }
    const backupKey = `${BACKUP_PREFIX}${userId}:${new Date().toISOString()}`
    localStorage.setItem(backupKey, text)
    localStorage.removeItem(storageKey(userId))
    return { status: 'broken', backupKey }
  } catch {
    return { status: 'broken', backupKey: null }
  }
}

/**
 * 이 계정의 보관본에 든 도면의 이름. 보관본을 옮기거나 지우지 않고 들여다만 본다.
 * 없거나 읽을 수 없으면 null이다.
 */
export function peekAutosave(userId: string): string | null {
  try {
    const text = localStorage.getItem(storageKey(userId))
    return text === null ? null : (parseDocument(text)?.project.name ?? null)
  } catch {
    return null
  }
}

/** 보관에 실패하면(저장 공간 부족, 저장소 차단) false다. */
export function writeAutosave(userId: string, doc: DocumentSnapshot): boolean {
  try {
    localStorage.setItem(storageKey(userId), serialize(doc))
    return true
  } catch {
    return false
  }
}

/** 이 계정의 마지막 작업 보관본을 지운다. */
export function clearAutosave(userId: string) {
  try {
    localStorage.removeItem(storageKey(userId))
  } catch {
    // 지우지 못하면 다음에 열었을 때 그대로 남아 있을 뿐이다.
  }
}
