import {
  bendsOf,
  calloutBounds,
  calloutReach,
  defaultNumberFontSize,
  labelBox,
  labelEdge,
  MAX_BENDS,
  NOTE_FONT_SIZE,
  NOTE_SIZE,
  numberDiameter,
  NUMBER_DIAMETER,
} from './callout'
import { CONDUIT_KINDS, conduitReach } from './conduit'
/** 도면 객체의 생성과 변형. 모양이 성립하지 않으면 null을 돌려준다. */
import {
  attachOffset,
  axisLines,
  boundingBox,
  distance,
  canClosePolygon,
  clamp,
  midpoint,
  MIN_SIZE,
  samePoint,
  snapStep,
  toMoveDelta,
  snapPoint,
  type Attach,
  type Box,
  type SnapLines,
} from './geometry'
import {
  LIBRARY,
  libraryItem,
  type LibraryItem,
  type LibraryItemId,
} from './library'
import { BODY_SIZE, DEFAULT_BODY_POSE, EVIDENCE_SIZE } from './markerShapes'
import { BLOOD_SIZE } from './traceShapes'
import { footpathReach } from './footpath'
import { routeReach } from './route'
import { walkwayReach } from './walkway'
import {
  DEFAULT_OFFSET,
  dimensionOffset,
  dimensionReach,
  offsetNormal,
} from './dimension'
import { sightBounds, SIGHT_TURN } from './sight'
import {
  MARKER_KINDS,
  DEFAULT_FOOTPRINT,
  footprintStyle,
  isNumbered,
  markerBounds,
  normalizeAngle,
  sizeMarker,
} from './markers'
import type {
  CalloutForm,
  CalloutObject,
  DoorKind,
  DoorObject,
  FootpathObject,
  PathObject,
  RouteObject,
  WalkwayObject,
  ConduitKind,
  ConduitObject,
  DimensionMode,
  DimensionObject,
  SightObject,
  FreeTextObject,
  FurnitureObject,
  MarkerObject,
  NoteCalloutObject,
  ObjectType,
  Placement,
  PlacementDirection,
  PlanObject,
  Point,
  PolygonObject,
  RectObject,
  Size,
  SnapMode,
  TextBoxObject,
  TextObject,
  Tool,
  WallMaterial,
  WallObject,
  WindowKind,
  WindowObject,
  WindowOpenState,
} from './types'
import { regroup } from './groups'
import { symbolParts } from './symbols'
import {
  BORDER_WIDTH_RANGE,
  DEFAULT_BORDER_WIDTH,
  DEFAULT_FONT_SIZE,
  DEFAULT_PADDING,
  FONT_SIZE_RANGE,
  OPACITY_RANGE,
  PADDING_RANGE,
  TEXT_BOX_MIN,
  textSize,
  turnSize,
} from './text'
import { LINE_WIDTH_RANGE, OUTLINE_WIDTH } from './theme'

export const WALL_THICKNESS = 8

/** 속성 단에서 넣을 수 있는 범위 */
export const WALL_THICKNESS_RANGE = { min: 4, max: 40 }
export const DOOR_WIDTH_RANGE = { min: 40, max: 200 }
export const WINDOW_WIDTH_RANGE = { min: 20, max: 600 }

/** 창문 열림 상태. 첫째가 기본이다. */
export const WINDOW_OPEN_STATES: { state: WindowOpenState; name: string }[] = [
  { state: 'closed', name: '닫힘' },
  { state: 'ajar', name: '약간 열림' },
  { state: 'one', name: '한쪽 열림' },
]

/** 상태바와 도면 속성에 보여 주는 격자 스냅 이름 */
export const SNAP_NAMES: Record<SnapMode, string> = {
  full: '1격자',
  half: '0.5격자',
  quarter: '0.25격자',
  off: '꺼짐',
}

/** 문 종류. 첫째가 기본이다. width는 문틀 길이, depth는 벽에서 나오는 깊이 */
export const DOOR_KINDS: {
  kind: DoorKind
  name: string
  width: number
  depth: number
}[] = [
  { kind: 'swing', name: '여닫이', width: 80, depth: 80 },
  { kind: 'double', name: '쌍여닫이', width: 120, depth: 60 },
  { kind: 'sliding', name: '미닫이', width: 120, depth: 12 },
  { kind: 'folding', name: '접문', width: 120, depth: 30 },
]

/** 벽 재료. 첫째가 기본(지금 그림)이다. */
export const WALL_MATERIALS: { material: WallMaterial; name: string }[] = [
  { material: 'plain', name: '기본' },
  { material: 'brick', name: '벽돌' },
  { material: 'concrete', name: '콘크리트' },
  { material: 'block', name: '블록' },
]

/** 창문 종류. 첫째가 기본(지금 그림)이다. */
export const WINDOW_KINDS: {
  kind: WindowKind
  name: string
  width: number
  depth: number
}[] = [
  { kind: 'sliding', name: '미닫이', width: 120, depth: 12 },
  { kind: 'casement', name: '여닫이', width: 120, depth: 12 },
  { kind: 'small', name: '작은 창', width: 60, depth: 12 },
  { kind: 'full', name: '통창', width: 240, depth: 12 },
]

export const TYPE_LABELS: Record<ObjectType, string> = {
  rect: '사각형 영역',
  polygon: '다각형 영역',
  wall: '벽',
  door: '문',
  window: '창문',
  furniture: '가구',
  text: '텍스트',
  marker: '마커',
  footpath: '발자국 경로',
  route: '이동 경로',
  sight: '시야 범위',
  dimension: '치수선',
  walkway: '곡선 보행로',
  conduit: '배관',
  callout: '콜아웃',
}

/** 이름을 바꾸지 않은 객체의 이름. 라이브러리 물건은 물건 이름을 쓴다. */
const defaultLabel = (object: PlanObject) => {
  if (object.type === 'furniture') return libraryItem(object.symbol).name
  if (object.type === 'text' && object.form === 'box') return '텍스트 상자'
  if (object.type === 'marker') {
    const { label } = MARKER_KINDS[object.kind]
    return isNumbered(object) ? `${label} ${object.number}` : label
  }
  if (object.type === 'conduit') return CONDUIT_KINDS[object.kind].name
  if (object.type === 'callout') {
    return object.form === 'number' ? `콜아웃 ${object.number}` : '설명 콜아웃'
  }
  return TYPE_LABELS[object.type]
}

/** 화면에 보여 줄 객체 이름 */
export const objectLabel = (object: PlanObject) =>
  object.name ?? defaultLabel(object)

const newId = () => crypto.randomUUID()

export function createRect(
  a: Point,
  b: Point,
  id: string = newId(),
): RectObject | null {
  const box = boundingBox([a, b])
  if (box.width === 0 || box.height === 0) return null
  return { id, type: 'rect', ...box, rotation: 0 }
}

export function createPolygon(points: Point[]): PolygonObject | null {
  if (!canClosePolygon(points)) return null
  return {
    id: newId(),
    type: 'polygon',
    ...boundingBox(points),
    rotation: 0,
    points,
  }
}

/**
 * 열린 경로의 점과 영역. 이어서 같은 자리인 점은 하나로 치고, 점이 둘보다
 * 적으면 null이다.
 */
function openPath(points: Point[]) {
  const path = points
    .map(storedPoint)
    .filter((p, i, all) => i === 0 || !samePoint(p, all[i - 1]))
  if (path.length < 2) return null
  return { ...boundingBox(path), rotation: 0, points: path }
}

export function createFootpath(
  points: Point[],
  id: string = newId(),
): FootpathObject | null {
  const path = openPath(points)
  return path && { id, type: 'footpath', ...path, style: DEFAULT_FOOTPRINT }
}

export function createRoute(
  points: Point[],
  id: string = newId(),
): RouteObject | null {
  const path = openPath(points)
  return path && { id, type: 'route', ...path }
}

export function createWalkway(
  points: Point[],
  id: string = newId(),
): WalkwayObject | null {
  const path = openPath(points)
  return path && { id, type: 'walkway', ...path }
}

export function createConduit(
  points: Point[],
  kind: ConduitKind,
  id: string = newId(),
): ConduitObject | null {
  const path = openPath(points)
  return path && { id, type: 'conduit', kind, ...path }
}

/**
 * 스냅 특칙을 빌려 올 라이브러리 물건. 곡선 보행로는 직사각형 보행로처럼
 * 세밀하게 맞춘다. 특칙이 없으면 null이다.
 */
export const snapItemOf = (kind: string): LibraryItemId | null =>
  kind === 'walkway' ? 'sidewalk' : null

const storedOffset = (offset: number) =>
  offset === DEFAULT_OFFSET ? undefined : offset

/** 잰 두 점이 같은 자리면 null이다. */
export function createDimension(
  start: Point,
  end: Point,
  offset: number,
  id: string = newId(),
): DimensionObject | null {
  const a = storedPoint(start)
  const b = storedPoint(end)
  if (samePoint(a, b)) return null
  return {
    id,
    type: 'dimension',
    ...boundingBox([a, b]),
    rotation: 0,
    start: a,
    end: b,
    offset: storedOffset(offset),
  }
}

/** 잰 점 하나를 옮긴다. 두 점이 겹치면 null이다. */
export function moveMeasurePoint(
  dimension: DimensionObject,
  which: 'start' | 'end',
  to: Point,
): DimensionObject | null {
  const next = { ...dimension, [which]: storedPoint(to) }
  if (samePoint(next.start, next.end)) return null
  return { ...next, ...boundingBox([next.start, next.end]) }
}

export const setDimensionOffset = (
  dimension: DimensionObject,
  offset: number,
): DimensionObject => ({ ...dimension, offset: storedOffset(offset) })

/**
 * 표시 방식을 바꾼다. 떨어진 거리는 두고 부호만 맞춰, 치수선이 있던 쪽에
 * 남긴다. 부호는 정렬을 기준으로 맞추므로 여러 번 바꿔 되돌아와도 같다.
 */
export function setDimensionMode(
  dimension: DimensionObject,
  mode: DimensionMode | undefined,
): DimensionObject {
  const normal = offsetNormal(dimension, undefined)
  // 이 방식의 양수 쪽이 정렬의 양수 쪽과 같으면 1, 반대면 -1
  const side = (of: DimensionMode | undefined) =>
    of ? Math.sign(of === 'horizontal' ? normal.y : normal.x) || 1 : 1
  return setDimensionOffset(
    { ...dimension, mode },
    // -0은 0으로 둔다.
    dimensionOffset(dimension) * side(dimension.mode) * side(mode) + 0,
  )
}

/**
 * 라벨의 가운데를 at에 둔 콜아웃. 라벨이 도면 밖으로 나가면 안으로 밀어 넣는다.
 * number는 번호형일 때만 쓴다.
 */
export function createCallout(
  form: CalloutForm,
  anchor: Point,
  at: Point,
  number: number,
  canvas: Size,
  id: string = newId(),
): CalloutObject {
  const size =
    form === 'number'
      ? { width: NUMBER_DIAMETER, height: NUMBER_DIAMETER }
      : NOTE_SIZE
  const corner = storedPoint({
    x: clamp(at.x - size.width / 2, 0, Math.max(0, canvas.width - size.width)),
    y: clamp(
      at.y - size.height / 2,
      0,
      Math.max(0, canvas.height - size.height),
    ),
  })
  const base = {
    id,
    type: 'callout' as const,
    ...corner,
    ...size,
    rotation: 0,
    anchor: storedPoint(anchor),
  }
  return form === 'number'
    ? { ...base, form, number }
    : { ...base, form, content: '', fontSize: NOTE_FONT_SIZE }
}

/** 기준점만 to로 옮긴다. */
export const moveCalloutAnchor = (
  callout: CalloutObject,
  to: Point,
): CalloutObject => ({ ...callout, anchor: storedPoint(to) })

/**
 * 라벨을 가운데가 center가 되게 옮긴다. 기준점과 경유점은 그대로이고, 라벨이
 * 도면 밖으로 나가면 안으로 밀어 넣는다.
 */
export function moveCalloutLabel(
  callout: CalloutObject,
  center: Point,
  canvas: Size,
): CalloutObject {
  const { width, height } = callout
  return {
    ...callout,
    ...storedPoint({
      x: clamp(center.x - width / 2, 0, Math.max(0, canvas.width - width)),
      y: clamp(center.y - height / 2, 0, Math.max(0, canvas.height - height)),
    }),
  }
}

/** index번째 경유점을 to로 옮긴다. 그런 경유점이 없으면 null이다. */
export function moveCalloutBend(
  callout: CalloutObject,
  index: number,
  to: Point,
): CalloutObject | null {
  const bends = bendsOf(callout)
  if (index < 0 || index >= bends.length) return null
  return {
    ...callout,
    bends: bends.map((p, i) => (i === index ? storedPoint(to) : p)),
  }
}

/**
 * segment번째 구간(기준점에서 첫 경유점까지가 0번)에 경유점을 더한다. 직선이거나
 * 더 둘 수 없으면 null이다.
 */
export function insertCalloutBend(
  callout: CalloutObject,
  segment: number,
  at: Point,
): CalloutObject | null {
  const bends = bendsOf(callout)
  if (callout.leader !== 'bent' || bends.length >= MAX_BENDS) return null
  if (segment < 0 || segment > bends.length) return null
  return { ...callout, bends: bends.toSpliced(segment, 0, storedPoint(at)) }
}

/** index번째 경유점을 뺀다. 마지막 경유점을 빼도 꺾은선으로 남는다. */
export function removeCalloutBend(
  callout: CalloutObject,
  index: number,
): CalloutObject | null {
  const bends = bendsOf(callout)
  if (index < 0 || index >= bends.length) return null
  const next = bends.toSpliced(index, 1)
  return { ...callout, bends: next.length ? next : undefined }
}

/**
 * 글자 크기를 바꾼다. 번호형은 라벨이 그에 맞춰 가운데를 둔 채 커지거나 줄고,
 * 도면 밖으로 나가면 안으로 밀어 넣는다. 설명형은 상자 크기와 상관없다.
 */
export function setCalloutFontSize(
  callout: CalloutObject,
  size: number,
  canvas: Size,
): CalloutObject {
  const fontSize = within(Math.round(size), FONT_SIZE_RANGE)
  if (callout.form === 'note') return { ...callout, fontSize }
  const own = fontSize === defaultNumberFontSize(callout.number) ? undefined : fontSize
  const diameter = numberDiameter({ fontSize: own })
  return moveCalloutLabel(
    { ...callout, fontSize: own, width: diameter, height: diameter },
    {
      x: callout.x + callout.width / 2,
      y: callout.y + callout.height / 2,
    },
    canvas,
  )
}

/** 처음 꺾을 때 두는 경유점 간격이 이보다 가까우면 직각 대신 비켜 간다. */
const BEND_MIN_GAP = 8
const BEND_DETOUR = 24

/**
 * 직선을 꺾은선으로 바꿀 때의 첫 경유점. 라벨에 닿는 변 쪽으로 직각을 만들고,
 * 기준점과 라벨이 한 줄에 있어 직각이 되지 않으면 선 옆으로 비켜 둔다.
 */
function firstBend(callout: CalloutObject): Point {
  const { anchor } = callout
  const label = labelBox(callout)
  const center = { x: label.x + label.width / 2, y: label.y + label.height / 2 }
  const sideways = Math.abs(center.x - anchor.x) >= Math.abs(center.y - anchor.y)
  const corner = sideways
    ? { x: anchor.x, y: center.y }
    : { x: center.x, y: anchor.y }
  const usable =
    Math.hypot(corner.x - anchor.x, corner.y - anchor.y) >= BEND_MIN_GAP &&
    labelEdge(callout, corner) !== null
  if (usable) return storedPoint(corner)
  const mid = midpoint(anchor, center)
  return storedPoint(
    sideways
      ? { x: mid.x, y: Math.max(0, mid.y - BEND_DETOUR) }
      : { x: Math.max(0, mid.x - BEND_DETOUR), y: mid.y },
  )
}

/** 연결선 종류를 바꾼다. 꺾은선으로 바꾸면 경유점 하나로 시작한다. */
export function setCalloutLeader(
  callout: CalloutObject,
  leader: 'straight' | 'bent',
): CalloutObject {
  if (leader === 'straight') {
    return { ...callout, leader: undefined, bends: undefined }
  }
  if (callout.leader === 'bent') return callout
  return { ...callout, leader: 'bent', bends: [firstBend(callout)] }
}

export function createWall(
  start: Point,
  end: Point,
  id: string = newId(),
  kind = 0,
): WallObject | null {
  if (samePoint(start, end)) return null
  const points = [start, end]
  return {
    id,
    type: 'wall',
    ...boundingBox(points),
    rotation: 0,
    points,
    thickness: WALL_THICKNESS,
    material: (WALL_MATERIALS[kind] ?? WALL_MATERIALS[0]).material,
  }
}

/** 발자국 경로, 이동 경로, 곡선 보행로, 배관·덕트 */
export const isPath = (object: PlanObject): object is PathObject =>
  object.type === 'footpath' ||
  object.type === 'route' ||
  object.type === 'walkway' ||
  object.type === 'conduit'

/** 점을 끌어 모양을 바꾸는 객체: 벽(양 끝점), 다각형 영역, 경로 */
export type VertexObject = WallObject | PolygonObject | PathObject

export const hasVertices = (object: PlanObject): object is VertexObject =>
  object.type === 'wall' || object.type === 'polygon' || isPath(object)

/** 점을 더 뺄 수 없는 개수. 다각형은 셋, 벽과 열린 경로는 둘이다. */
const minPoints = (object: VertexObject) => (object.type === 'polygon' ? 3 : 2)

/**
 * 점을 더할 수 있는 변의 수. 다각형은 마지막 점과 첫 점도 변이고, 벽은 점을
 * 더하지 않는다.
 */
export const edgeCount = (object: VertexObject) =>
  object.type === 'wall'
    ? 0
    : object.type === 'polygon'
      ? object.points.length
      : object.points.length - 1

/**
 * 꼭짓점을 points로 바꾼 객체. 이웃한 점이 겹치거나(벽과 다각형은 끝과 처음도
 * 이웃이다), 다각형의 서로 다른 점이 3개 미만이 되면 null이다.
 */
function reshape<T extends VertexObject>(object: T, points: Point[]): T | null {
  const open = isPath(object)
  const doubled = points.some(
    (p, i) =>
      !(open && i === points.length - 1) &&
      samePoint(p, points[(i + 1) % points.length]),
  )
  if (doubled || (object.type === 'polygon' && !canClosePolygon(points))) {
    return null
  }
  return { ...object, points, ...boundingBox(points) }
}

/** 저장하는 자릿수(소수 둘째 자리)로 맞춘다. 저장했다 열어도 값이 같다. */
const storedPoint = ({ x, y }: Point): Point => ({
  x: Math.round(x * 100) / 100,
  y: Math.round(y * 100) / 100,
})

/** index번째 점만 옮긴다. */
export const moveVertex = <T extends VertexObject>(
  object: T,
  index: number,
  to: Point,
) =>
  reshape(
    object,
    object.points.map((p, i) => (i === index ? storedPoint(to) : p)),
  )

/** index번째 변(index번째 점에서 다음 점까지) 위에 점을 더한다. */
export const insertVertex = <T extends VertexObject>(
  object: T,
  index: number,
  at: Point,
) => reshape(object, object.points.toSpliced(index + 1, 0, storedPoint(at)))

/** index번째 점을 뺀다. 더 뺄 수 없으면 null이다. */
export const removeVertex = <T extends VertexObject>(object: T, index: number) =>
  object.points.length > minPoints(object)
    ? reshape(object, object.points.toSpliced(index, 1))
    : null

export const isFreeText = (object: PlanObject): object is FreeTextObject =>
  object.type === 'text' && object.form === 'free'

/** 크기 손잡이로 바꿀 수 있는 객체: 라이브러리 물건, 글자 상자, 마커, 창문 */
export const isResizable = (
  object: PlanObject,
): object is
  | FurnitureObject
  | TextBoxObject
  | NoteCalloutObject
  | MarkerObject
  | WalkwayObject
  | WindowObject
  | DoorObject =>
  (object.type === 'callout' && object.form === 'note') ||
  object.type === 'furniture' ||
  object.type === 'door' ||
  object.type === 'window' ||
  object.type === 'walkway' ||
  object.type === 'marker' ||
  (object.type === 'text' && object.form === 'box')

/** at을 왼쪽 위로 하는 빈 자유 글자. 글자를 넣기 전에는 도면에 없다. */
export function createText(at: Point, id: string = newId()): FreeTextObject {
  return {
    id,
    type: 'text',
    form: 'free',
    x: Math.round(at.x),
    y: Math.round(at.y),
    rotation: 0,
    content: '',
    font: 'suit',
    fontSize: DEFAULT_FONT_SIZE,
    bold: false,
    italic: false,
    underline: false,
    align: 'left',
  }
}

/**
 * 두 점을 모서리로 하는 빈 글자 상자. 끈 방향과 관계없이 왼쪽 위를 잡는다.
 * 최소 크기보다 작으면 null이다.
 */
export function createTextBox(
  a: Point,
  b: Point,
  id: string = newId(),
): TextBoxObject | null {
  const area = boundingBox([a, b])
  const width = Math.round(area.width)
  const height = Math.round(area.height)
  if (width < TEXT_BOX_MIN.width || height < TEXT_BOX_MIN.height) return null
  return {
    ...createText(area, id),
    form: 'box',
    width,
    height,
    padding: DEFAULT_PADDING,
    wrap: true,
    verticalAlign: 'top',
    backgroundOpacity: OPACITY_RANGE.max,
    borderWidth: DEFAULT_BORDER_WIDTH,
  }
}

/** 객체가 차지하는 영역. 자유 글자는 지금 내용과 글꼴로 계산한다. */
export function boundsOf(object: PlanObject): Box {
  if (object.type === 'marker') return markerBounds(object)
  if (object.type === 'sight') return sightBounds(object)
  if (object.type === 'callout') return calloutBounds(object)
  if (!isFreeText(object)) return object
  return {
    x: object.x,
    y: object.y,
    ...turnSize(textSize(object), object.rotation),
  }
}

/** 배치 방향에 대해 문 기호를 돌리는 각도 */
const DOOR_ROTATION: Record<PlacementDirection, number> = {
  0: 0,
  90: 270,
  180: 180,
  270: 90,
}

/**
 * 배치 지점은 문틀이 오는 변의 시작점이다. 방향 0에서 문틀은 위쪽 변이고
 * 문이 아래로 나온다. 종류마다 문틀 길이와 깊이가 다르며, 상자는
 * 방향 0·180은 너비×깊이, 90·270은 깊이×너비다.
 * 0·90은 왼쪽 위, 180은 왼쪽 아래, 270은 오른쪽 위가 배치 지점이다.
 */
export function createDoor(
  at: Point,
  { direction, flipped, kind }: Placement,
  id: string = newId(),
): DoorObject {
  const spec = DOOR_KINDS[kind] ?? DOOR_KINDS[0]
  const vertical = isVertical(direction)
  return {
    id,
    type: 'door',
    kind: spec.kind,
    x: direction === 270 ? at.x - spec.depth : at.x,
    y: direction === 180 ? at.y - spec.depth : at.y,
    width: vertical ? spec.depth : spec.width,
    height: vertical ? spec.width : spec.depth,
    rotation: DOOR_ROTATION[direction],
    doorWidth: spec.width,
    openDirection: flipped ? 'right' : 'left',
  }
}

/**
 * 배치 지점이 짧은 변의 가운데다. 방향 0의 왼쪽 변에서 시작해
 * 방향을 따라 위(90), 오른쪽(180), 아래(270) 변으로 돈다.
 * 격자선 위의 벽과 중심이 맞는다. 좌우 대칭이라 반전은 쓰지 않는다.
 */
export function createWindow(
  at: Point,
  { direction, kind }: Placement,
  id: string = newId(),
): WindowObject {
  const spec = WINDOW_KINDS[kind] ?? WINDOW_KINDS[0]
  const { width: length, depth } = spec
  const across = { x: at.x - depth / 2, width: depth, height: length }
  const along = { y: at.y - depth / 2, width: length, height: depth }
  const box = {
    0: { x: at.x, ...along },
    90: { y: at.y, ...across },
    180: { x: at.x - length, ...along },
    270: { y: at.y - length, ...across },
  }[direction]
  return {
    id,
    type: 'window',
    kind: spec.kind,
    openState: 'closed',
    ...box,
    rotation: direction,
  }
}

/**
 * 배치 지점(스냅 전)을 중심으로 영역을 잡은 뒤, 이동할 때와 같은 규칙으로
 * 영역 전체를 도면 안으로 제한하고 스냅 간격이나 도면 끝에 맞춘다.
 * 방향 90과 270에서는 너비와 높이가 바뀐다.
 */
export function createFurniture(
  item: LibraryItem,
  at: Point,
  { direction, flipped, step, canvas }: Placement,
  id: string = newId(),
): FurnitureObject {
  const turned = isVertical(direction)
  const width = turned ? item.height : item.width
  const height = turned ? item.width : item.height
  // at은 스냅하지 않은 배치 지점이다. 이동과 같은 규칙으로 모서리를 잡는다.
  const { x, y } = toMoveDelta(
    { x: 0, y: 0, width, height },
    { x: at.x - width / 2, y: at.y - height / 2 },
    canvas,
    step,
  )
  return {
    id,
    type: 'furniture',
    symbol: item.id,
    x,
    y,
    width,
    height,
    rotation: direction,
    flipped: item.flippable && flipped,
  }
}

/**
 * 배치 지점을 중심으로 만든 마커를 라이브러리 물건처럼 놓는다. 돌아간 뒤
 * 차지하는 영역을 도면 안으로 제한해 스냅한다.
 */
function settleMarker<T extends MarkerObject>(
  marker: T,
  { step, canvas }: Placement,
): T {
  const box = markerBounds(marker)
  const corner = toMoveDelta({ ...box, x: 0, y: 0 }, box, canvas, step)
  // 영역의 다듬은 좌표를 빼면 오차가 남으므로, 크기의 차이로 몸을 놓는다.
  return {
    ...marker,
    x: corner.x + (box.width - marker.width) / 2,
    y: corner.y + (box.height - marker.height) / 2,
  }
}

/** at을 중심으로 한 마커의 공통 값 */
const markerAt = (
  at: Point,
  { width, height }: Size,
  { direction }: Placement,
  id: string,
) => ({
  id,
  type: 'marker' as const,
  x: at.x - width / 2,
  y: at.y - height / 2,
  width,
  height,
  rotation: direction,
  hidden: false,
})

/** 시신 마커 */
export function createMarker(
  at: Point,
  placement: Placement,
  id: string = newId(),
): MarkerObject {
  return settleMarker(
    {
      ...markerAt(at, BODY_SIZE, placement, id),
      number: placement.number,
      kind: 'body' as const,
      style: 'solid' as const,
      pose: DEFAULT_BODY_POSE,
    },
    placement,
  )
}

/** 증거 마커 */
export function createEvidence(
  at: Point,
  placement: Placement,
  id: string = newId(),
): MarkerObject {
  return settleMarker(
    {
      ...markerAt(at, EVIDENCE_SIZE, placement, id),
      number: placement.number,
      kind: 'evidence' as const,
    },
    placement,
  )
}

/** 혈흔 마커 */
export function createBlood(
  at: Point,
  placement: Placement,
  id: string = newId(),
): MarkerObject {
  return settleMarker(
    {
      ...markerAt(at, BLOOD_SIZE, placement, id),
      kind: 'blood' as const,
      pattern: 'pool' as const,
    },
    placement,
  )
}

/** 발자국 마커. F로 뒤집어 놓으면 오른발이다. */
export function createFootprint(
  at: Point,
  placement: Placement,
  id: string = newId(),
): MarkerObject {
  const { style, size } = footprintStyle(DEFAULT_FOOTPRINT)
  return settleMarker(
    {
      ...markerAt(at, size, placement, id),
      kind: 'footprint' as const,
      style,
      flipped: placement.flipped,
    },
    placement,
  )
}

/** 클릭 한 번으로 놓는 객체. 배치 미리보기와 실제 배치가 같은 함수를 쓴다. */
export interface Placer {
  create: (at: Point, placement: Placement, id?: string) => PlanObject
  /** 반전하면 모양이 달라지는 객체인지(F키) */
  flippable: boolean
  /** 종류 이름. 둘 이상이면 Tab으로 순환한다. */
  kinds: string[]
}

/** 시야 범위. 놓는 지점이 바라보는 위치다. */
export function createSight(
  at: Point,
  { sightDirection }: Placement,
  id: string = newId(),
): SightObject {
  return { id, type: 'sight', x: at.x, y: at.y, rotation: sightDirection }
}

const TOOL_PLACERS: Partial<Record<Tool, Placer>> = {
  sight: { create: createSight, flippable: false, kinds: [] },
  door: {
    create: createDoor,
    flippable: true,
    kinds: DOOR_KINDS.map((k) => k.name),
  },
  window: {
    create: createWindow,
    flippable: false,
    kinds: WINDOW_KINDS.map((k) => k.name),
  },
  marker: { create: createMarker, flippable: false, kinds: [] },
  evidence: { create: createEvidence, flippable: false, kinds: [] },
  blood: { create: createBlood, flippable: false, kinds: [] },
  footprint: { create: createFootprint, flippable: true, kinds: [] },
}

const ITEM_PLACERS = new Map<LibraryItemId, Placer>(
  LIBRARY.map((item) => [
    item.id,
    {
      create: (at, placement, id) => createFurniture(item, at, placement, id),
      flippable: item.flippable,
      kinds: [],
    },
  ]),
)

/** 지금 도구의 종류(재료) 이름. 문·창문·벽 말고는 비어 있다. */
export const toolKinds = (tool: Tool): string[] =>
  tool === 'wall'
    ? WALL_MATERIALS.map((m) => m.name)
    : (TOOL_PLACERS[tool]?.kinds ?? [])

/** 지금 도구의 종류 개수. 종류가 없는 도구는 1이다. */
export const kindCount = (tool: Tool) => toolKinds(tool).length || 1

/**
 * 지금 도구로 놓는 객체. 배치 도구가 아니면 undefined다.
 * 같은 입력에는 같은 값을 돌려주므로 스토어 선택자로 쓸 수 있다.
 */
export function placerFor({
  tool,
  libraryItemId,
}: {
  tool: Tool
  libraryItemId: LibraryItemId | null
}): Placer | undefined {
  if (tool !== 'object') return TOOL_PLACERS[tool]
  return libraryItemId ? ITEM_PLACERS.get(libraryItemId) : undefined
}

/**
 * 물건을 놓거나 옮길 때의 스냅 간격. itemId는 라이브러리 물건이 아니면 null이다.
 * 이어 붙이는 물건(fineSnap)은 스냅이 켜져 있으면 늘 0.25격자에 맞춘다.
 */
export function stepFor(
  mode: SnapMode,
  gridSize: number,
  itemId: LibraryItemId | null,
) {
  const fine = itemId !== null && libraryItem(itemId).fineSnap
  return snapStep(fine && mode !== 'off' ? 'quarter' : mode, gridSize)
}

export const isVertical = (rotation: number) => rotation % 180 === 90

/** 바닥 층: 사각형·다각형 영역, 곡선 보행로, 영역형 물건 */
export const isGround = (object: PlanObject) =>
  object.type === 'rect' ||
  object.type === 'walkway' ||
  object.type === 'polygon' ||
  (object.type === 'furniture' && libraryItem(object.symbol).area)

/**
 * 아래에서 위로 그리는 순서. 바닥 층을 먼저 그리고 나머지를 그 위에 그린다.
 * 층 안에서는 놓인 순서이므로, 객체를 더해도 기존 객체끼리의 위아래는 같다.
 */
export const drawOrder = (objects: PlanObject[]): PlanObject[] => [
  ...objects.filter(isGround),
  ...objects.filter((object) => !isGround(object)),
]

/**
 * 이동할 때 도면 안에 남아야 하는 영역.
 * 창문은 배치할 때처럼 긴 방향의 가운데 선을 기준으로 한다.
 */
export function moveBounds(object: PlanObject): Box {
  // 시야는 바라보는 위치만 도면 안에 남기면 되고 부채꼴은 나갈 수 있다.
  if (object.type === 'sight') {
    return { x: object.x, y: object.y, width: 0, height: 0 }
  }
  if (object.type !== 'window') return boundsOf(object)
  if (isVertical(object.rotation)) {
    return { ...object, x: object.x + object.width / 2, width: 0 }
  }
  return { ...object, y: object.y + object.height / 2, height: 0 }
}

/**
 * 덧셈에서 생긴 부동소수점 오차를 없앤다.
 * 음수 좌표에서 격자로 옮기면 240이 239.99999999999997이 될 수 있다.
 */
const trimError = (value: number) =>
  Math.abs(value - Math.round(value)) < 1e-9 ? Math.round(value) : value

export function translateObject(object: PlanObject, delta: Point): PlanObject {
  const move = (p: Point) => ({
    x: trimError(p.x + delta.x),
    y: trimError(p.y + delta.y),
  })

  if (hasVertices(object)) {
    const points = object.points.map(move)
    return { ...object, points, ...boundingBox(points) }
  }
  // 치수선은 끌어 옮기지 않지만 복제·붙여넣기·정렬은 잰 점째 옮긴다.
  if (object.type === 'dimension') {
    const start = move(object.start)
    const end = move(object.end)
    return { ...object, start, end, ...boundingBox([start, end]) }
  }
  // 콜아웃은 라벨과 기준점이 함께 움직인다.
  if (object.type === 'callout') {
    return {
      ...object,
      ...move(object),
      anchor: move(object.anchor),
      ...(object.bends && { bends: object.bends.map(move) }),
    }
  }
  return { ...object, ...move(object) }
}

/** 놓인 뒤에 돌리거나 뒤집을 수 있는 객체. 사각형·다각형·벽은 모양이 좌표라 제외한다. */
type Turnable =
  | DoorObject
  | WindowObject
  | FurnitureObject
  | TextObject
  | MarkerObject

const isTurnable = (object: PlanObject): object is Turnable =>
  object.type === 'door' ||
  object.type === 'window' ||
  object.type === 'furniture' ||
  object.type === 'text' ||
  object.type === 'marker'

/** 영역을 도면 안으로 밀어 넣는 데 필요한 한 축의 이동량 */
const pushInside = (start: number, size: number, limit: number) =>
  Math.max(-start, Math.min(0, limit - (start + size)))

/** 마커를 angle로 돌린다. 도면 밖으로 나가면 안으로 밀어 넣는다. */
export function turnMarker(
  marker: MarkerObject,
  angle: number,
  canvas: Size,
): PlanObject {
  const turned = { ...marker, rotation: normalizeAngle(angle) }
  const box = markerBounds(turned)
  return translateObject(turned, {
    x: pushInside(box.x, box.width, canvas.width),
    y: pushInside(box.y, box.height, canvas.height),
  })
}

/**
 * 점을 감싼 영역의 중심을 축으로 점들을 시계 방향으로 angle도 돌린다. 각도는
 * 따로 두지 않고 돌린 점을 저장한다. 도면 밖으로 나가면 안으로 밀어 넣는다.
 */
export function turnPath(
  path: PathObject,
  angle: number,
  canvas: Size,
): PlanObject {
  const box = boundingBox(path.points)
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const radian = (angle * Math.PI) / 180
  const cos = Math.cos(radian)
  const sin = Math.sin(radian)
  const points = path.points.map((p) => {
    const dx = p.x - center.x
    const dy = p.y - center.y
    return storedPoint({
      x: center.x + dx * cos - dy * sin,
      y: center.y + dx * sin + dy * cos,
    })
  })
  const turned = { ...path, points, ...boundingBox(points) }
  return translateObject(turned, {
    x: keepAxis(true, turned.x, turned.width, canvas.width),
    y: keepAxis(true, turned.y, turned.height, canvas.height),
  })
}

/**
 * 중심을 기준으로 시계 방향 90도 돌린다. 돌릴 수 없는 객체는 null이다.
 * 도면 밖으로 나가면 안으로 밀어 넣는다(창문은 이동할 때처럼 중심선 기준).
 */
export function rotateObject(
  object: PlanObject,
  canvas: Size,
): PlanObject | null {
  if (isPath(object)) return turnPath(object, 90, canvas)
  if (object.type === 'sight') {
    return {
      ...object,
      rotation: normalizeAngle(object.rotation + SIGHT_TURN),
    }
  }
  if (!isTurnable(object)) return null
  if (object.type === 'marker') {
    return turnMarker(object, object.rotation + 90, canvas)
  }
  const { x, y, width, height } = boundsOf(object)
  const placed = {
    x: x + (width - height) / 2,
    y: y + (height - width) / 2,
    rotation: (object.rotation + 90) % 360,
  }
  // 자유 글자는 크기를 갖지 않으므로 자리와 각도만 바꾼다.
  const turned = isFreeText(object)
      ? { ...object, ...placed }
      : { ...object, ...placed, width: height, height: width }
  const box = moveBounds(turned)
  return translateObject(turned, {
    x: pushInside(box.x, box.width, canvas.width),
    y: pushInside(box.y, box.height, canvas.height),
  })
}

/** 좌우 반전(문은 열림 방향). 반전을 쓰지 않는 객체는 null이다. */
export function flipObject(object: PlanObject): PlanObject | null {
  if (object.type === 'door') {
    const openDirection = object.openDirection === 'left' ? 'right' : 'left'
    return { ...object, openDirection }
  }
  if (object.type === 'furniture' && libraryItem(object.symbol).flippable) {
    return { ...object, flipped: !object.flipped }
  }
  if (object.type === 'marker' && object.kind === 'footprint') {
    return { ...object, flipped: !object.flipped }
  }
  // 경로는 시작하는 발을 바꾼다. 왼발은 값을 두지 않는다.
  if (object.type === 'footpath') {
    return { ...object, startFoot: object.startFoot ? undefined : 'right' }
  }
  return null
}

/*
 * 속성 단의 편집. 놓인 객체 하나를 바꾼 새 객체를 돌려주며,
 * 바꿀 수 없는 값이면 null이다. 격자 스냅은 걸지 않는다.
 */

/** 이름을 비우거나 기본 이름과 같게 넣으면 기본 이름으로 돌아간다. */
export function renameObject(object: PlanObject, name: string): PlanObject {
  const next = name.trim()
  return {
    ...object,
    name: next && next !== defaultLabel(object) ? next : undefined,
  }
}

/** 위치를 바꾼다. 바꾼 축은 도면 안에 남게 밀어 넣는다. */
export function positionObject(
  object: PlanObject,
  axis: 'x' | 'y',
  value: number,
  canvas: Size,
): PlanObject {
  const along = (amount: number) =>
    axis === 'x' ? { x: amount, y: 0 } : { x: 0, y: amount }
  const moved = translateObject(object, along(value - object[axis]))
  const box = moveBounds(moved)
  const free = goesOutside(object.type)
  const push =
    axis === 'x'
      ? keepAxis(free, box.x, box.width, canvas.width)
      : keepAxis(free, box.y, box.height, canvas.height)
  return translateObject(moved, along(push))
}

/**
 * 가로로만 늘이는 물건에서 크기를 바꿀 수 없는 축. 돌린 물건은 가로세로가
 * 바뀌어 보이므로 화면의 세로 길이가 긴 방향이면 width가 고정된다.
 */
export const fixedSide = (object: PlanObject): 'width' | 'height' | null =>
  object.type === 'furniture' && libraryItem(object.symbol).stretch === 'x'
    ? isVertical(object.rotation)
      ? 'width'
      : 'height'
    : null

/** 크기를 속성 단에서 직접 고칠 수 있는 축인지 */
export const canSetSize = (object: PlanObject, side: 'width' | 'height') =>
  fixedSide(object) !== side &&
  // 문의 상자는 폭에서, 자유 글자의 영역은 글자 크기에서 정해진다.
  // 경로와 치수선의 크기는 점으로만 바꾼다. 폭이 0인 축은 늘릴 비율이 없다.
  // 창문의 긴 방향은 폭 칸이 맡는다.
  !(
    object.type === 'window' &&
    side === (isVertical(object.rotation) ? 'height' : 'width')
  ) &&
  object.type !== 'door' &&
  object.type !== 'dimension' &&
  object.type !== 'callout' &&
  !isPath(object) &&
  object.type !== 'sight' &&
  !isFreeText(object) &&
  object[side] > 0

/** 왼쪽 위를 두고 크기를 바꾼다. 도면 끝을 넘지 않는다. */
export function sizeObject(
  object: PlanObject,
  side: 'width' | 'height',
  value: number,
  canvas: Size,
): PlanObject | null {
  if (isFreeText(object) || !canSetSize(object, side)) return null
  if (object.type === 'marker') {
    const sized = sizeMarker(object, side, value, canvas)
    return turnMarker(sized, sized.rotation, canvas)
  }
  const axis = side === 'width' ? 'x' : 'y'
  const room =
    (goesOutside(object.type) ? OUTSIDE_SPAN - OUTSIDE_REACH : canvas[side]) -
    object[axis]
  const min =
    object.type === 'text'
      ? turnSize(TEXT_BOX_MIN, object.rotation)[side]
      : MIN_SIZE
  const size = clamp(value, min, Math.max(min, room))
  if (object.type !== 'polygon' && object.type !== 'wall') {
    return { ...object, [side]: size }
  }
  const start = object[axis]
  const ratio = size / object[side]
  const points = object.points.map((p) => ({
    ...p,
    [axis]: trimError(start + (p[axis] - start) * ratio),
  }))
  return { ...object, points, ...boundingBox(points) }
}

export const wallLength = (wall: WallObject) =>
  distance(wall.points[0], wall.points[1])

/**
 * 벽 길이를 바꾼다. 첫 점(그리기 시작한 점)을 두고 끝 점을 벽 방향으로
 * 옮긴다. 점을 둘 수 있는 틀은 벗어나지 않는다.
 */
export function setWallLength(
  object: PlanObject,
  value: number,
): PlanObject | null {
  if (object.type !== 'wall') return null
  const [start, end] = object.points
  const length = wallLength(object)
  const ux = (end.x - start.x) / length
  const uy = (end.y - start.y) / length
  const room = (from: number, dir: number) =>
    dir
      ? ((dir > 0 ? OUTSIDE_SPAN : 0) - OUTSIDE_REACH - from) / dir
      : Infinity
  const next = clamp(value, 1, Math.min(room(start.x, ux), room(start.y, uy)))
  const points = [
    start,
    {
      x: trimError(start.x + ux * next),
      y: trimError(start.y + uy * next),
    },
  ]
  return { ...object, points, ...boundingBox(points) }
}

export function setWallThickness(
  object: PlanObject,
  value: number,
): PlanObject | null {
  if (object.type !== 'wall') return null
  const { min, max } = WALL_THICKNESS_RANGE
  return { ...object, thickness: clamp(value, min, max) }
}

/**
 * 문 폭을 바꾼다. 문틀이 오는 변은 제자리에 두고, 여닫이와 쌍여닫이는
 * 깊이도 폭에 맞춰 바뀐다. 도면 밖으로 나가면 밀어 넣는다.
 */
export function setDoorWidth(
  object: PlanObject,
  value: number,
  canvas: Size,
): PlanObject | null {
  if (object.type !== 'door') return null
  const { min, max } = DOOR_WIDTH_RANGE
  const doorWidth = clamp(value, min, max)
  if (doorWidth === object.doorWidth) return object
  const spec =
    DOOR_KINDS.find((k) => k.kind === object.kind) ?? DOOR_KINDS[0]
  const swings = object.kind === 'swing' || object.kind === 'double'
  const depth = swings ? (spec.depth * doorWidth) / spec.width : spec.depth
  const vertical = isVertical(object.rotation)
  const width = vertical ? depth : doorWidth
  const height = vertical ? doorWidth : depth
  // 문틀은 회전 0에서 위, 90에서 오른쪽, 180에서 아래, 270에서 왼쪽 변이다.
  const x = object.rotation === 90 ? object.x + object.width - width : object.x
  const y =
    object.rotation === 180 ? object.y + object.height - height : object.y
  return {
    ...object,
    doorWidth,
    width,
    height,
    x: x + pushInside(x, width, canvas.width),
    y: y + pushInside(y, height, canvas.height),
  }
}

/** 창문의 긴 방향 길이 */
export const windowLength = (pane: WindowObject) =>
  isVertical(pane.rotation) ? pane.height : pane.width

/** 손잡이로 문 폭을 바꾼다. 끌지 않은 쪽 끝은 제자리다. */
export function dragDoorWidth(
  door: DoorObject,
  box: Box,
  dir: { dx: number; dy: number },
  canvas: Size,
) {
  const axis = isVertical(door.rotation) ? 'y' : 'x'
  const side = axis === 'y' ? 'height' : 'width'
  const { min, max } = DOOR_WIDTH_RANGE
  const length = clamp(box[side], min, max)
  const back = (axis === 'y' ? dir.dy : dir.dx) < 0
  const from = back
    ? { ...door, [axis]: door[axis] + door[side] - length }
    : door
  return setDoorWidth(from, length, canvas) as DoorObject
}

/** 창문 폭을 바꾼다. 시작 변을 두고, 도면 끝을 넘으면 밀어 넣는다. */
export function setWindowWidth(
  object: PlanObject,
  value: number,
  canvas: Size,
): PlanObject | null {
  if (object.type !== 'window') return null
  const { min, max } = WINDOW_WIDTH_RANGE
  const axis = isVertical(object.rotation) ? 'y' : 'x'
  const side = axis === 'y' ? 'height' : 'width'
  const length = clamp(value, min, Math.min(max, canvas[side]))
  if (length === object[side]) return object
  return {
    ...object,
    [side]: length,
    [axis]: object[axis] + pushInside(object[axis], length, canvas[side]),
  }
}

/** 글자 영역이 도면 밖으로 나가면 안으로 밀어 넣는다. */
export function fitText(text: TextObject, canvas: Size): TextObject {
  const box = boundsOf(text)
  return {
    ...text,
    x: text.x + pushInside(box.x, box.width, canvas.width),
    y: text.y + pushInside(box.y, box.height, canvas.height),
  }
}

/** 속성 단에서 바꾸는 글자의 값. 상자에만 있는 값은 상자에만 준다. */
export type TextPatch = Partial<Omit<TextBoxObject, 'id' | 'type' | 'form'>>

/** 범위 안의 값. 파일에는 소수 둘째 자리까지만 남으므로 미리 맞춘다. */
const within = (value: number, { min, max }: { min: number; max: number }) =>
  Math.round(clamp(value, min, max) * 100) / 100

/** 속성 단에서 글자의 내용이나 모양을 바꾼다. */
export function setText(
  object: PlanObject,
  patch: TextPatch,
  canvas: Size,
): PlanObject | null {
  if (object.type !== 'text') return null
  const next = { ...object, ...patch } as TextObject
  next.fontSize = within(next.fontSize, FONT_SIZE_RANGE)
  if (next.form === 'box') {
    next.padding = within(next.padding, PADDING_RANGE)
    next.backgroundOpacity = within(next.backgroundOpacity, OPACITY_RANGE)
    next.borderWidth = within(next.borderWidth, BORDER_WIDTH_RANGE)
  }
  return fitText(next, canvas)
}

/** 선 두께를 바꿀 수 있는 객체인지. 벽은 thickness가, 글자는 굵게가 맡는다. */
export const hasLineWidth = (object: PlanObject) =>
  object.type !== 'wall' &&
  object.type !== 'text' &&
  object.type !== 'marker' &&
  object.type !== 'footpath' &&
  object.type !== 'sight' &&
  object.type !== 'dimension'

export function setLineWidth(
  object: PlanObject,
  value: number,
): PlanObject | null {
  if (!hasLineWidth(object)) return null
  const width = within(value, LINE_WIDTH_RANGE)
  // 기본 두께는 값을 두지 않는다.
  return { ...object, strokeWidth: width === OUTLINE_WIDTH ? undefined : width }
}

/** 채우기 색을 줄 면이 있는 객체인지. 선으로만 된 객체는 없다. */
export function isFillable(object: PlanObject): boolean {
  switch (object.type) {
    case 'rect':
    case 'polygon':
    case 'window':
    case 'walkway':
    case 'conduit':
      return true
    case 'wall':
    case 'text':
    case 'footpath':
    case 'route':
    case 'sight':
    case 'dimension':
    case 'callout':
      return false
    case 'marker':
      return object.kind === 'body'
    case 'door':
      return object.kind === 'sliding'
    case 'furniture':
      return symbolParts(object.symbol).some(
        (part) => part.fill !== undefined && part.role !== 'trim',
      )
  }
}

/**
 * 객체를 delta만큼 옮긴 복제본. 이름·색·크기·종류 같은 속성은 그대로이고
 * id만 새로 만든다. 도면 밖으로 나가면 안으로 밀어 넣는다.
 */
export function cloneObject(
  object: PlanObject,
  delta: Point,
  canvas: Size,
): PlanObject {
  const moved = translateObject({ ...object, id: newId() }, delta)
  const box = moveBounds(moved)
  const free = goesOutside(object.type)
  return translateObject(moved, {
    x: keepAxis(free, box.x, box.width, canvas.width),
    y: keepAxis(free, box.y, box.height, canvas.height),
  })
}

/**
 * 객체가 눈에 보이게 차지하는 영역. 벽은 두께의 절반만큼 넓고, 발자국 경로는
 * 발자국까지다.
 */
export function reach(object: PlanObject): Box {
  if (object.type === 'footpath') return footpathReach(object)
  if (object.type === 'route') return routeReach(object)
  if (object.type === 'walkway') return walkwayReach(object)
  if (object.type === 'conduit') return conduitReach(object)
  if (object.type === 'dimension') return dimensionReach(object)
  if (object.type === 'callout') return calloutReach(object)
  const half = object.type === 'wall' ? object.thickness / 2 : 0
  const box = boundsOf(object)
  return {
    x: box.x - half,
    y: box.y - half,
    width: box.width + half * 2,
    height: box.height + half * 2,
  }
}

/** 두 점을 모서리로 하는 범위 상자에 닿은 객체의 id */
export function objectsTouching(
  objects: PlanObject[],
  a: Point,
  b: Point,
): string[] {
  const range = boundingBox([a, b])
  return objects
    .filter((object) => {
      const box = reach(object)
      return (
        box.x <= range.x + range.width &&
        box.x + box.width >= range.x &&
        box.y <= range.y + range.height &&
        box.y + box.height >= range.y
      )
    })
    .map((object) => object.id)
}

/*
 * 점으로 그리는 객체(벽, 다각형 영역, 경로)는 도면 밖에도 둘 수 있다. 도면 밖의
 * 자리는 아래의 넓은 틀 안으로만 제한한다. 틀의 크기는 파일이 받아들이는
 * 좌표와 길이를 넘지 않는다.
 */
const OUTSIDE_REACH = 3000
const OUTSIDE_SPAN = 10000

/** 객체 종류나 도구 이름으로, 도면 밖에 둘 수 있는지 */
export const goesOutside = (kind: string) =>
  [
    'wall',
    'polygon',
    'footpath',
    'route',
    'walkway',
    'conduit',
    'pipe',
    'duct',
  ].includes(kind)

const isInside = (box: Box, canvas: Size) =>
  box.x >= 0 &&
  box.y >= 0 &&
  box.x + box.width <= canvas.width &&
  box.y + box.height <= canvas.height

/** 틀의 왼쪽 위가 (0, 0)이 되게 옮기는 거리. 격자를 지키도록 격자의 배수다. */
export const outsideFrame = (gridSize: number) => {
  const by = Math.ceil(OUTSIDE_REACH / gridSize) * gridSize
  return {
    by,
    canvas: { width: OUTSIDE_SPAN, height: OUTSIDE_SPAN },
    targets: ({ x, y }: SnapLines): SnapLines => ({
      x: x.map((v) => v + by),
      y: y.map((v) => v + by),
    }),
  }
}

/**
 * 점을 찍거나 끌어 놓는 자리. 도면 안을 가리키면 도면 안의 규칙을 따르고,
 * 도면 밖을 가리키면 밖에 둘 수 있는 종류만 그 자리를 쓴다.
 */
export function drawingPoint(
  kind: string,
  raw: Point,
  canvas: Size,
  gridSize: number,
  step: number | null,
  attach?: Attach,
): Point {
  if (!goesOutside(kind) || isInside({ ...raw, width: 0, height: 0 }, canvas)) {
    return snapPoint(raw, canvas, step, attach)
  }
  const frame = outsideFrame(gridSize)
  const point = snapPoint(
    { x: raw.x + frame.by, y: raw.y + frame.by },
    frame.canvas,
    step,
    attach && { ...attach, targets: frame.targets(attach.targets) },
  )
  return { x: point.x - frame.by, y: point.y - frame.by }
}

/** 영역을 안에 남기는 데 필요한 이동량. 밖에 둘 수 있으면 넓은 틀을 쓴다. */
const keepAxis = (
  free: boolean,
  start: number,
  size: number,
  limit: number,
) =>
  free
    ? pushInside(start + OUTSIDE_REACH, size, OUTSIDE_SPAN)
    : pushInside(start, size, limit)

/** 여러 객체가 도면 안에 남아야 하는 영역을 모두 감싼 영역 */
const unionBounds = (objects: PlanObject[]): Box =>
  boundingBox(
    objects.map(moveBounds).flatMap((b) => [
      { x: b.x, y: b.y },
      { x: b.x + b.width, y: b.y + b.height },
    ]),
  )

/**
 * 고른 객체를 함께 옮길 이동량. 끄는 객체(anchor)를 하나를 옮길 때처럼
 * 맞추고, 함께 옮기는 객체가 도면 밖으로 나가지 않게 줄인다.
 */
export function groupMoveDelta(
  objects: PlanObject[],
  anchor: PlanObject,
  raw: Point,
  canvas: Size,
  mode: SnapMode,
  gridSize: number,
  attach?: Attach,
): Point {
  const step = stepFor(
    mode,
    gridSize,
    anchor.type === 'furniture' ? anchor.symbol : snapItemOf(anchor.type),
  )
  const box = snapBox(anchor)
  const target = { ...box, x: box.x + raw.x, y: box.y + raw.y }
  let delta: Point
  if (goesOutside(anchor.type) && !isInside(target, canvas)) {
    const frame = outsideFrame(gridSize)
    const shifted = translateObject(anchor, { x: frame.by, y: frame.by })
    delta = attach
      ? attachedDelta(shifted, raw, frame.canvas, step, {
          ...attach,
          targets: frame.targets(attach.targets),
        })
      : toMoveDelta(moveBounds(shifted), raw, frame.canvas, step)
  } else {
    delta = attach
      ? attachedDelta(anchor, raw, canvas, step, attach)
      : toMoveDelta(box, raw, canvas, step)
  }
  // 도면 안에 남아야 하는 객체가 함께 있으면 그 객체가 나가지 않게 줄인다.
  const bounded = objects.filter((o) => !goesOutside(o.type))
  return bounded.length
    ? toMoveDelta(unionBounds(bounded), delta, canvas, null)
    : delta
}

/** 함께 복제한다. 서로의 배치가 유지되도록 모두 같은 만큼 옮긴다. */
export function cloneObjects(
  objects: PlanObject[],
  offset: Point,
  canvas: Size,
): PlanObject[] {
  if (!objects.length) return []
  const bounded = objects.filter((o) => !goesOutside(o.type))
  const free = bounded.length === 0
  const box = unionBounds(free ? objects : bounded)
  const delta = {
    x: offset.x + keepAxis(free, box.x + offset.x, box.width, canvas.width),
    y: offset.y + keepAxis(free, box.y + offset.y, box.height, canvas.height),
  }
  // 복제본은 원본과 다른 새 묶음이다.
  return regroup(objects.map((object) => cloneObject(object, delta, canvas)))
}

/**
 * 복사한 객체들의 가운데를 at에 두고 붙인 복제본. 상대 위치는 그대로이고,
 * 첫 객체를 놓을 때처럼 지금 스냅 설정에 맞춘다.
 * 커서가 원본 위에 있으면 복제본이 기존 객체를 그대로 덮어 붙지 않은 것처럼
 * 보이므로, 그때는 한 격자씩 비켜 놓는다. 도면 끝에서 더 갈 수 없으면
 * 반대쪽으로 비킨다.
 */
export function pasteObjects(
  objects: PlanObject[],
  at: Point,
  canvas: Size,
  mode: SnapMode,
  gridSize: number,
  existing: PlanObject[],
): PlanObject[] {
  if (!objects.length) return []
  const box = unionBounds(objects)
  const delta = groupMoveDelta(
    objects,
    objects[0],
    {
      x: at.x - (box.x + box.width / 2),
      y: at.y - (box.y + box.height / 2),
    },
    canvas,
    mode,
    gridSize,
  )
  for (const way of [1, -1]) {
    for (let step = 0; step <= existing.length; step++) {
      const shift = way * step * gridSize
      const copies = cloneObjects(
        objects,
        { x: delta.x + shift, y: delta.y + shift },
        canvas,
      )
      if (!covers(copies[0], existing, gridSize)) return copies
    }
  }
  return cloneObjects(objects, delta, canvas)
}

/** 같은 종류·크기의 객체와 한 격자 안쪽으로 겹쳐 놓이는지 */
function covers(
  copy: PlanObject,
  existing: PlanObject[],
  gridSize: number,
): boolean {
  const a = boundsOf(copy)
  return existing.some((object) => {
    if (object.type !== copy.type) return false
    const b = boundsOf(object)
    return (
      Math.abs(a.x - b.x) < gridSize &&
      Math.abs(a.y - b.y) < gridSize &&
      Math.abs(a.width - b.width) < 1 &&
      Math.abs(a.height - b.height) < 1
    )
  })
}

export type AlignKind =
  | 'left'
  | 'center'
  | 'right'
  | 'top'
  | 'middle'
  | 'bottom'

/** 정렬마다 맞추는 축과, 영역 안에서 맞추는 자리(앞 0, 가운데 0.5, 끝 1) */
const ALIGNMENTS: Record<AlignKind, { axis: 'x' | 'y'; at: number }> = {
  left: { axis: 'x', at: 0 },
  center: { axis: 'x', at: 0.5 },
  right: { axis: 'x', at: 1 },
  top: { axis: 'y', at: 0 },
  middle: { axis: 'y', at: 0.5 },
  bottom: { axis: 'y', at: 1 },
}

const SIDE = { x: 'width', y: 'height' } as const

/**
 * 객체마다 axis 방향으로 옮길 거리를 받아 옮긴 목록. 옮길 것이 없으면
 * null이다. 격자 스냅은 걸지 않으며, 도면 밖으로는 내보내지 않는다.
 */
function shiftAlong(
  objects: PlanObject[],
  axis: 'x' | 'y',
  shifts: Map<string, number>,
  canvas: Size,
): PlanObject[] | null {
  const side = SIDE[axis]
  const along = (amount: number) => ({
    x: axis === 'x' ? amount : 0,
    y: axis === 'y' ? amount : 0,
  })
  let moved = false
  const next = objects.map((object) => {
    const shift = shifts.get(object.id) ?? 0
    if (Math.abs(shift) < 1e-6) return object
    const shifted = translateObject(object, along(shift))
    // 도면 가장자리의 벽 두께처럼 영역이 도면 밖까지면 안으로 밀어 넣는다.
    const box = moveBounds(shifted)
    const push = keepAxis(
      goesOutside(object.type),
      box[axis],
      box[side],
      canvas[side],
    )
    if (Math.abs(shift + push) < 1e-6) return object
    moved = true
    return translateObject(shifted, along(push))
  })
  return moved ? next : null
}

/**
 * 고른 객체들을 감싸는 영역의 변이나 가운데에 맞춘다. 하나만 골랐으면 도면
 * 전체의 변이나 가운데에 맞춘다.
 */
export function alignObjects(
  objects: PlanObject[],
  ids: string[],
  kind: AlignKind,
  canvas: Size,
): PlanObject[] | null {
  const targets = objects.filter((o) => ids.includes(o.id))
  if (targets.length < 1) return null
  const { axis, at } = ALIGNMENTS[kind]
  const side = SIDE[axis]
  const boxes = targets.map(reach)
  const alone = targets.length === 1
  const start = alone ? 0 : Math.min(...boxes.map((box) => box[axis]))
  const end = alone
    ? canvas[side]
    : Math.max(...boxes.map((box) => box[axis] + box[side]))
  const line = start + (end - start) * at
  return shiftAlong(
    objects,
    axis,
    new Map(
      targets.map((o, i) => [
        o.id,
        line - (boxes[i][axis] + boxes[i][side] * at),
      ]),
    ),
    canvas,
  )
}

/**
 * 가운데 자리 순서로 양끝 객체는 두고, 사이 객체를 간격이 같게 놓는다.
 * 셋 이상일 때만이다. 자리가 모자라면 간격이 음수가 되어 고르게 겹친다.
 */
export function distributeObjects(
  objects: PlanObject[],
  ids: string[],
  axis: 'x' | 'y',
  canvas: Size,
): PlanObject[] | null {
  const side = SIDE[axis]
  const items = objects
    .filter((o) => ids.includes(o.id))
    .map((o) => {
      const box = reach(o)
      return { id: o.id, start: box[axis], size: box[side] }
    })
    .sort((a, b) => a.start + a.size / 2 - (b.start + b.size / 2))
  if (items.length < 3) return null
  const first = items[0]
  const last = items[items.length - 1]
  const between = items.slice(1, -1)
  const filled = between.reduce((sum, item) => sum + item.size, 0)
  const gap =
    (last.start - (first.start + first.size) - filled) / (items.length - 1)

  const shifts = new Map<string, number>()
  let next = first.start + first.size + gap
  for (const item of between) {
    shifts.set(item.id, next - item.start)
    next += item.size + gap
  }
  return shiftAlong(objects, axis, shifts, canvas)
}

/**
 * 고른 객체들을 함께 delta만큼 옮긴 목록. 서로의 자리는 지키며, 도면 안에
 * 있어야 하는 객체가 하나라도 끝에 닿으면 거기서 멈춘다. 움직이지 못하면
 * null이다.
 */
export function nudgeObjects(
  objects: PlanObject[],
  ids: string[],
  delta: Point,
  canvas: Size,
): PlanObject[] | null {
  let { x, y } = delta
  // 이미 밖에 걸친 객체는 더 나가지 않는 쪽으로만 움직인다.
  const within = (v: number, start: number, size: number, limit: number) =>
    clamp(v, Math.min(0, -start), Math.max(0, limit - start - size))
  for (const object of objects) {
    if (!ids.includes(object.id) || goesOutside(object.type)) continue
    const box = moveBounds(object)
    x = within(x, box.x, box.width, canvas.width)
    y = within(y, box.y, box.height, canvas.height)
  }
  if (!x && !y) return null
  return objects.map((object) =>
    ids.includes(object.id) ? translateObject(object, { x, y }) : object,
  )
}

export type OrderMove = 'front' | 'forward' | 'backward' | 'back'

/**
 * 같은 층(바닥, 그 위) 안에서 객체의 그리는 순서를 바꾼 목록.
 * 더 옮길 수 없으면 null이다. 다른 층 객체의 자리는 그대로다.
 */
export function reorderObjects(
  objects: PlanObject[],
  ids: string[],
  move: OrderMove,
): PlanObject[] | null {
  const picked = new Set(ids)
  if (!objects.some((o) => picked.has(o.id))) return null
  // 층마다 고른 것들을 한 덩어리로 옮긴다. 덩어리 안의 순서는 그대로다.
  const layers = [true, false].map((ground) => {
    const layer = objects.filter((o) => isGround(o) === ground)
    const block = layer.filter((o) => picked.has(o.id))
    const rest = layer.filter((o) => !picked.has(o.id))
    if (!block.length) return layer
    const at = layer.indexOf(block[0])
    const before = layer.slice(0, at).filter((o) => !picked.has(o.id)).length
    const to = {
      front: rest.length,
      forward: Math.min(before + 1, rest.length),
      backward: Math.max(before - 1, 0),
      back: 0,
    }[move]
    return rest.toSpliced(to, 0, ...block)
  })
  const next = new Map(layers.map((l, i) => [i === 0, l]))
  const cursor = { true: 0, false: 0 }
  const result = objects.map((o) => {
    const ground = isGround(o)
    return next.get(ground)![cursor[String(ground) as 'true' | 'false']++]
  })
  return result.every((o, i) => o === objects[i]) ? null : result
}

/** 영역들의 변과 중앙선. 벽은 상자의 변이 끝점을 지난다. */
export const snapLines = (boxes: Box[]): SnapLines => ({
  x: boxes.flatMap((box) => axisLines(box.x, box.width)),
  y: boxes.flatMap((box) => axisLines(box.y, box.height)),
})

/**
 * 움직이는 객체가 붙임에 맞추는 영역. 벽에 대어 놓는 창문은 긴 방향의
 * 가운데 선, 문은 문틀 변만 맞추고 나머지는 상자 전체를 맞춘다.
 */
export function attachBox(object: PlanObject): Box {
  // 콜아웃은 가리키는 기준점이 맞는다.
  if (object.type === 'callout') {
    return { ...object.anchor, width: 0, height: 0 }
  }
  if (object.type !== 'door') return moveBounds(object)
  // 문틀은 회전 0에서 위, 90에서 오른쪽, 180에서 아래, 270에서 왼쪽 변이다.
  const { x, y, width, height, rotation } = object
  if (rotation === 0) return { x, y, width, height: 0 }
  if (rotation === 90) return { x: x + width, y, width: 0, height }
  if (rotation === 180) return { x, y: y + height, width, height: 0 }
  return { x, y, width: 0, height }
}

/**
 * 벽에서 문이 차지해 그리지 않는 구간. 벽 첫 점에서 끝 점 쪽으로 잰 거리이며,
 * 겹치는 구간은 합쳐 앞에서부터 늘어놓는다.
 * 문틀 변이 벽 띠 안에 나란히 놓인 문이 벽 위의 문이다. 미닫이는 상자가 얇아
 * 벽 중심선이 상자 안에 들어와도 벽 위로 본다. 문은 네 방향뿐이라
 * 비스듬한 벽에는 구간이 없다.
 */
export function wallGaps(
  wall: WallObject,
  doors: DoorObject[],
): [number, number][] {
  const [a, b] = wall.points
  const axis = a.y === b.y ? 'x' : a.x === b.x ? 'y' : null
  if (!axis) return []
  const [cross, size] =
    axis === 'x' ? (['y', 'width'] as const) : (['x', 'height'] as const)
  const sign = Math.sign(b[axis] - a[axis])
  const length = Math.abs(b[axis] - a[axis])
  const half = wall.thickness / 2

  const spans: [number, number][] = []
  for (const door of doors) {
    if (isVertical(door.rotation) !== (axis === 'y')) continue
    const onFrame = Math.abs(attachBox(door)[cross] - a[cross]) <= half
    const across = a[cross] - door[cross]
    const depth = cross === 'x' ? door.width : door.height
    const inside = door.kind === 'sliding' && across >= 0 && across <= depth
    if (!onFrame && !inside) continue
    const from = (door[axis] - a[axis]) * sign
    const to = (door[axis] + door[size] - a[axis]) * sign
    const span: [number, number] = [Math.min(from, to), Math.max(from, to)]
    if (span[1] > 0 && span[0] < length) spans.push(span)
  }

  const merged: [number, number][] = []
  for (const [start, end] of spans.sort((p, q) => p[0] - q[0])) {
    const last = merged[merged.length - 1]
    if (last && start <= last[1]) last[1] = Math.max(last[1], end)
    else merged.push([start, end])
  }
  return merged
}

/** 옮길 때 격자에 맞추는 영역. 콜아웃은 가리키는 기준점이 격자에 놓인다. */
const snapBox = (object: PlanObject): Box =>
  object.type === 'callout' ? attachBox(object) : moveBounds(object)

/** 한 축의 붙임 계산에 쓰는 값 */
interface Side {
  /** 맞추는 선들 (loose만큼 옮기기 전의 자리) */
  lines: number[]
  /** 도면 안에 남아야 하는 영역 */
  start: number
  size: number
  limit: number
}

const sides = (object: PlanObject, canvas: Size): { x: Side; y: Side } => {
  const lines = attachBox(object)
  const bounds = moveBounds(object)
  return {
    x: {
      lines: axisLines(lines.x, lines.width),
      start: bounds.x,
      size: bounds.width,
      limit: canvas.width,
    },
    y: {
      lines: axisLines(lines.y, lines.height),
      start: bounds.y,
      size: bounds.height,
      limit: canvas.height,
    },
  }
}

/**
 * 격자(onGrid)와 붙임 가운데 목표에 더 가까운 이동량. loose는 스냅하지 않은
 * 이동량이다. step이 없으면 붙임만 본다.
 */
function nearer(
  side: Side,
  loose: number,
  onGrid: number,
  step: number | null,
  targets: number[],
  threshold: number,
): number {
  const offset = attachOffset(
    side.lines.map((line) => line + loose),
    targets,
    threshold,
  )
  if (offset === null) return onGrid
  // 도면 밖으로 더 나가게 하는 붙임은 쓰지 않는다.
  const start = side.start + loose
  const next = start + offset
  const outside =
    next < Math.min(0, start) ||
    next + side.size > Math.max(side.limit, start + side.size)
  if (outside) return onGrid
  const closer = step === null || Math.abs(offset) <= Math.abs(onGrid - loose)
  return closer ? loose + offset : onGrid
}

/** 객체를 옮길 때의 이동량. 격자와 붙임 가운데 가까운 쪽이다. */
function attachedDelta(
  object: PlanObject,
  raw: Point,
  canvas: Size,
  step: number | null,
  { targets, threshold }: Attach,
): Point {
  const bounds = snapBox(object)
  const loose = toMoveDelta(bounds, raw, canvas, null)
  const onGrid = toMoveDelta(bounds, raw, canvas, step)
  const side = sides(object, canvas)
  return {
    x: nearer(side.x, loose.x, onGrid.x, step, targets.x, threshold),
    y: nearer(side.y, loose.y, onGrid.y, step, targets.y, threshold),
  }
}

/**
 * 배치할 객체. raw는 스냅하지 않은 지점, snapped는 격자에 맞춘 지점이다.
 * attach가 있으면 다른 객체의 변·중앙선에도 붙으며, 격자와 함께 걸리면
 * 가까운 쪽을 택한다.
 */
export function placeObject(
  create: Placer['create'],
  raw: Point,
  snapped: Point,
  placement: Placement,
  attach: Attach | undefined,
  id?: string,
): PlanObject {
  const onGrid = create(snapped, placement, id)
  if (!attach) return onGrid
  const loose = create(raw, { ...placement, step: null }, onGrid.id)
  const { canvas, step } = placement
  const { targets, threshold } = attach
  const side = sides(loose, canvas)
  const dx = onGrid.x - loose.x
  const dy = onGrid.y - loose.y
  return translateObject(loose, {
    x: nearer(side.x, 0, dx, step, targets.x, threshold),
    y: nearer(side.y, 0, dy, step, targets.y, threshold),
  })
}
