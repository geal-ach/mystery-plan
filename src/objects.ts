/** 도면 객체의 생성과 변형. 모양이 성립하지 않으면 null을 돌려준다. */
import {
  boundingBox,
  canClosePolygon,
  clamp,
  samePoint,
  snapTo,
  type Box,
} from './geometry'
import {
  LIBRARY,
  libraryItem,
  type LibraryItem,
  type LibraryItemId,
} from './library'
import type {
  DoorObject,
  FurnitureObject,
  ObjectType,
  Placement,
  PlacementDirection,
  PlanObject,
  Point,
  PolygonObject,
  RectObject,
  Tool,
  WallObject,
  WindowObject,
} from './types'

export const WALL_THICKNESS = 8
export const DOOR_WIDTH = 80
export const WINDOW_SIZE = { width: 120, height: 12 }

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
 * 배치 지점은 문틀이 오는 변의 시작점이다. 80×80 상자에서
 * 0·90은 왼쪽 위, 180은 왼쪽 아래, 270은 오른쪽 위가 된다.
 */
export function createDoor(
  at: Point,
  { direction, flipped }: Placement,
  id: string = newId(),
): DoorObject {
  return {
    id,
    type: 'door',
    x: direction === 270 ? at.x - DOOR_WIDTH : at.x,
    y: direction === 180 ? at.y - DOOR_WIDTH : at.y,
    width: DOOR_WIDTH,
    height: DOOR_WIDTH,
    rotation: DOOR_ROTATION[direction],
    doorWidth: DOOR_WIDTH,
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
  { direction }: Placement,
  id: string = newId(),
): WindowObject {
  const { width: length, height: depth } = WINDOW_SIZE
  const across = { x: at.x - depth / 2, width: depth, height: length }
  const along = { y: at.y - depth / 2, width: length, height: depth }
  const box = {
    0: { x: at.x, ...along },
    90: { y: at.y, ...across },
    180: { x: at.x - length, ...along },
    270: { y: at.y - length, ...across },
  }[direction]
  return { id, type: 'window', ...box, rotation: direction }
}

/**
 * 배치 지점을 중심으로 영역을 잡은 뒤, 이동할 때처럼 왼쪽 위 모서리를
 * 스냅 간격에 맞추고, 영역 전체를 도면 안으로 제한한다.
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
  const corner = (value: number, size: number, limit: number) =>
    clamp(step === null ? value : snapTo(value, step), 0, limit - size)
  return {
    id,
    type: 'furniture',
    symbol: item.id,
    x: corner(at.x - width / 2, width, canvas.width),
    y: corner(at.y - height / 2, height, canvas.height),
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
}

const TOOL_PLACERS: Partial<Record<Tool, Placer>> = {
  door: { create: createDoor, flippable: true },
  window: { create: createWindow, flippable: false },
}

const ITEM_PLACERS = new Map<LibraryItemId, Placer>(
  LIBRARY.map((item) => [
    item.id,
    {
      create: (at, placement, id) => createFurniture(item, at, placement, id),
      flippable: item.flippable,
    },
  ]),
)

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

export const isVertical = (rotation: number) => rotation % 180 === 90

const isAreaItem = (object: PlanObject) =>
  object.type === 'furniture' && libraryItem(object.symbol).area

/** 사각형·다각형 영역, 영역형 물건, 나머지 순서의 층 */
const layerOf = (object: PlanObject) => {
  if (object.type === 'rect' || object.type === 'polygon') return 0
  return isAreaItem(object) ? 1 : 2
}

/**
 * 아래에서 위로 그리는 순서. 영역형 물건은 늦게 놓아도 다른 물건 아래에 오고,
 * 먼저 그린 사각형·다각형 영역보다는 위에 온다. 같은 층끼리는 놓인 순서다.
 * 마지막 영역형 물건 뒤에 놓은 객체는 순서를 바꾸지 않는다.
 */
export function drawOrder(objects: PlanObject[]): PlanObject[] {
  const end = objects.findLastIndex(isAreaItem) + 1
  if (end === 0) return objects
  const lower = objects.slice(0, end).sort((a, b) => layerOf(a) - layerOf(b))
  return [...lower, ...objects.slice(end)]
}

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
