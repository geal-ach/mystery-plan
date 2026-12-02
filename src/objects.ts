/** 도면 객체의 생성과 변형. 모양이 성립하지 않으면 null을 돌려준다. */
import {
  boundingBox,
  canClosePolygon,
  samePoint,
  snapStep,
  toMoveDelta,
  type Box,
} from './geometry'
import {
  LIBRARY,
  libraryItem,
  type LibraryItem,
  type LibraryItemId,
} from './library'
import type {
  DoorKind,
  DoorObject,
  FurnitureObject,
  ObjectType,
  Placement,
  PlacementDirection,
  PlanObject,
  Point,
  PolygonObject,
  RectObject,
  SnapMode,
  Tool,
  WallMaterial,
  WallObject,
  WindowKind,
  WindowObject,
} from './types'

export const WALL_THICKNESS = 8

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
]

export const TYPE_LABELS: Record<ObjectType, string> = {
  rect: '사각형 영역',
  polygon: '다각형 영역',
  wall: '벽',
  door: '문',
  window: '창문',
  furniture: '가구',
}

/** 화면에 보여 줄 객체 이름. 라이브러리 물건은 물건 이름을 쓴다. */
export const objectLabel = (object: PlanObject) =>
  object.name ??
  (object.type === 'furniture'
    ? libraryItem(object.symbol).name
    : TYPE_LABELS[object.type])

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
  return { id, type: 'window', kind: spec.kind, ...box, rotation: direction }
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

/** 클릭 한 번으로 놓는 객체. 배치 미리보기와 실제 배치가 같은 함수를 쓴다. */
export interface Placer {
  create: (at: Point, placement: Placement, id?: string) => PlanObject
  /** 반전하면 모양이 달라지는 객체인지(F키) */
  flippable: boolean
  /** 종류 이름. 둘 이상이면 Tab으로 순환한다. */
  kinds: string[]
}

const TOOL_PLACERS: Partial<Record<Tool, Placer>> = {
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

/** 바닥 층: 사각형·다각형 영역과 영역형 물건 */
export const isGround = (object: PlanObject) =>
  object.type === 'rect' ||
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
  if (object.type !== 'window') return object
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

  if (object.type === 'polygon' || object.type === 'wall') {
    const points = object.points.map(move)
    return { ...object, points, ...boundingBox(points) }
  }
  return { ...object, ...move(object) }
}
