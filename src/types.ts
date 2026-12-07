import type { LibraryItemId } from './library'
import type { BodyPose } from './markerShapes'
import type { BloodPattern, FootprintStyle } from './traceShapes'

export type ObjectType =
  | 'rect'
  | 'polygon'
  | 'wall'
  | 'door'
  | 'window'
  | 'furniture'
  | 'text'
  | 'marker'
  | 'footpath'
  | 'route'
  | 'sight'
  | 'dimension'
  | 'walkway'
  | 'conduit'
  | 'callout'

/** 'object'는 라이브러리에서 고른 물건을 놓는 도구다. */
export type Tool =
  | 'select'
  | 'rect'
  | 'polygon'
  | 'wall'
  | 'door'
  | 'window'
  | 'text'
  | 'textbox'
  /** 시신 마커 */
  | 'marker'
  /** 증거 마커 */
  | 'evidence'
  /** 혈흔 마커 */
  | 'blood'
  /** 발자국 마커 */
  | 'footprint'
  /** 발자국 경로 */
  | 'footpath'
  /** 이동 경로 */
  | 'route'
  /** 시야 범위 */
  | 'sight'
  /** 곡선 보행로 */
  | 'walkway'
  /** 선형 배관 */
  | 'pipe'
  /** 선형 덕트 */
  | 'duct'
  /** 도면에 남기지 않는 거리 측정 */
  | 'ruler'
  /** 치수선 */
  | 'dimension'
  /** 번호형 콜아웃 */
  | 'callout'
  /** 설명형 콜아웃 */
  | 'calloutNote'
  | 'object'

/** 객체를 놓을 방향(도, 시계 방향) */
export type PlacementDirection = 0 | 90 | 180 | 270

/** 놓기 전에 정하는 값. 이미 놓인 객체의 편집과는 무관하다. */
export interface Placement {
  direction: PlacementDirection
  /** 시야 범위를 놓을 방향(도, 15도 단위) */
  sightDirection: number
  /** 좌우가 비대칭인 객체를 뒤집어 놓는다. */
  flipped: boolean
  /** 현재 스냅 간격(px). 스냅이 꺼져 있으면 null이다. */
  step: number | null
  /** 문·창문의 종류 번호(Tab으로 순환). 종류가 없는 도구에서는 0이다. */
  kind: number
  /** 도면 크기. 라이브러리 물건은 이 안에만 놓인다. */
  canvas: Size
  /** 새 마커에 줄 번호 */
  number: number
}

/** 스냅 단위: 1격자, 0.5격자, 0.25격자, 끔 */
export type SnapMode = 'full' | 'half' | 'quarter' | 'off'

export interface Point {
  x: number
  y: number
}

/** 영역 채우기 무늬: 정사각 타일, 엇갈린 타일, 마름모 타일, 나무 판자 */
export type FloorPattern = 'square' | 'brick' | 'diamond' | 'wood'
/** 무늬 한 칸의 크기를 격자 몇 칸으로 할지 */
export type FloorScale = 0.5 | 1 | 2

/** 공개용·작가용·해설용 도면 */
export type Version = 'public' | 'author' | 'solution'

/**
 * 모든 도면 객체의 공통 필드. rotation 단위는 도(degree).
 * x, y는 방향을 반영해 화면에서 차지하는 영역의 왼쪽 위다.
 */
export interface ObjectCore<T extends ObjectType = ObjectType> {
  id: string
  type: T
  name?: string
  x: number
  y: number
  rotation: number
  /** 속성 단에서 고른 색. 없으면 기본색이다. */
  strokeColor?: string
  fillColor?: string
  /** 선·채우기 투명도 0~100. 없으면 100(불투명)이다. */
  strokeOpacity?: number
  fillOpacity?: number
  /**
   * 바닥 무늬. 영역(사각형·다각형)과 바닥 층 영역 물건만 가진다. 없으면 단색이다.
   */
  floor?: FloorPattern
  /** 무늬 크기 배율(격자 칸 기준). 없으면 1칸이다. */
  floorScale?: FloorScale
  /**
   * 외곽선 두께 1~10(도면 px). 없으면 2다. 세부선은 같은 비율로 따라간다.
   * 벽(thickness를 쓴다)과 글자에는 쓰지 않는다.
   */
  strokeWidth?: number
  /**
   * 숨긴 객체는 편집 화면에서 흐리게 보이고 그림 내보내기에서 빠진다.
   * 마커·경로·시야·치수선 말고는 시간대에서 숨긴 경우에만 생긴다.
   */
  hidden?: boolean
  /** 이 객체가 보이지 않는 도면 버전. 없으면 모든 버전에 보인다. */
  hiddenIn?: Version[]
  /** 같은 값을 가진 객체끼리 한 묶음이다. 시간대와 상관없고, 묶지 않았으면 없다. */
  groupId?: string
  /** 시간대 id별 상태. 시간대가 둘 이상일 때만 있고, 없는 시간대에는 없다. */
  states?: Record<string, SceneState>
}

/** 한 시간대에서의 위치·회전·크기·표시. 종류에 따라 있는 값만 담는다. */
export interface SceneState {
  x: number
  y: number
  rotation: number
  width?: number
  height?: number
  points?: Point[]
  start?: Point
  end?: Point
  anchor?: Point
  /** 콜아웃 꺾은선의 경유점 */
  bends?: Point[]
  offset?: number
  doorWidth?: number
  hidden?: true
}

/** 사용자가 이름을 붙이는 장면 */
export interface Scene {
  id: string
  name: string
}

/** 도면 한 장. 객체와 시간대를 따로 갖는다. */
export interface Sheet {
  id: string
  name: string
  objects: PlanObject[]
  /** 시간대. 비어 있으면 시간대를 만들지 않은 시트다. */
  scenes: Scene[]
}

/** 계단, 엘리베이터, 출입구, 통로 */
export type LinkKind = 'stairs' | 'elevator' | 'entrance' | 'passage'

/** 두 물건의 연결. a, b는 객체 id다. */
export interface Link {
  id: string
  kind: LinkKind
  a: string
  b: string
}

/** 영역의 크기를 값으로 갖는 객체. width, height도 방향을 반영한다. */
export interface BaseObject<T extends ObjectType = ObjectType>
  extends ObjectCore<T> {
  width: number
  height: number
}

export type RectObject = BaseObject<'rect'>

/** 점을 이어 모양을 만드는 객체의 틀. x, y, width, height는 점을 감싼 영역이다. */
export interface PointsObject<T extends ObjectType> extends BaseObject<T> {
  points: Point[]
}

export type PolygonObject = PointsObject<'polygon'>

/** 점을 따라 발자국이 좌우로 번갈아 찍히는 경로. 발은 저장하지 않는다. */
export interface FootpathObject extends PointsObject<'footpath'> {
  style: FootprintStyle
  /** 진행 방향으로 다음 발까지의 거리(도면 px). 기본값이면 두지 않는다. */
  stepGap?: number
  /** 발 크기 배율(%). 100이면 두지 않는다. */
  footScale?: number
  /** 첫 발. 왼발이면 두지 않는다. */
  startFoot?: 'right'
  color?: string
  colorOpacity?: number
  hidden?: true
}

/**
 * 인물의 동선. 점을 이은 선에 시작점 원과 화살표를 그리고, 이름이 있으면
 * 시작점 옆에 쓴다. 선 두께는 strokeWidth다.
 */
export interface RouteObject extends PointsObject<'route'> {
  /** 실선이면 두지 않는다. */
  lineStyle?: 'dashed'
  /** 끝에만이면 두지 않는다. */
  arrows?: 'each' | 'none'
  color?: string
  colorOpacity?: number
  hidden?: true
}

/**
 * 카메라나 인물이 보는 부채꼴. x, y는 바라보는 위치이고 크기는 갖지 않는다.
 * rotation은 보는 방향(위가 0, 시계 방향, 0~359)이다.
 */
export interface SightObject extends ObjectCore<'sight'> {
  /** 시야각(도). 기본값이면 두지 않는다. */
  angle?: number
  /** 보는 거리(도면 px). 기본값이면 두지 않는다. */
  distance?: number
  color?: string
  /** 채움 투명도. 기본 20이면 두지 않는다. */
  colorOpacity?: number
  /** 벽 가림. 기본은 켬이라 끈 것만 둔다. */
  occlusion?: false
  hidden?: true
}

/** 치수선을 두 점의 방향대로, 가로로, 세로로 놓는 방식 */
export type DimensionMode = 'horizontal' | 'vertical'

/**
 * 두 점 사이의 거리를 적은 치수선. x, y, width, height는 두 점을 감싼
 * 영역이다. 값이 없으면 기본값이다.
 */
export interface DimensionObject extends BaseObject<'dimension'> {
  /** 잰 두 점 */
  start: Point
  end: Point
  /** 없으면 정렬(두 점의 방향)이다. */
  mode?: DimensionMode
  /** 기준선에서 치수선까지의 거리. 부호가 쪽을 정한다. */
  offset?: number
  fontSize?: number
  /** 끈 경우에만 둔다. */
  showArrows?: false
  showExtension?: false
  color?: string
  colorOpacity?: number
  hidden?: true
}

/** 둥근 끝, 다른 길에 이어지는 끝(마감 선 없음) */
export type WalkwayEnd = 'round' | 'joined'

/** 점을 부드럽게 이은 띠 모양의 보행로. 바닥 층에 그린다. */
export interface WalkwayObject extends PointsObject<'walkway'> {
  /** 띠의 너비(도면 px). width는 점을 감싼 영역이라 따로 둔다. 기본이면 없다. */
  bandWidth?: number
  /** 첫 점 쪽과 마지막 점 쪽의 끝 모양. 각진 끝이면 두지 않는다. */
  startEnd?: WalkwayEnd
  finishEnd?: WalkwayEnd
}

export type ConduitKind = 'pipe' | 'duct'

/** 점을 직선으로 이은 배관·덕트 */
export interface ConduitObject extends PointsObject<'conduit'> {
  kind: ConduitKind
  /** 양옆 선 사이의 너비(도면 px). width는 점을 감싼 영역이다. 기본이면 없다. */
  bandWidth?: number
}

/** 점을 이은 열린 경로 */
export type PathObject =
  | FootpathObject
  | RouteObject
  | WalkwayObject
  | ConduitObject

export type WallMaterial = 'plain' | 'brick' | 'concrete' | 'block'

export interface WallObject extends BaseObject<'wall'> {
  points: Point[]
  thickness: number
  material: WallMaterial
  /** 직각 끝이면 'square'. 둥근 끝이면 두지 않는다. */
  cap?: 'square'
}

export type DoorKind = 'swing' | 'double' | 'sliding' | 'folding'
export type WindowKind = 'sliding' | 'casement' | 'small' | 'full'

export interface DoorObject extends BaseObject<'door'> {
  kind: DoorKind
  doorWidth: number
  openDirection: 'left' | 'right'
}

/** 닫힘, 약간 열림, 한쪽 열림 */
export type WindowOpenState = 'closed' | 'ajar' | 'one'

export interface WindowObject extends BaseObject<'window'> {
  kind: WindowKind
  openState: WindowOpenState
}

/** 맞배, 모임, 평지붕, 외쪽 */
export type RoofShape = 'gable' | 'hip' | 'flat' | 'shed'

/** 라이브러리에서 놓은 물건. 가구뿐 아니라 식생 같은 실외 물건도 포함한다. */
export interface FurnitureObject extends BaseObject<'furniture'> {
  /** 라이브러리 id */
  symbol: LibraryItemId
  /** 설계도를 좌우로 뒤집어 놓았는지. 반전 가능한 물건만 true가 된다. */
  flipped: boolean
  /** 건물에 얹는 지붕 형태. 없으면 두지 않는다. */
  roof?: RoofShape
}

/** 자유 글자(free)와 글자 상자(box) */
export type TextForm = 'free' | 'box'
export type TextFont = 'suit' | 'pretendard' | 'noto'
export type TextAlign = 'left' | 'center' | 'right'

export type VerticalAlign = 'top' | 'middle' | 'bottom'

/** 두 글자 형태에 공통인 값 */
interface TextCommon extends ObjectCore<'text'> {
  /** 줄바꿈은 \n이다. */
  content: string
  font: TextFont
  /** 도면 px */
  fontSize: number
  bold: boolean
  italic: boolean
  underline: boolean
  align: TextAlign
  /** 글자 색. 없으면 도면 기본 선 색이다. */
  color?: string
  /** 글자 색 투명도 0~100. 없으면 100이다. */
  colorOpacity?: number
}

/** 자유 글자. 너비와 높이는 두지 않고 내용과 글자 설정에서 계산한다. */
export interface FreeTextObject extends TextCommon {
  form: Extract<TextForm, 'free'>
}

/** 글자 상자. 크기를 값으로 갖고, 글자는 그 안에 놓인다. */
export interface TextBoxObject extends TextCommon {
  form: Extract<TextForm, 'box'>
  width: number
  height: number
  /** 안쪽 여백(도면 px) */
  padding: number
  /** 상자 너비에 맞춰 줄을 나누는지 */
  wrap: boolean
  verticalAlign: VerticalAlign
  /** 배경색. 없으면 칠하지 않는다. */
  background?: string
  /** 0~100. 100이 완전히 칠한 것이다. */
  backgroundOpacity: number
  /** 테두리 색. 없으면 긋지 않는다. */
  borderColor?: string
  borderWidth: number
  /** 테두리 투명도 0~100. 없으면 100이다. */
  borderOpacity?: number
}

export type TextObject = FreeTextObject | TextBoxObject

/** 단색 실루엣과 외곽선 */
export type MarkerStyle = 'solid' | 'outline'

/**
 * 사건 현장 마커에 공통인 값. 다른 객체와 달리 x, y, width, height는 돌리기
 * 전의 크기이고 rotation은 그 중심을 축으로 돈다.
 */
interface MarkerCommon extends BaseObject<'marker'> {
  hidden: boolean
  /** 없으면 종류의 기본색이다. */
  color?: string
  colorOpacity?: number
}

/** 번호와 설명을 갖고 설명 목록에 오르는 마커 */
interface NumberedCommon extends MarkerCommon {
  /** 종류마다 따로 매긴다. */
  number: number
  /** 설명 목록에 보여 줄 글. 비어 있으면 두지 않는다. */
  description?: string
}

/** 시신 마커. rotation은 0~359이고 색은 strokeColor(선)와 fillColor(면)다. */
export interface BodyMarkerObject extends NumberedCommon {
  kind: 'body'
  style: MarkerStyle
  pose: BodyPose
  /** 번호 표지를 감췄으면 true. 보이면 두지 않는다. */
  hideNumber?: true
}

/** 번호를 적은 사각 증거 표지. rotation은 90도 단위이고 색은 바탕색이다. */
export interface EvidenceMarkerObject extends NumberedCommon {
  kind: 'evidence'
}

/** 혈흔. 크기는 비율에 묶이지 않고 rotation은 0~359다. */
export interface BloodMarkerObject extends MarkerCommon {
  kind: 'blood'
  pattern: BloodPattern
  /** 방향 화살표를 켰으면 true. 끄면 값을 두지 않는다. */
  showDirection?: true
  /** 화살표 방향. 위가 0이고 시계 방향이며, 패턴의 회전과 무관하다. 0이면 두지 않는다. */
  directionAngle?: number
  /** 중심에서 화살표 끝까지(도면 px). 기본 길이면 두지 않는다. */
  arrowLength?: number
}

/** 발자국. 위에서 본 자국이며 rotation은 0~359다. */
export interface FootprintMarkerObject extends MarkerCommon {
  kind: 'footprint'
  style: FootprintStyle
  /** false면 왼발, true면 좌우를 뒤집은 오른발 */
  flipped: boolean
}

export type NumberedMarkerObject = BodyMarkerObject | EvidenceMarkerObject
export type MarkerObject =
  | NumberedMarkerObject
  | BloodMarkerObject
  | FootprintMarkerObject
export type MarkerKind = MarkerObject['kind']
export type NumberedMarkerKind = NumberedMarkerObject['kind']

/** 번호를 적은 라벨과 여러 줄 글을 담은 설명 상자 */
export type CalloutForm = 'number' | 'note'

/** 연결선의 기준점 쪽 끝 모양 */
export type CalloutEnd = 'none' | 'dot' | 'arrow'

/**
 * 기준점에서 라벨까지 연결선을 긋는 객체. x, y, width, height는 라벨(번호형은
 * 라벨을 감싼 정사각형, 설명형은 상자)의 영역이고 기준점은 그 밖에 따로 둔다.
 * 돌지 않는다. 연결선과 끝 모양의 색·두께는 strokeColor·strokeOpacity·
 * strokeWidth가 정하고, 값이 없는 설정은 모두 기본 모양이다.
 */
interface CalloutCommon extends BaseObject<'callout'> {
  /** 연결선이 가리키는 기준점 */
  anchor: Point
  /** 'bent'면 경유점을 지나는 꺾은선이고, 없으면 직선이다. */
  leader?: 'bent'
  /** 꺾은선이 기준점에서 라벨 쪽으로 차례로 지나는 점. 직선이면 두지 않는다. */
  bends?: Point[]
  /** 기준점 쪽 끝 모양. 없으면 점이다. */
  end?: Exclude<CalloutEnd, 'dot'>
  /** 글자 색과 투명도. 없으면 도면 기본 선 색이다. */
  color?: string
  colorOpacity?: number
  /** 라벨의 배경색과 투명도 0~100. 없으면 도면 배경색이고 불투명하다. */
  background?: string
  backgroundOpacity?: number
  /** 라벨의 테두리. 색이 없으면 연결선의 색을, 두께가 없으면 연결선의 두께를 쓴다. */
  borderColor?: string
  borderOpacity?: number
  /** 0이면 테두리를 긋지 않는다. */
  borderWidth?: number
}

/** 번호는 시트 안에서 겹치지 않게 채우지만, 손으로 고치면 겹칠 수 있다. */
export interface NumberCalloutObject extends CalloutCommon {
  form: 'number'
  number: number
  /** 라벨 모양. 없으면 원형이다. */
  shape?: 'square'
  /** 번호의 글자 크기(도면 px). 라벨은 그에 맞춰 커진다. 없으면 자릿수에 맞춘다. */
  fontSize?: number
}

/** 상자 크기를 바꿔도 글자 크기는 그대로이고 줄바꿈만 다시 정해진다. */
export interface NoteCalloutObject extends CalloutCommon {
  form: 'note'
  /** 줄바꿈은 LF(\n)이다. 비어 있을 수 있다. */
  content: string
  /** 도면 px */
  fontSize: number
}

export type CalloutObject = NumberCalloutObject | NoteCalloutObject

export type PlanObject =
  | RectObject
  | PolygonObject
  | WallObject
  | DoorObject
  | WindowObject
  | FurnitureObject
  | TextObject
  | MarkerObject
  | FootpathObject
  | RouteObject
  | WalkwayObject
  | ConduitObject
  | SightObject
  | DimensionObject
  | CalloutObject

export interface Size {
  width: number
  height: number
}

export interface Project {
  name: string
  canvas: Size
  gridSize: number
  /** 격자 한 칸이 실제 몇 cm인지. 없으면 축척이 없어 도면 단위 숫자만 보인다. */
  cellCm?: number
}

/** 지금 도면과 이어진 서버의 도면. version은 마지막으로 받거나 올린 때의 번호다. */
export interface CloudLink {
  id: string
  version: number
  /** 서버가 그 번호로 저장한 시각(ISO 문자열). 옛 보관본에는 없다. */
  updated?: string
}

/** 실행 취소 대상이 되는 문서 상태. 화면 확대·이동과 선택은 포함하지 않는다. */
export interface DocumentSnapshot {
  project: Project
  /** 도면들. 늘 한 장 이상이다. */
  sheets: Sheet[]
  /** 서로 다른 시트의 물건을 잇는 관계 */
  links: Link[]
}

/** 화면 변환. x, y는 도면 원점의 화면 좌표. */
export interface View {
  scale: number
  x: number
  y: number
}
