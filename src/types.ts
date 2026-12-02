import type { LibraryItemId } from './library'

export type ObjectType =
  | 'rect'
  | 'polygon'
  | 'wall'
  | 'door'
  | 'window'
  | 'furniture'

/** 'object'는 라이브러리에서 고른 물건을 놓는 도구다. */
export type Tool =
  | 'select'
  | 'rect'
  | 'polygon'
  | 'wall'
  | 'door'
  | 'window'
  | 'object'

/** 객체를 놓을 방향(도, 시계 방향) */
export type PlacementDirection = 0 | 90 | 180 | 270

/** 놓기 전에 정하는 값. 이미 놓인 객체의 편집과는 무관하다. */
export interface Placement {
  direction: PlacementDirection
  /** 좌우가 비대칭인 객체를 뒤집어 놓는다. */
  flipped: boolean
  /** 현재 스냅 간격(px). 스냅이 꺼져 있으면 null이다. */
  step: number | null
  /** 문·창문의 종류 번호(Tab으로 순환). 종류가 없는 도구에서는 0이다. */
  kind: number
  /** 도면 크기. 라이브러리 물건은 이 안에만 놓인다. */
  canvas: Size
}

/** 스냅 단위: 1격자, 0.5격자, 0.25격자, 끔 */
export type SnapMode = 'full' | 'half' | 'quarter' | 'off'

export interface Point {
  x: number
  y: number
}

/**
 * 모든 도면 객체의 공통 필드. rotation 단위는 도(degree).
 * x, y, width, height는 방향을 반영해 화면에서 차지하는 영역이다.
 */
export interface BaseObject<T extends ObjectType = ObjectType> {
  id: string
  type: T
  name?: string
  x: number
  y: number
  width: number
  height: number
  rotation: number
  /** 속성 단에서 고른 색. 없으면 기본색이다. */
  strokeColor?: string
  fillColor?: string
}

export type RectObject = BaseObject<'rect'>

export interface PolygonObject extends BaseObject<'polygon'> {
  points: Point[]
}

export type WallMaterial = 'plain' | 'brick' | 'concrete' | 'block'

export interface WallObject extends BaseObject<'wall'> {
  points: Point[]
  thickness: number
  material: WallMaterial
}

export type DoorKind = 'swing' | 'double' | 'sliding' | 'folding'
export type WindowKind = 'sliding' | 'casement'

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

/** 라이브러리에서 놓은 물건. 가구뿐 아니라 식생 같은 실외 물건도 포함한다. */
export interface FurnitureObject extends BaseObject<'furniture'> {
  /** 라이브러리 id */
  symbol: LibraryItemId
  /** 설계도를 좌우로 뒤집어 놓았는지. 반전 가능한 물건만 true가 된다. */
  flipped: boolean
}

export type PlanObject =
  | RectObject
  | PolygonObject
  | WallObject
  | DoorObject
  | WindowObject
  | FurnitureObject

export interface Size {
  width: number
  height: number
}

export interface Project {
  name: string
  canvas: Size
  gridSize: number
}

/** 실행 취소 대상이 되는 문서 상태. 화면 확대·이동과 선택은 포함하지 않는다. */
export interface DocumentSnapshot {
  project: Project
  objects: PlanObject[]
}

/** 화면 변환. x, y는 도면 원점의 화면 좌표. */
export interface View {
  scale: number
  x: number
  y: number
}
