/**
 * 캔버스의 마우스·키보드 입력.
 * 그리는 중인 도형과 드래그 중인 임시 위치는 여기에만 두고,
 * 확정되는 순간에만 스토어를 바꾼다.
 */
import type Konva from 'konva'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react'
import {
  alignedLines,
  type Attach,
  axisLines,
  type Box,
  boundingBox,
  canClosePolygon,
  constrainAngle,
  distance,
  distanceToSegment,
  drawingToScreen,
  midpoint,
  resizeBox,
  type ResizeHandle,
  samePoint,
  screenToDrawing,
  snapPoint,
  type SnapLines,
  toInputPoint,
} from '../geometry'
import {
  bendsOf,
  leaderPoints,
  MAX_BENDS,
  nextCalloutNumber,
  NOTE_MIN,
  noteText,
} from '../callout'
import {
  attachBox,
  boundsOf,
  createCallout,
  insertCalloutBend,
  moveCalloutAnchor,
  moveCalloutBend,
  moveCalloutLabel,
  removeCalloutBend,
  createDimension,
  createFootpath,
  createWalkway,
  createConduit,
  snapItemOf,
  drawingPoint,
  goesOutside,
  outsideFrame,
  createPolygon,
  createRoute,
  createRect,
  createText,
  DOOR_WIDTH_RANGE,
  dragDoorWidth,
  createTextBox,
  createWall,
  edgeCount,
  fitText,
  groupMoveDelta,
  hasVertices,
  isPath,
  moveMeasurePoint,
  setDimensionOffset,
  insertVertex,
  moveVertex,
  objectsTouching,
  removeVertex,
  placerFor,
  toolKinds,
  isGround,
  fixedSide,
  isResizable,
  WINDOW_WIDTH_RANGE,
  placeObject,
  setText,
  snapLines,
  stepFor,
  translateObject,
  turnMarker,
  turnPath,
} from '../objects'
import { withPreset } from '../preset'
import { resizeWalkway } from '../walkway'
import { sightContains } from '../sight'
import {
  DEFAULT_OFFSET,
  dimensionOffset,
  offsetNormal,
  offsetToward,
  snapOffset,
} from '../dimension'
import { MAX_POLYGON_POINTS } from '../files'
import { libraryItem } from '../library'
import {
  angleAt,
  nextMarkerNumber,
  resizeMarker,
  SNAP_ANGLE,
  turnsFreely,
} from '../markers'
import { selectObjects, selectSheet, useEditorStore } from '../store'
import { TEXT_BOX_MIN, turnSize } from '../text'
import type {
  CalloutObject,
  DimensionMode,
  DimensionObject,
  NoteCalloutObject,
  PlanObject,
  Point,
  TextObject,
  Tool,
} from '../types'

/** 이 화면 거리(px) 안에서 누르고 떼면 드래그가 아니라 클릭이다. */
const CLICK_SLOP = 4
/** 다각형의 첫 점을 다시 클릭한 것으로 보는 화면 거리(px) */
const CLOSE_DISTANCE = 10
/** 붙임 스냅이 걸리는 화면 거리(px) */
const ATTACH_DISTANCE = 8
/** 다각형의 변에 올라간 것으로 보는 화면 거리(px) */
const EDGE_DISTANCE = 8
/** 이보다 짧은 변(화면 px)은 가운데 점이 꼭짓점 손잡이와 겹쳐 두지 않는다. */
const EDGE_MIN_LENGTH = 28

type DragShape = 'rect' | 'wall' | 'textbox'

/**
 * 콜아웃에서 따로 끄는 부분. 경유점의 insert는 구간 가운데를 눌러 새로 더하는
 * 점이고, 그때 index는 그 구간이다.
 */
type CalloutPart =
  | { kind: 'anchor' }
  | { kind: 'label' }
  | { kind: 'bend'; index: number; insert: boolean }

/** 포인터를 누르고 있는 동안의 동작. origin, last는 화면 좌표다. */
type Gesture =
  | { kind: 'pan'; last: Point }
  | {
      kind: 'draw'
      shape: DragShape
      origin: Point
      start: Point
      dragged: boolean
    }
  | {
      kind: 'box'
      origin: Point
      /** 누른 지점의 도면 좌표 */
      start: Point
      /** Shift·Ctrl을 누르고 시작했으면 고른 것에 더한다. */
      additive: boolean
      dragged: boolean
    }
  | {
      kind: 'move'
      id: string
      origin: Point
      /** 누른 지점의 도면 좌표 */
      grab: Point
      dragged: boolean
    }
  | {
      kind: 'resize'
      id: string
      handle: ResizeHandle
      origin: Point
      /** 누른 지점의 도면 좌표 */
      grab: Point
      dragged: boolean
    }
  /** 마커나 발자국 경로의 회전 손잡이를 끄는 중 */
  | {
      kind: 'rotate'
      id: string
      origin: Point
      /** 누른 지점의 도면 좌표 */
      grab: Point
      dragged: boolean
    }
  /** 치수선이 잰 점을 누르고 있는 중 */
  | {
      kind: 'measure'
      id: string
      which: 'start' | 'end'
      origin: Point
      /** 누른 지점의 도면 좌표 */
      grab: Point
      dragged: boolean
    }
  /** 치수선 본체를 눌러 잰 점에서 떨어진 거리를 바꾸는 중 */
  | {
      kind: 'offset'
      id: string
      origin: Point
      /** 누른 지점의 도면 좌표 */
      grab: Point
      dragged: boolean
    }
  /** 콜아웃의 기준점·경유점·라벨을 누르고 있는 중 */
  | {
      kind: 'callout'
      id: string
      part: CalloutPart
      origin: Point
      /** 누른 지점의 도면 좌표 */
      grab: Point
      dragged: boolean
    }
  /** 벽·다각형의 꼭짓점을 누르고 있는 중 */
  | {
      kind: 'vertex'
      id: string
      index: number
      /** 변의 가운데 점을 눌러 새로 더하는 점이면 true. index는 그 변이다. */
      insert: boolean
      origin: Point
      /** 누른 지점의 도면 좌표 */
      grab: Point
      dragged: boolean
    }

/**
 * 열려 있는 글자 입력 칸. isNew면 아직 도면에 없는 글자다. 설명 콜아웃의 글이면
 * text는 그 상자를 글자 상자로 본 모습이고 callout이 원래 객체다.
 */
export interface TextEditing {
  text: TextObject
  isNew: boolean
  callout?: NoteCalloutObject
}

/** 기준점과 라벨 자리를 차례로 찍어 놓는 번호형·설명형 콜아웃 도구 */
const isCalloutTool = (tool: Tool) => tool === 'callout' || tool === 'calloutNote'

/** 기준점 anchor에 연결해 라벨을 at에 놓은 콜아웃. 번호는 시트의 빈 번호다. */
function calloutAt(anchor: Point, at: Point, id?: string): CalloutObject {
  const state = useEditorStore.getState()
  const callout = createCallout(
    state.tool === 'calloutNote' ? 'note' : 'number',
    anchor,
    at,
    nextCalloutNumber(selectSheet(state).objects),
    state.project.canvas,
    id,
  )
  // 도구를 든 채 미리 정한 속성을 입힌다.
  return withPreset(callout, state, state.project.canvas)
}

/** 점을 찍어 그리는 도구 */
type PathTool = 'polygon' | 'footpath' | 'route' | 'walkway' | 'pipe' | 'duct'
/** 열린 경로를 그리는 도구 */
const isOpenPathTool = (tool: Tool) =>
  tool === 'footpath' ||
  tool === 'route' ||
  tool === 'walkway' ||
  tool === 'pipe' ||
  tool === 'duct'
const isConduitTool = (tool: Tool) => tool === 'pipe' || tool === 'duct'
const isPathTool = (tool: Tool): tool is PathTool =>
  tool === 'polygon' || isOpenPathTool(tool)

export interface PathDraft {
  tool: PathTool
  points: Point[]
  cursor: Point | null
}

/** 그리는 중인 치수선. points는 찍은 점이고 preview는 커서까지의 모습이다. */
export interface DimensionDraft {
  points: Point[]
  preview: DimensionObject | null
}

/** 기준점을 찍은 콜아웃. preview는 커서에 라벨을 놓았을 때의 모습이다. */
export interface CalloutDraft {
  anchor: Point
  preview: CalloutObject | null
}

/** 재는 중이거나 다 잰 거리. cursor는 재는 중에만 있다. */
export interface RulerDraft {
  points: Point[]
  cursor: Point | null
}

export interface MovePreview {
  ids: string[]
  delta: Point
}

/** 이벤트 핸들러에서 최신 값을 바로 읽을 수 있는 state */
function useLiveState<T>(initial: T) {
  const [state, setState] = useState(initial)
  const ref = useRef(initial)
  const set = useCallback((value: T) => {
    ref.current = value
    setState(value)
  }, [])
  return [state, ref, set] as const
}

function shapeFromDrag(
  shape: DragShape,
  start: Point,
  end: Point,
  id?: string,
  kind = 0,
): PlanObject | null {
  if (shape === 'rect') {
    const rect = createRect(start, end, id)
    return rect && withPreset(rect, useEditorStore.getState())
  }
  // 글자 상자는 놓을 때 바로 만들지 않고 입력 칸을 연다.
  if (shape === 'textbox') return null
  const wall = createWall(start, end, id, kind)
  return wall && withPreset(wall, useEditorStore.getState())
}

/** 놓을 때 영역 전체를 맞추는 도구. 지점은 스냅하지 않는다. */
const AREA_TOOLS: Tool[] = [
  'object',
  'marker',
  'evidence',
  'blood',
  'footprint',
]
const snapsOnPlace = (tool: Tool) => AREA_TOOLS.includes(tool)

/** 화면 좌표를 현재 보기와 스냅 설정에 따른 도면 입력 지점으로 바꾼다. */
function inputPointAt(screen: Point): Point {
  const { view, project, snapMode, libraryItemId, tool } =
    useEditorStore.getState()
  return drawingPoint(
    tool,
    screenToDrawing(screen, view),
    project.canvas,
    project.gridSize,
    // 라이브러리 물건과 마커는 놓을 때 스냅하므로 지점은 제한만 한다.
    snapsOnPlace(tool) ? null : stepFor(snapMode, project.gridSize, libraryItemId),
  )
}

/** 경로의 점이 찍힐 자리. 격자·도면 끝과 붙임 가운데 가까운 쪽이다. */
function pathPointAt(screen: Point): Point {
  const { view, project, snapMode, tool } = useEditorStore.getState()
  return drawingPoint(
    tool,
    screenToDrawing(screen, view),
    project.canvas,
    project.gridSize,
    stepFor(snapMode, project.gridSize, snapItemOf(tool)),
    attachFor([]),
  )
}

/**
 * Shift를 누른 동안의 다음 점. 직전 점에서 45도 단위의 각도로 고정한다.
 * snapped는 Shift 없이 찍힐 점이다.
 */
function angledPointAt(from: Point, screen: Point, snapped: Point): Point {
  const { view, project, snapMode, tool } = useEditorStore.getState()
  // 점을 잇는 도구는 모두 도면 밖에도 찍을 수 있다.
  const frame = outsideFrame(project.gridSize)
  return constrainAngle(
    from,
    screenToDrawing(screen, view),
    snapped,
    stepFor(snapMode, project.gridSize, snapItemOf(tool)),
    { x: -frame.by, y: -frame.by, ...frame.canvas },
  )
}

/** 열린 경로의 다음 점 */
function openPointAt(points: Point[], screen: Point, shift: boolean): Point {
  const snapped = pathPointAt(screen)
  const last = points.at(-1)
  const { tool } = useEditorStore.getState()
  return shift && last && isOpenPathTool(tool)
    ? angledPointAt(last, screen, snapped)
    : snapped
}

/** 다각형의 다음 점 */
function vertexPointAt(points: Point[], screen: Point, shift: boolean): Point {
  const snapped = inputPointAt(screen)
  const last = points.at(-1)
  if (!shift || !last) return snapped
  // 첫 점을 누르면 각도와 상관없이 닫을 수 있어야 한다.
  const first = drawingToScreen(points[0], useEditorStore.getState().view)
  if (canClosePolygon(points) && distance(screen, first) <= CLOSE_DISTANCE) {
    return points[0]
  }
  return angledPointAt(last, screen, snapped)
}

/** 벽의 끝 점 */
function wallEndAt(start: Point, screen: Point, shift: boolean): Point {
  const snapped = inputPointAt(screen)
  return shift ? angledPointAt(start, screen, snapped) : snapped
}

/** 붙임 스냅의 대상. excluded는 움직이는 객체다. 꺼져 있으면 undefined다. */
function attachFor(excluded: string[]): Attach | undefined {
  const state = useEditorStore.getState()
  const { view, attachSnap } = state
  const objects = selectObjects(state)
  if (!attachSnap) return undefined
  return {
    targets: snapLines(
      objects.filter((o) => !excluded.includes(o.id)).map(boundsOf),
    ),
    threshold: ATTACH_DISTANCE / view.scale,
  }
}

/**
 * 화면 지점에 놓을 객체. 배치 미리보기와 실제 배치가 같은 함수를 쓴다.
 * 배치 도구가 아니면 null이다.
 */
function placedAt(screen: Point, id?: string): PlanObject | null {
  const state = useEditorStore.getState()
  const placer = placerFor(state)
  if (!placer) return null
  const { view, project, snapMode, libraryItemId } = state
  // 크기가 바뀌는 값도 있어, 스냅하기 전에 만드는 자리에서 입힌다.
  return placeObject(
    (at, placement, objectId) =>
      withPreset(
        placer.create(at, placement, objectId),
        state,
        placement.canvas,
      ),
    toInputPoint(screenToDrawing(screen, view), project.canvas, null),
    inputPointAt(screen),
    {
      direction: state.placementDirection,
      sightDirection: state.sightDirection,
      flipped: state.placementFlipped,
      kind: state.placementKind,
      step: stepFor(snapMode, project.gridSize, libraryItemId),
      canvas: project.canvas,
      number: nextMarkerNumber(
        selectSheet(state).objects,
        state.tool === 'evidence' ? 'evidence' : 'body',
      ),
    },
    attachFor([]),
    id,
  )
}

/** 끄는 객체와 함께 고른 객체들의 이동량 */
function moveAt(id: string, grab: Point, screen: Point): MovePreview | null {
  const state = useEditorStore.getState()
  const { selectedIds, view, project, snapMode } = state
  const objects = selectObjects(state)
  const anchor = objects.find((o) => o.id === id)
  if (!anchor) return null
  const now = screenToDrawing(screen, view)
  // 치수선은 잰 자리를 가리키므로 함께 골라 끌어도 옮기지 않는다.
  const moving = objects.filter(
    (o) => selectedIds.includes(o.id) && o.type !== 'dimension',
  )
  return {
    ids: moving.map((o) => o.id),
    delta: groupMoveDelta(
      moving,
      anchor,
      { x: now.x - grab.x, y: now.y - grab.y },
      project.canvas,
      snapMode,
      project.gridSize,
      attachFor(moving.map((o) => o.id)),
    ),
  }
}

/**
 * 화면 지점이 방금 놓은 객체의 영역 안인지.
 * 방금 놓은 것이 바닥 층이면 그 위에 다른(바닥이 아닌) 물건을 놓는 일을
 * 막지 않도록, 바닥 층 위에 바닥 층을 놓을 때만 센다.
 */
function pressedJustPlaced(
  state: ReturnType<typeof useEditorStore.getState>,
  screen: Point,
): boolean {
  const last = selectObjects(state).find((o) => o.id === state.lastPlacedId)
  if (!last) return false
  const placingGround =
    state.tool === 'object' &&
    state.libraryItemId !== null &&
    libraryItem(state.libraryItemId).area
  if (isGround(last) && !placingGround) return false
  const p = screenToDrawing(screen, state.view)
  // 시야의 영역 상자는 넓으므로 부채꼴 위만 센다.
  if (last.type === 'sight') return sightContains(last, p)
  const box = boundsOf(last)
  return (
    p.x >= box.x &&
    p.x <= box.x + box.width &&
    p.y >= box.y &&
    p.y <= box.y + box.height
  )
}

/** 방향키와 옮기는 방향 */
const NUDGE: Record<string, Point | undefined> = {
  ArrowUp: { x: 0, y: -1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowDown: { x: 0, y: 1 },
  ArrowRight: { x: 1, y: 0 },
}
/** 방향키 한 번의 이동 거리. Shift를 함께 누르면 NUDGE_FAST다. */
const NUDGE_STEP = 1
const NUDGE_FAST = 10
/**
 * 방향키를 스스로 쓰는 곳. 글자를 넣는 칸과 슬라이더다. 선택 목록에
 * 남은 포커스는 물건 이동을 막지 않는다.
 */
const ARROW_USERS =
  'textarea, [contenteditable], dialog, ' +
  'input:not([type=checkbox], [type=color], [type=button], [type=file])'

/** 크기를 바꾸는 중인 물건·글자 상자·마커. 대상이 없으면 null이다. */
function resizedAt(
  gesture: Extract<Gesture, { kind: 'resize' }>,
  screen: Point,
  keepRatio: boolean,
) {
  const state = useEditorStore.getState()
  const { view, project, snapMode } = state
  const object = selectObjects(state).find((o) => o.id === gesture.id)
  if (!object || !isResizable(object)) return null
  const now = screenToDrawing(screen, view)
  // 마커는 돌아간 몸을 격자에 맞추지 않는다. Shift는 혈흔에서는 비율을
  // 지키고 발자국에서는 푼다. 시신과 증거는 늘 비율을 지킨다.
  if (object.type === 'marker') {
    return resizeMarker(
      object,
      gesture.handle,
      { x: now.x - gesture.grab.x, y: now.y - gesture.grab.y },
      project.canvas,
      object.kind === 'blood'
        ? keepRatio
        : object.kind !== 'footprint' || !keepRatio,
    )
  }
  // 보행로는 도면 밖까지 늘릴 수 있어, 넓은 틀로 옮겨 계산한다.
  const frame = goesOutside(object.type)
    ? outsideFrame(project.gridSize)
    : null
  const by = frame?.by ?? 0
  const attach = attachFor([object.id])
  // 가로로만 늘이는 물건은 고정된 축의 손잡이 움직임을 버린다.
  const locked = fixedSide(object)
  const handle = locked
    ? {
        dx: locked === 'width' ? 0 : gesture.handle.dx,
        dy: locked === 'height' ? 0 : gesture.handle.dy,
      }
    : gesture.handle
  let sized = resizeBox(
    { ...object, x: object.x + by, y: object.y + by },
    handle,
    { x: now.x - gesture.grab.x, y: now.y - gesture.grab.y },
    frame?.canvas ?? project.canvas,
    stepFor(
      snapMode,
      project.gridSize,
      object.type === 'furniture' ? object.symbol : snapItemOf(object.type),
    ),
    // 길이가 없는 축이 있으면 비율을 지킬 수 없다.
    !locked && keepRatio && object.width > 0 && object.height > 0,
    attach && frame
      ? { ...attach, targets: frame.targets(attach.targets) }
      : attach,
    object.type === 'callout'
      ? NOTE_MIN
      : object.type === 'text'
        ? turnSize(TEXT_BOX_MIN, object.rotation)
        : object.type === 'window'
          ? {
              width: WINDOW_WIDTH_RANGE.min,
              height: WINDOW_WIDTH_RANGE.min,
            }
          : object.type === 'door'
            ? { width: DOOR_WIDTH_RANGE.min, height: DOOR_WIDTH_RANGE.min }
            : undefined,
  )
  // 문은 폭이 깊이까지 정하므로 끈 길이만 쓴다.
  if (object.type === 'door') {
    return dragDoorWidth(object, sized, gesture.handle, project.canvas)
  }
  // 창문은 긴 방향만 바뀌며 상한을 넘으면 당긴 쪽에서 멈춘다.
  if (object.type === 'window') {
    const { max } = WINDOW_WIDTH_RANGE
    const { dx, dy } = gesture.handle
    const width = dx ? Math.min(sized.width, max) : sized.width
    const height = dy ? Math.min(sized.height, max) : sized.height
    sized = {
      x: dx < 0 ? sized.x + sized.width - width : sized.x,
      y: dy < 0 ? sized.y + sized.height - height : sized.y,
      width,
      height,
    }
  }
  const box = { ...sized, x: sized.x - by, y: sized.y - by }
  return object.type === 'walkway'
    ? resizeWalkway(object, box)
    : { ...object, ...box }
}

/**
 * 회전 손잡이를 끄는 중인 마커나 경로. 대상이 없으면 null이다. 경로는
 * 각도 값이 없어, 누른 지점에서 돌아간 만큼을 1도(snap이면 15도) 단위로 돌린다.
 */
function rotatedAt(
  gesture: Extract<Gesture, { kind: 'rotate' }>,
  screen: Point,
  snap: boolean,
) {
  const state = useEditorStore.getState()
  const { view, project } = state
  const object = selectObjects(state).find((o) => o.id === gesture.id)
  const now = screenToDrawing(screen, view)
  if (object && isPath(object)) {
    const box = boundingBox(object.points)
    const angleOf = (p: Point) =>
      (Math.atan2(
        p.y - box.y - box.height / 2,
        p.x - box.x - box.width / 2,
      ) *
        180) /
      Math.PI
    const step = snap ? SNAP_ANGLE : 1
    const turned = angleOf(now) - angleOf(gesture.grab)
    return turnPath(object, Math.round(turned / step) * step, project.canvas)
  }
  if (object?.type === 'sight') {
    const center = { x: object.x, y: object.y, width: 0, height: 0 }
    return { ...object, rotation: angleAt(center, now, snap) }
  }
  if (object?.type !== 'marker' || !turnsFreely(object)) return null
  return turnMarker(object, angleAt(object, now, snap), project.canvas)
}

/**
 * 꼭짓점을 끄는 중이거나 새 점을 누른 객체. 바뀐 것이 없거나 만들 수 없는
 * 모양이면 null이다.
 */
function reshapedAt(
  gesture: Extract<Gesture, { kind: 'vertex' }>,
  screen: Point,
  dragged: boolean,
) {
  const state = useEditorStore.getState()
  const { view, project, snapMode } = state
  const object = selectObjects(state).find((o) => o.id === gesture.id)
  if (!object || !hasVertices(object)) return null
  const { index, insert } = gesture

  let shaped: typeof object | null = object
  let moving = index
  if (insert) {
    if (index >= edgeCount(object)) return null
    const next = object.points[(index + 1) % object.points.length]
    shaped = insertVertex(object, index, midpoint(object.points[index], next))
    moving = index + 1
  }
  if (!shaped || !dragged) return insert ? shaped : null

  const from = shaped.points[moving]
  const now = screenToDrawing(screen, view)
  const to = drawingPoint(
    object.type,
    { x: from.x + now.x - gesture.grab.x, y: from.y + now.y - gesture.grab.y },
    project.canvas,
    project.gridSize,
    stepFor(snapMode, project.gridSize, snapItemOf(object.type)),
    attachFor([object.id]),
  )
  return moveVertex(shaped, moving, to)
}

/** 잰 점을 끄는 중인 치수선. 두 점이 겹치면 null이다. */
function measuredAt(
  gesture: Extract<Gesture, { kind: 'measure' }>,
  screen: Point,
) {
  const state = useEditorStore.getState()
  const { view, project, snapMode } = state
  const object = selectObjects(state).find((o) => o.id === gesture.id)
  if (object?.type !== 'dimension') return null
  const from = object[gesture.which]
  const now = screenToDrawing(screen, view)
  const to = snapPoint(
    { x: from.x + now.x - gesture.grab.x, y: from.y + now.y - gesture.grab.y },
    project.canvas,
    stepFor(snapMode, project.gridSize, null),
    attachFor([object.id]),
  )
  return moveMeasurePoint(object, gesture.which, to)
}

/** 본체를 끄는 중인 치수선. 끈 만큼 중 치수선에 수직인 몫만 거리에 더한다. */
function offsetAt(
  gesture: Extract<Gesture, { kind: 'offset' }>,
  screen: Point,
) {
  const state = useEditorStore.getState()
  const { view, project, snapMode } = state
  const object = selectObjects(state).find((o) => o.id === gesture.id)
  if (object?.type !== 'dimension') return null
  const now = screenToDrawing(screen, view)
  const normal = offsetNormal(object, object.mode)
  const moved =
    (now.x - gesture.grab.x) * normal.x + (now.y - gesture.grab.y) * normal.y
  return setDimensionOffset(
    object,
    snapOffset(
      dimensionOffset(object) + moved,
      stepFor(snapMode, project.gridSize, null),
    ),
  )
}

/**
 * 콜아웃의 기준점·경유점·라벨을 끄는 중이거나 새 경유점을 누른 모습. 바뀐 것이
 * 없거나 더할 수 없으면 null이다.
 */
function calloutPartAt(
  gesture: Extract<Gesture, { kind: 'callout' }>,
  screen: Point,
  dragged: boolean,
): CalloutObject | null {
  const state = useEditorStore.getState()
  const { view, project, snapMode } = state
  const object = selectObjects(state).find((o) => o.id === gesture.id)
  if (object?.type !== 'callout') return null
  const { part } = gesture
  const now = screenToDrawing(screen, view)
  /** from에서 끈 만큼 옮긴 자리. 격자와 붙임에 맞춘다. */
  const placed = (from: Point) =>
    snapPoint(
      { x: from.x + now.x - gesture.grab.x, y: from.y + now.y - gesture.grab.y },
      project.canvas,
      stepFor(snapMode, project.gridSize, null),
      attachFor([object.id]),
    )

  if (part.kind === 'bend') {
    let shaped: CalloutObject | null = object
    if (part.insert) {
      const path = leaderPoints(object)
      if (!path || part.index >= path.length - 1) return null
      shaped = insertCalloutBend(
        object,
        part.index,
        midpoint(path[part.index], path[part.index + 1]),
      )
      // 새 점은 끌지 않고 떼도 더해진다.
      if (!shaped || !dragged) return shaped
    }
    const from = shaped && bendsOf(shaped)[part.index]
    return shaped && from && dragged
      ? moveCalloutBend(shaped, part.index, placed(from))
      : null
  }
  if (!dragged) return null
  if (part.kind === 'anchor') {
    return moveCalloutAnchor(object, placed(object.anchor))
  }
  const center = {
    x: object.x + object.width / 2,
    y: object.y + object.height / 2,
  }
  return moveCalloutLabel(object, placed(center), project.canvas)
}

/** 두 점을 찍은 뒤 커서 쪽에 놓일 거리 */
function placingOffset(start: Point, end: Point, screen: Point) {
  const { view, project, snapMode, presets } = useEditorStore.getState()
  return offsetToward(
    { start, end },
    presets.dimension?.mode as DimensionMode | undefined,
    toInputPoint(screenToDrawing(screen, view), project.canvas, null),
    stepFor(snapMode, project.gridSize, null),
  )
}

/**
 * 화면 지점이 올라간, 하나만 고른 다각형·경로나 꺾은선 콜아웃의 변(구간) 번호.
 * 없으면 null이다.
 */
function edgeUnder(screen: Point): number | null {
  const state = useEditorStore.getState()
  const { tool, selectedIds, view } = state
  if (tool !== 'select' || selectedIds.length !== 1) return null
  const object = selectObjects(state).find((o) => o.id === selectedIds[0])
  if (!object) return null
  let edges: [Point, Point][]
  if (object.type === 'callout') {
    const path = leaderPoints(object)
    if (!path || object.leader !== 'bent') return null
    if (bendsOf(object).length >= MAX_BENDS) return null
    edges = path.slice(1).map((point, i) => [path[i], point])
  } else if (hasVertices(object)) {
    if (object.points.length >= MAX_POLYGON_POINTS) return null
    edges = object.points
      .slice(0, edgeCount(object))
      .map((point, i) => [point, object.points[(i + 1) % object.points.length]])
  } else {
    return null
  }
  let best: number | null = null
  let nearest = EDGE_DISTANCE
  edges.forEach(([from, to], i) => {
    const a = drawingToScreen(from, view)
    const b = drawingToScreen(to, view)
    const away = distanceToSegment(screen, a, b)
    if (distance(a, b) >= EDGE_MIN_LENGTH && away <= nearest) {
      best = i
      nearest = away
    }
  })
  return best
}

/** 손잡이를 끄는 방향에 맞는 커서. rotation은 손잡이가 함께 돈 각도다. */
const resizeCursor = ({ dx, dy }: ResizeHandle, rotation = 0) => {
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI + rotation
  // 마주 보는 방향은 같은 커서라 180도로 접고 45도씩 나눈다.
  return [
    'cursor-ew-resize',
    'cursor-nwse-resize',
    'cursor-ns-resize',
    'cursor-nesw-resize',
  ][Math.round((((angle % 180) + 180) % 180) / 45) % 4]
}

/** 마커의 손잡이만 객체와 함께 돈다. */
const handleTurn = (id: string | undefined) => {
  const state = useEditorStore.getState()
  const object = selectObjects(state).find((o) => o.id === id)
  return object?.type === 'marker' ? object.rotation : 0
}

export function useCanvasInteraction(
  containerRef: RefObject<HTMLElement | null>,
) {
  const [gesture, gestureRef, setGesture] = useLiveState<Gesture | null>(null)
  /** 점을 찍어 그리는 중인 다각형이나 발자국 경로의 점 */
  const [path, pathRef, setPath] = useLiveState<Point[]>([])
  /** 다 잰 거리 측정의 점. 객체가 아니라 화면에만 남는다. */
  const [measured, measuredRef, setMeasured] = useLiveState<Point[]>([])
  const [spaceDown, spaceRef, setSpaceDown] = useLiveState(false)
  const [shiftDown, setShiftDown] = useState(false)
  /** 캔버스 기준 포인터의 화면 좌표 */
  const [pointer, setPointer] = useState<Point | null>(null)
  /** 배치 도구를 든 채 캔버스 위에 있는 포인터. 벗어나면 null이다. */
  const [hover, hoverRef, setHover] = useLiveState<Point | null>(null)
  /** 마우스가 올라가 있는 크기 손잡이 */
  const [overHandle, setOverHandle] = useState<ResizeHandle | null>(null)
  /** 마우스가 마커의 회전 손잡이 위에 있는지 */
  const [overRotate, setOverRotate] = useState(false)
  /** 마우스가 꼭짓점 손잡이나 변의 가운데 점 위에 있는지 */
  const [overPoint, setOverPoint] = useState<'vertex' | 'middle' | null>(null)
  /** 마우스가 올라가 있는, 고른 다각형의 변 */
  const [overEdge, setOverEdge] = useState<number | null>(null)
  /** 직전에 누른 꼭짓점과 그 앞에 누른 꼭짓점. 더블클릭 판정에 쓴다. */
  const vertexPressRef = useRef<{ now: string | null; before: string | null }>({
    now: null,
    before: null,
  })
  /** 마우스가 올라가 있는 객체. 표시에만 쓴다. */
  const [overObject, setOverObject] = useState<string | null>(null)
  /** 마우스가 연결 표기 위에 있는지 */
  const [overLink, setOverLink] = useState(false)
  /** 붙여 넣을 자리. 캔버스 위에 있는 마우스의 화면 좌표이고, 없으면 null */
  const mouseRef = useRef<Point | null>(null)
  /** 클릭이 될 수 있는 누름의 시작 위치 */
  const pressRef = useRef<Point | null>(null)
  /** 직전 클릭이 그리기·선택 입력이었는지. 더블클릭 판정에 쓴다. */
  const tappedRef = useRef(false)
  const [editing, editingRef, setEditing] = useLiveState<TextEditing | null>(
    null,
  )
  /** 선택 도구에서 마지막으로 누른 객체. 글자의 더블클릭 판정에 쓴다. */
  const pressedIdRef = useRef<string | null>(null)

  const toLocal = useCallback(
    (e: { clientX: number; clientY: number }): Point => {
      const rect = containerRef.current!.getBoundingClientRect()
      return { x: e.clientX - rect.left, y: e.clientY - rect.top }
    },
    [containerRef],
  )

  /** 그리던 점으로 객체를 만든다. 점이 모자라면 그대로 둔다. */
  const finishPath = useCallback(() => {
    const state = useEditorStore.getState()
    // 치수선과 콜아웃은 마지막 클릭으로만 확정한다.
    if (state.tool === 'dimension' || isCalloutTool(state.tool)) return
    // 거리 측정은 객체를 만들지 않고 잰 모습만 남긴다.
    if (state.tool === 'ruler') {
      if (pathRef.current.length < 2) return
      setMeasured(pathRef.current)
      setPath([])
      return
    }
    const open = isOpenPathTool(state.tool)
    const created = isConduitTool(state.tool)
      ? createConduit(pathRef.current, state.tool)
      : (state.tool === 'footpath'
          ? createFootpath
          : state.tool === 'route'
            ? createRoute
            : state.tool === 'walkway'
              ? createWalkway
              : createPolygon)(pathRef.current)
    const object = created && withPreset(created, state)
    // 더하지 못하면 그리던 점을 남겨 둔다.
    if (!object || !state.addObject(object)) return
    setPath([])
    // 확정한 경로는 바로 고칠 수 있게 선택 도구로 골라 둔다.
    if (open) {
      state.setTool('select')
      state.select(object.id)
    }
  }, [pathRef, setMeasured, setPath])

  /**
   * 글자 입력을 마친다. content가 null이면 취소다. 빈 내용으로는 글자를
   * 만들지 않고, 고치던 글자는 그대로 둔다. 이력은 여기에서 한 건만 생긴다.
   */
  const finishText = useCallback(
    (content: string | null) => {
      const current = editingRef.current
      if (!current) return
      setEditing(null)
      const { callout } = current
      if (callout) {
        const written = content?.trimEnd() ?? ''
        if (current.isNew) {
          // 텍스트 도구처럼 빈 내용이나 취소는 만들지 않고 버린다.
          if (written.trim()) {
            useEditorStore
              .getState()
              .addObject({ ...callout, content: written })
          }
        } else if (written.trim() && written !== callout.content) {
          useEditorStore
            .getState()
            .editObject(callout.id, (object) =>
              object.type === 'callout' && object.form === 'note'
                ? { ...object, content: written }
                : null,
            )
        }
        return
      }
      const next = content?.trimEnd()
      if (!next?.trim()) return
      const state = useEditorStore.getState()
      if (current.isNew) {
        const text = fitText(
          { ...current.text, content: next },
          state.project.canvas,
        )
        if (!state.addObject(text)) return
        state.setTool('select')
        state.select(text.id)
      } else if (content !== current.text.content) {
        state.editObject(current.text.id, (object, canvas) =>
          setText(object, { content: next }, canvas),
        )
      }
    },
    [editingRef, setEditing],
  )

  const addPathPoint = (screen: Point, shift = false) => {
    const points = pathRef.current
    const point = openPointAt(points, screen, shift)
    const last = points.at(-1)
    // 마지막 점을 다시 누른 것(완료하는 더블클릭 포함)은 겹쳐 찍지 않는다.
    if (
      last &&
      (samePoint(point, last) ||
        distance(
          screen,
          drawingToScreen(last, useEditorStore.getState().view),
        ) <= CLICK_SLOP)
    ) {
      return
    }
    if (points.length < MAX_POLYGON_POINTS) setPath([...points, point])
  }

  /** 치수선의 세 단계: 시작점, 끝점, 놓을 자리 */
  const addDimensionPoint = (screen: Point) => {
    const points = pathRef.current
    const state = useEditorStore.getState()
    if (points.length === 2) {
      const [start, end] = points
      const object = createDimension(
        start,
        end,
        placingOffset(start, end, screen),
      )
      if (object && state.addObject(withPreset(object, state))) setPath([])
      return
    }
    const point = pathPointAt(screen)
    const first = points[0]
    // 같은 자리의 두 점은 잴 것이 없다.
    if (
      first &&
      (samePoint(point, first) ||
        distance(screen, drawingToScreen(first, state.view)) <= CLICK_SLOP)
    ) {
      return
    }
    setPath([...points, point])
  }

  /** 콜아웃의 두 단계: 기준점, 라벨을 놓을 자리 */
  const addCalloutPoint = (screen: Point) => {
    const [anchor] = pathRef.current
    const state = useEditorStore.getState()
    const point = pathPointAt(screen)
    if (!anchor) {
      setPath([point])
      return
    }
    // 기준점을 다시 누른 것은 라벨을 놓는 클릭이 아니다.
    if (
      samePoint(point, anchor) ||
      distance(screen, drawingToScreen(anchor, state.view)) <= CLICK_SLOP
    ) {
      return
    }
    const callout = calloutAt(anchor, point)
    if (callout.form === 'note') {
      // 설명 상자는 놓는 자리에서 바로 글을 넣는다.
      setPath([])
      state.select(null)
      setEditing({ text: noteText(callout), isNew: true, callout })
    } else if (state.addObject(callout)) {
      setPath([])
    }
  }

  const addVertex = (screen: Point, shift: boolean) => {
    const points = pathRef.current
    const point = vertexPointAt(points, screen, shift)
    if (points.length > 0) {
      const first = points[0]
      const { view } = useEditorStore.getState()
      const onFirst =
        samePoint(point, first) ||
        distance(screen, drawingToScreen(first, view)) <= CLOSE_DISTANCE
      if (onFirst && canClosePolygon(points)) {
        finishPath()
        return
      }
      if (samePoint(point, first) || samePoint(point, points.at(-1)!)) return
    }
    // 상한에 닿으면 더 찍지 않는다. 첫 점을 누르거나 Enter로 닫을 수 있다.
    if (points.length >= MAX_POLYGON_POINTS) return
    setPath([...points, point])
  }

  // 우선순위: 휠 클릭·스페이스 드래그(이동) → 선택 도구 → 그리기 도구
  const handlePointerDown = (e: Konva.KonvaEventObject<PointerEvent>) => {
    if (gestureRef.current) return
    pressRef.current = null
    pressedIdRef.current = null
    const { button, shiftKey } = e.evt
    if (button !== 0 && button !== 1) return
    // 꼭짓점을 잇달아 두 번 눌렀는지 보려고, 다른 곳을 누른 것도 남긴다.
    vertexPressRef.current = {
      now: null,
      before: vertexPressRef.current.now,
    }

    // 버튼 등에 남은 포커스가 단축키를 가로채지 않게 한다.
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
    const screen = toLocal(e.evt)
    setPointer(screen)
    setShiftDown(shiftKey)

    if (button === 1 || spaceRef.current) {
      e.evt.preventDefault()
      setGesture({ kind: 'pan', last: screen })
      return
    }

    const { tool, view, select } = useEditorStore.getState()
    if (tool === 'select') {
      // 연결 표기를 누르면 상대 물건으로 간다.
      const badge = e.target.findAncestor('.link-badge', true)
      if (badge) {
        useEditorStore.getState().followLink(badge.attrs.linkFrom)
        return
      }
      const { selectedIds, toggleSelect } = useEditorStore.getState()
      const additive = shiftKey || e.evt.ctrlKey || e.evt.metaKey
      const handle: ResizeHandle | undefined = e.target.attrs.resizeHandle
      const vertex: number | undefined = e.target.attrs.vertexHandle
      const middle: number | undefined = e.target.attrs.middleHandle
      const point = vertex ?? middle
      if (point !== undefined && selectedIds.length === 1) {
        if (vertex !== undefined) {
          vertexPressRef.current.now = `${selectedIds[0]}:${vertex}`
        }
        useEditorStore.getState().setInteracting(true)
        setGesture({
          kind: 'vertex',
          id: selectedIds[0],
          index: point,
          insert: vertex === undefined,
          origin: screen,
          grab: screenToDrawing(screen, view),
          dragged: false,
        })
        return
      }
      // 콜아웃의 기준점·경유점 손잡이와 구간 가운데의 예비 점
      const bendHandle: 'anchor' | number | undefined =
        e.target.attrs.calloutHandle
      const bendMiddle: number | undefined = e.target.attrs.calloutMiddle
      if (
        (bendHandle !== undefined || bendMiddle !== undefined) &&
        selectedIds.length === 1
      ) {
        if (typeof bendHandle === 'number') {
          vertexPressRef.current.now = `${selectedIds[0]}:b${bendHandle}`
        }
        useEditorStore.getState().setInteracting(true)
        setGesture({
          kind: 'callout',
          id: selectedIds[0],
          part:
            bendHandle === 'anchor'
              ? { kind: 'anchor' }
              : {
                  kind: 'bend',
                  index: (bendHandle ?? bendMiddle) as number,
                  insert: bendHandle === undefined,
                },
          origin: screen,
          grab: screenToDrawing(screen, view),
          dragged: false,
        })
        return
      }
      if (e.target.attrs.rotateHandle && selectedIds.length === 1) {
        useEditorStore.getState().setInteracting(true)
        setGesture({
          kind: 'rotate',
          id: selectedIds[0],
          origin: screen,
          grab: screenToDrawing(screen, view),
          dragged: false,
        })
        return
      }
      if (handle && selectedIds.length === 1) {
        useEditorStore.getState().setInteracting(true)
        setGesture({
          kind: 'resize',
          id: selectedIds[0],
          handle,
          origin: screen,
          grab: screenToDrawing(screen, view),
          dragged: false,
        })
        return
      }
      const node = e.target.findAncestor('.plan-object', true)
      // 잰 점은 고르지 않은 치수선에서도 바로 끈다. 손잡이는 객체 묶음 밖이다.
      const which: 'start' | 'end' | undefined = e.target.attrs.measurePoint
      const measured = node ? node.id() : selectedIds[0]
      if (which && measured && !additive) {
        useEditorStore.getState().setInteracting(true)
        select(measured)
        setGesture({
          kind: 'measure',
          id: measured,
          which,
          origin: screen,
          grab: screenToDrawing(screen, view),
          dragged: false,
        })
        return
      }
      const pressed = selectObjects(useEditorStore.getState()).find(
        (o) => o.id === node?.id(),
      )
      if (node && additive) {
        toggleSelect(node.id())
      } else if (pressed?.type === 'dimension') {
        // 본체를 끌면 거리만 바뀐다. 보조선은 고르기만 한다.
        if (e.target.name() !== 'dimension-body') {
          select(pressed.id)
          return
        }
        useEditorStore.getState().setInteracting(true)
        if (!selectedIds.includes(pressed.id)) select(pressed.id)
        setGesture({
          kind: 'offset',
          id: pressed.id,
          origin: screen,
          grab: screenToDrawing(screen, view),
          dragged: false,
        })
      } else if (node) {
        pressedIdRef.current = node.id()
        // 속성 단은 누르고 있는 동안 바뀌지 않으므로 선택보다 먼저 알린다.
        useEditorStore.getState().setInteracting(true)
        // 하나만 고른 콜아웃의 라벨은 그것만 따로 끈다. 연결선과 그 밖은 전체다.
        if (
          pressed?.type === 'callout' &&
          selectedIds.length === 1 &&
          selectedIds[0] === pressed.id &&
          e.target.findAncestor('.callout-label', true)
        ) {
          setGesture({
            kind: 'callout',
            id: pressed.id,
            part: { kind: 'label' },
            origin: screen,
            grab: screenToDrawing(screen, view),
            dragged: false,
          })
          return
        }
        // 이미 고른 것을 누르면 고른 것을 모두 함께 끈다.
        if (!selectedIds.includes(node.id())) select(node.id())
        setGesture({
          kind: 'move',
          id: node.id(),
          origin: screen,
          grab: screenToDrawing(screen, view),
          dragged: false,
        })
      } else {
        pressRef.current = screen
        setGesture({
          kind: 'box',
          origin: screen,
          start: screenToDrawing(screen, view),
          additive,
          dragged: false,
        })
      }
      return
    }

    pressRef.current = screen
    if (tool === 'rect' || tool === 'wall' || tool === 'textbox') {
      setGesture({
        kind: 'draw',
        shape: tool,
        origin: screen,
        start: inputPointAt(screen),
        dragged: false,
      })
    }
  }

  const handleClick = (e: ReactMouseEvent) => {
    const press = pressRef.current
    pressRef.current = null
    const screen = toLocal(e)
    tappedRef.current =
      press !== null && distance(press, screen) <= CLICK_SLOP
    if (!tappedRef.current) return

    const state = useEditorStore.getState()
    const { tool, select, addObject } = state
    if (tool === 'select') {
      if (!e.shiftKey && !e.ctrlKey && !e.metaKey) select(null)
      return
    }
    if (tool === 'text') {
      const point = screenToDrawing(screen, state.view)
      const { width, height } = state.project.canvas
      const inside =
        point.x >= 0 && point.y >= 0 && point.x <= width && point.y <= height
      if (inside && e.detail <= 1) {
        select(null)
        setEditing({ text: withPreset(createText(point), state), isNew: true })
      }
      return
    }
    const placer = placerFor(state)
    // 방금 놓은 물건을 누르면 배치하지 않고 그 물건을 선택한다.
    // 빠른 두 번째 클릭도 막히지 않도록 더블클릭 가드보다 먼저 본다.
    if (placer && pressedJustPlaced(state, hoverRef.current ?? screen)) {
      state.setTool('select')
      select(state.lastPlacedId)
      return
    }
    // 더블클릭의 두 번째 클릭은 점이나 객체를 겹쳐 만들지 않는다.
    if (e.detail > 1) return
    if (tool === 'polygon') addVertex(screen, e.shiftKey)
    if (isOpenPathTool(tool)) {
      addPathPoint(hoverRef.current ?? screen, e.shiftKey)
    }
    if (tool === 'dimension') addDimensionPoint(screen)
    if (isCalloutTool(tool)) addCalloutPoint(screen)
    if (tool === 'ruler') {
      // 다 잰 뒤에 찍으면 새로 잰다.
      setMeasured([])
      addPathPoint(screen)
    }
    // click 이벤트의 좌표는 정수로 반올림될 수 있어,
    // 미리보기와 같은 포인터 좌표를 쓴다.
    const placed = placedAt(hoverRef.current ?? screen)
    if (placed) {
      addObject(placed)
      useEditorStore.setState({ lastPlacedId: placed.id })
    }
  }

  const trackHover = (e: ReactPointerEvent) => {
    const placing = placerFor(useEditorStore.getState())
    mouseRef.current = toLocal(e)
    setHover(placing ? mouseRef.current : null)
    setOverEdge(edgeUnder(mouseRef.current))
  }

  const trackTarget = (e: Konva.KonvaEventObject<PointerEvent>) => {
    const handle: ResizeHandle | undefined = e.target.attrs.resizeHandle
    setOverHandle(handle ?? null)
    setOverRotate(Boolean(e.target.attrs.rotateHandle))
    setOverPoint(
      e.target.attrs.vertexHandle !== undefined ||
        e.target.attrs.measurePoint !== undefined ||
        e.target.attrs.calloutHandle !== undefined
        ? 'vertex'
        : e.target.attrs.middleHandle !== undefined ||
            e.target.attrs.calloutMiddle !== undefined
          ? 'middle'
          : null,
    )
    const node = e.target.findAncestor('.plan-object', true)
    setOverObject(node?.id() ?? null)
    setOverLink(Boolean(e.target.findAncestor('.link-badge', true)))
  }

  const clearHover = () => {
    setOverHandle(null)
    setOverRotate(false)
    setOverPoint(null)
    setOverEdge(null)
    setOverObject(null)
    setOverLink(false)
    mouseRef.current = null
    setHover(null)
  }

  const handleDoubleClick = () => {
    const state = useEditorStore.getState()
    if (state.tool === 'select') {
      const { now, before } = vertexPressRef.current
      if (now !== null) {
        // 두 번 모두 같은 꼭짓점을 눌렀을 때만 뺀다.
        if (now !== before) return
        vertexPressRef.current = { now: null, before: null }
        const [id, index] = now.split(':')
        // 콜아웃의 경유점은 번호 앞에 b가 붙는다.
        state.editObject(id, (object) =>
          object.type === 'callout'
            ? removeCalloutBend(object, Number(index.slice(1)))
            : hasVertices(object)
              ? removeVertex(object, Number(index))
              : null,
        )
        setOverPoint(null)
        setOverEdge(null)
        return
      }
      const target = selectObjects(state).find(
        (o) => o.id === pressedIdRef.current,
      )
      pressedIdRef.current = null
      if (target?.type === 'callout' && target.form === 'note') {
        state.select(target.id)
        setEditing({ text: noteText(target), isNew: false, callout: target })
        return
      }
      if (target?.type !== 'text') return
      state.select(target.id)
      setEditing({ text: target, isNew: false })
    } else if (
      tappedRef.current &&
      (isPathTool(state.tool) || state.tool === 'ruler')
    ) {
      finishPath()
    }
  }

  // 캔버스 밖으로 나가도 드래그가 이어지도록 window에서 받는다.
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const current = gestureRef.current
      if (!current && pathRef.current.length === 0) return
      // 버튼을 뗀 이벤트를 놓친 경우
      if (current && e.buttons === 0) {
        setGesture(null)
        return
      }
      const screen = toLocal(e)
      setPointer(screen)
      setShiftDown(e.shiftKey)
      if (!current) return

      if (current.kind === 'pan') {
        useEditorStore
          .getState()
          .pan(screen.x - current.last.x, screen.y - current.last.y)
        setGesture({ kind: 'pan', last: screen })
      } else if (
        !current.dragged &&
        distance(current.origin, screen) > CLICK_SLOP
      ) {
        setGesture({ ...current, dragged: true })
      }
    }

    const up = (e: PointerEvent) => {
      const current = gestureRef.current
      if (!current) return
      setGesture(null)
      if (current.kind === 'pan') return

      const screen = toLocal(e)
      const dragged =
        current.dragged || distance(current.origin, screen) > CLICK_SLOP
      if (current.kind === 'vertex') {
        // 새 점은 끌지 않고 떼도 더해진다. 더하기와 끌기를 합쳐 이력 한 건이다.
        if (dragged) vertexPressRef.current.now = null
        const next = reshapedAt(current, screen, dragged)
        if (next) {
          useEditorStore.getState().editObject(current.id, () => next)
          setOverEdge(null)
        }
        return
      }
      if (current.kind === 'callout') {
        // 새 경유점은 끌지 않고 떼도 더해진다.
        if (dragged) vertexPressRef.current.now = null
        const next = calloutPartAt(current, screen, dragged)
        if (next) {
          useEditorStore.getState().editObject(current.id, () => next)
          setOverEdge(null)
        }
        return
      }
      if (!dragged) {
        // 여럿 중 하나를 끌지 않고 눌렀다 떼면 그것만 고른다.
        if (current.kind === 'move' || current.kind === 'offset') {
          useEditorStore.getState().select(current.id)
        }
        return
      }

      const state = useEditorStore.getState()
      const { addObject, moveObjects } = state
      if (current.kind === 'box') {
        const touched = objectsTouching(
          selectObjects(state),
          current.start,
          screenToDrawing(screen, state.view),
        )
        const kept = current.additive ? state.selectedIds : []
        state.selectMany([...new Set([...kept, ...touched])])
      } else if (current.kind === 'rotate') {
        const next = rotatedAt(current, screen, e.shiftKey)
        if (next) state.editObject(current.id, () => next)
      } else if (current.kind === 'measure') {
        const next = measuredAt(current, screen)
        if (next) state.editObject(current.id, () => next)
      } else if (current.kind === 'offset') {
        const next = offsetAt(current, screen)
        if (next) state.editObject(current.id, () => next)
      } else if (current.kind === 'resize') {
        const next = resizedAt(current, screen, e.shiftKey)
        if (next) {
          const { x, y, width, height } = next
          useEditorStore
            .getState()
            .resizeObject(next.id, { x, y, width, height })
        }
      } else if (current.kind === 'draw' && current.shape === 'textbox') {
        const box = createTextBox(current.start, inputPointAt(screen))
        if (box) {
          state.select(null)
          setEditing({ text: withPreset(box, state), isNew: true })
        }
      } else if (current.kind === 'draw') {
        const object = shapeFromDrag(
          current.shape,
          current.start,
          current.shape === 'wall'
            ? wallEndAt(current.start, screen, e.shiftKey)
            : inputPointAt(screen),
          undefined,
          useEditorStore.getState().placementKind,
        )
        if (object) addObject(object)
      } else {
        const move = moveAt(current.id, current.grab, screen)
        if (move) moveObjects(move.ids, move.delta)
      }
    }

    const cancel = () => setGesture(null)

    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('blur', cancel)
    }
  }, [gestureRef, pathRef, setEditing, setGesture, toLocal])

  /** 그리던 도형이나 드래그 중인 동작을 버린다. */
  const cancelInProgress = useCallback(() => {
    // 버튼을 누른 채였어도 떼는 동작으로 확정되지 않는다.
    setGesture(null)
    // 치수선은 한 단계씩 되돌린다.
    setPath(
      useEditorStore.getState().tool === 'dimension'
        ? pathRef.current.slice(0, -1)
        : [],
    )
    setMeasured([])
    pressRef.current = null
  }, [pathRef, setGesture, setMeasured, setPath])

  // 캔버스의 우클릭은 취소에 쓰므로 브라우저 메뉴를 띄우지 않는다.
  // 확장 프로그램 같은 다른 스크립트가 이벤트 전달을 끊어도 막을 수 있게
  // 창의 캡처 단계에서 받는다.
  useEffect(() => {
    /** 캔버스에서 누른 우클릭은 바깥에서 떼도 메뉴를 막는다. */
    let pressedOnCanvas = false
    const onCanvas = (e: Event) =>
      !(e.target instanceof HTMLTextAreaElement) &&
      (containerRef.current?.contains(e.target as Node) ?? false)
    const press = (e: PointerEvent) => {
      if (e.button === 2 && e.buttons & 2) pressedOnCanvas = onCanvas(e)
    }
    const menu = (e: MouseEvent) => {
      if (onCanvas(e) || (pressedOnCanvas && e.button === 2)) {
        e.preventDefault()
      }
      pressedOnCanvas = false
    }
    window.addEventListener('pointerdown', press, true)
    window.addEventListener('pointermove', press, true)
    window.addEventListener('contextmenu', menu, true)
    return () => {
      window.removeEventListener('pointerdown', press, true)
      window.removeEventListener('pointermove', press, true)
      window.removeEventListener('contextmenu', menu, true)
    }
  }, [containerRef])

  // 캔버스 우클릭은 진행 중인 것만 취소한다. 선택과 그 밖의 도구는 그대로다.
  useEffect(() => {
    // 다른 버튼을 누른 채의 우클릭은 pointerdown 없이 pointermove로 온다.
    const rightPress = (e: PointerEvent) => {
      if (e.button !== 2 || !(e.buttons & 2)) return
      if (e.target instanceof HTMLTextAreaElement) return
      if (!containerRef.current?.contains(e.target as Node)) return
      const current = gestureRef.current
      const state = useEditorStore.getState()
      if (
        pathRef.current.length > 0 ||
        measuredRef.current.length > 0 ||
        current?.kind === 'draw' ||
        current?.kind === 'move' ||
        current?.kind === 'resize' ||
        current?.kind === 'rotate' ||
        current?.kind === 'vertex' ||
        current?.kind === 'callout' ||
        current?.kind === 'measure' ||
        current?.kind === 'offset' ||
        current?.kind === 'box'
      ) {
        cancelInProgress()
      } else if (
        // 배치 미리보기가 떠 있으면 선택 도구로 돌아간다.
        !current &&
        !spaceRef.current &&
        placerFor(state) &&
        hoverRef.current
      ) {
        state.setTool('select')
      }
    }
    window.addEventListener('pointerdown', rightPress, true)
    window.addEventListener('pointermove', rightPress, true)
    return () => {
      window.removeEventListener('pointerdown', rightPress, true)
      window.removeEventListener('pointermove', rightPress, true)
    }
  }, [
    cancelInProgress,
    containerRef,
    gestureRef,
    hoverRef,
    measuredRef,
    pathRef,
    spaceRef,
  ])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShiftDown(true)
      const target = e.target instanceof Element ? e.target : null
      // 방향키 이동은 든 도구와 상관없이 고른 것을 옮긴다.
      const nudge = NUDGE[e.key]
      if (nudge && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const state = useEditorStore.getState()
        const current = gestureRef.current
        // 놓은 직후에는 고른 것이 없어, 방금 놓은 것을 옮긴다.
        const ids = state.selectedIds.length
          ? state.selectedIds
          : placerFor(state) && state.lastPlacedId
            ? [state.lastPlacedId]
            : []
        const free = current === null || current.kind === 'pan'
        if (ids.length && free && !target?.closest(ARROW_USERS)) {
          e.preventDefault()
          const step = e.shiftKey ? NUDGE_FAST : NUDGE_STEP
          const delta = { x: nudge.x * step, y: nudge.y * step }
          state.nudgeSelected(delta, e.repeat, ids)
          return
        }
      }
      // 입력 칸과 대화 상자 안의 키는 도면 단축키로 쓰지 않는다.
      // 선택 목록에는 복사할 글자가 없어 Ctrl+C·V는 그대로 도면에 쓴다.
      const clip =
        (e.ctrlKey || e.metaKey) && (e.code === 'KeyC' || e.code === 'KeyV')
      const typing = 'input, textarea, [contenteditable], dialog'
      if (target?.closest(clip ? typing : `${typing}, select`)) return
      // 포커스가 있는 버튼에서는 스페이스와 Enter의 기본 동작을 유지한다.
      const onButton = Boolean(target?.closest('button'))

      const drafting = pathRef.current.length > 0
      const current = gestureRef.current
      const state = useEditorStore.getState()
      const {
        tool,
        selectedIds,
        select,
        removeObjects,
        rotatePlacement,
        togglePlacementFlip,
        cyclePlacementKind,
        setTool,
      } = state
      const placer = placerFor(state)
      // 배치 키는 한글 입력 상태에서도 동작하도록 자판 위치(code)로 판정한다.
      // Ctrl+R, Ctrl+F 같은 브라우저 단축키는 건드리지 않는다.
      const plain = !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey

      if (e.code === 'Space' && !onButton) {
        e.preventDefault()
        setSpaceDown(true)
      } else if (e.key === 'Enter' && drafting && !onButton) {
        e.preventDefault()
        finishPath()
      } else if (e.key === 'Escape' || e.code === 'Escape') {
        // 한 번에 한 단계: 진행 중인 동작 취소 → 선택 해제 → 선택 도구로 복귀
        // 길게 눌러 반복되는 입력은 다음 단계로 넘기지 않는다.
        e.preventDefault()
        if (e.repeat) return
        if (drafting || current || measuredRef.current.length > 0) {
          cancelInProgress()
        } else if (selectedIds.length) {
          select(null)
        } else if (tool !== 'select') {
          setTool('select')
        }
      } else if (
        (e.code === 'KeyZ' || (e.code === 'KeyY' && !e.shiftKey)) &&
        (e.ctrlKey || e.metaKey) &&
        !e.altKey
      ) {
        e.preventDefault()
        // 누르고 있어도 한 번에 한 건이다. 그리기·이동 중에는 하지 않고,
        // 진행 중인 동작의 취소는 Esc가 맡는다. 놓기 전의 미리보기는
        // 진행 중이 아니다.
        const busy = drafting || (current !== null && current.kind !== 'pan')
        const forward = e.code === 'KeyY' || e.shiftKey
        if (e.repeat || busy) return
        if (forward) state.redo()
        else state.undo()
      } else if (
        (e.code === 'KeyC' || e.code === 'KeyV' || e.code === 'KeyD') &&
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        !e.altKey
      ) {
        // 고른 것도 복사한 것도 없으면 브라우저의 복사·붙여넣기를 둔다.
        // Ctrl+D는 늘 막아 즐겨찾기 창이 뜨지 않게 한다.
        const busy = drafting || (current !== null && current.kind !== 'pan')
        const acts =
          e.code === 'KeyV'
            ? state.clipboard.length > 0
            : selectedIds.length > 0
        if (acts || e.code === 'KeyD') e.preventDefault()
        if (e.repeat || busy || !acts) return
        if (e.code === 'KeyC') state.copySelected()
        else if (e.code === 'KeyD') state.duplicateSelected()
        else {
          const mouse = mouseRef.current
          state.paste(mouse && screenToDrawing(mouse, state.view))
        }
      } else if (
        e.code === 'KeyG' &&
        (e.ctrlKey || e.metaKey) &&
        !e.altKey
      ) {
        // 브라우저의 찾기 단축키가 뜨지 않게 늘 막는다.
        e.preventDefault()
        const busy = drafting || (current !== null && current.kind !== 'pan')
        if (e.repeat || busy) return
        if (e.shiftKey) state.ungroupSelected()
        else state.groupSelected()
      } else if (e.key === 'Backspace' && drafting) {
        e.preventDefault()
        setPath(pathRef.current.slice(0, -1))
      } else if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        !drafting &&
        selectedIds.length
      ) {
        e.preventDefault()
        if (current && current.kind !== 'pan') setGesture(null)
        removeObjects(selectedIds)
      } else if (e.code === 'KeyR' && plain && placer) {
        e.preventDefault()
        rotatePlacement()
      } else if (
        e.code === 'Tab' &&
        plain &&
        toolKinds(tool).length > 1 &&
        !target?.closest('input, textarea, select, [contenteditable]')
      ) {
        e.preventDefault()
        cyclePlacementKind()
      } else if (e.code === 'KeyF' && plain && placer?.flippable) {
        e.preventDefault()
        togglePlacementFlip()
      } else if (
        (e.code === 'KeyR' || e.code === 'KeyF') &&
        plain &&
        !placer &&
        selectedIds.length &&
        !drafting &&
        (current === null || current.kind === 'pan')
      ) {
        // 배치 도구가 아니면 R·F는 고른 객체를 바꾼다.
        e.preventDefault()
        if (e.code === 'KeyR') state.rotateSelected()
        else state.flipSelected()
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShiftDown(false)
      if (e.code === 'Space' && spaceRef.current) {
        e.preventDefault()
        setSpaceDown(false)
      }
    }
    const release = () => {
      setSpaceDown(false)
      setShiftDown(false)
    }

    // 확장 프로그램 등이 전달을 끊어도 단축키가 닿도록 캡처 단계에서 받는다.
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('keyup', onKeyUp, true)
    window.addEventListener('blur', release)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('keyup', onKeyUp, true)
      window.removeEventListener('blur', release)
    }
  }, [
    cancelInProgress,
    finishPath,
    measuredRef,
    gestureRef,
    pathRef,
    spaceRef,
    setGesture,
    setPath,
    setSpaceDown,
  ])

  // 상단 막대의 실행 취소 버튼도 진행 중에는 막는다.
  const interacting =
    path.length > 0 || (gesture !== null && gesture.kind !== 'pan')
  useEffect(() => {
    useEditorStore.getState().setInteracting(interacting)
  }, [interacting])

  // 크기를 바꾸다 캔버스 밖으로 나가도 커서가 이어지게 문서에도 건다.
  let dragCursor = ''
  if (gesture?.kind === 'resize') {
    dragCursor = resizeCursor(gesture.handle, handleTurn(gesture.id)).replace(
      'cursor-',
      '',
    )
  } else if (gesture?.kind === 'rotate') {
    dragCursor = 'grabbing'
  } else if (
    gesture?.kind === 'vertex' ||
    gesture?.kind === 'callout' ||
    gesture?.kind === 'measure' ||
    gesture?.kind === 'offset'
  ) {
    dragCursor = 'move'
  }
  useEffect(() => {
    document.body.style.cursor = dragCursor
    return () => {
      document.body.style.cursor = ''
    }
  }, [dragCursor])

  // 도구나 시트를 바꾸면 그리던 것을 버린다.
  useEffect(
    () =>
      useEditorStore.subscribe((state, previous) => {
        const same =
          state.tool === previous.tool && state.sheetId === previous.sheetId
        if (same) return
        pressRef.current = null
        setGesture(null)
        setPath([])
        setMeasured([])
      }),
    [setGesture, setMeasured, setPath],
  )

  // 미리보기는 대상 객체와 보기, 배치 값이 바뀔 때마다 다시 계산하므로
  // 스토어 전체를 구독한다.
  const store = useEditorStore()
  const { tool, view, project, snapMode } = store
  const shownObjects = selectObjects(store)
  const itemId = store.libraryItemId
  const kind = store.placementKind

  // 미리보기는 포인터와 현재 보기에서 매번 계산한다. (확대 중에도 따라온다)
  const step = stepFor(snapMode, project.gridSize, itemId)
  const previewPoint = (screen: Point) =>
    drawingPoint(
      tool,
      screenToDrawing(screen, view),
      project.canvas,
      project.gridSize,
      snapsOnPlace(tool) ? null : step,
    )
  const cursorPoint = pointer && previewPoint(pointer)

  // 화면을 옮기는 중에는 놓일 객체를 보여 주지 않는다.
  const panning = spaceDown || gesture?.kind === 'pan'
  const ghost = hover && !panning ? placedAt(hover, 'ghost') : null

  const draft =
    gesture?.kind === 'draw' && gesture.dragged && cursorPoint
      ? shapeFromDrag(
          gesture.shape,
          gesture.start,
          gesture.shape === 'wall'
            ? wallEndAt(gesture.start, pointer!, shiftDown)
            : cursorPoint,
          'draft',
          kind,
        )
      : null

  // 경로는 점이 찍힐 때와 같은 자리를 커서로 쓴다.
  const pathCursor = isOpenPathTool(tool)
    ? pointer && openPointAt(path, pointer, shiftDown)
    : tool === 'polygon'
      ? pointer && vertexPointAt(path, pointer, shiftDown)
      : cursorPoint
  const pathDraft: PathDraft | null =
    path.length > 0 && isPathTool(tool)
      ? { tool, points: path, cursor: pathCursor }
      : null

  // 크기나 각도를 바꾸는 중의 모습
  let resizePreview: PlanObject | null = null
  if (gesture?.kind === 'resize' && gesture.dragged && pointer) {
    resizePreview = resizedAt(gesture, pointer, shiftDown)
  } else if (gesture?.kind === 'rotate' && gesture.dragged && pointer) {
    resizePreview = rotatedAt(gesture, pointer, shiftDown)
  } else if (gesture?.kind === 'vertex' && pointer) {
    resizePreview = reshapedAt(gesture, pointer, gesture.dragged)
  } else if (gesture?.kind === 'callout' && pointer) {
    resizePreview = calloutPartAt(gesture, pointer, gesture.dragged)
  } else if (gesture?.kind === 'measure' && gesture.dragged && pointer) {
    resizePreview = measuredAt(gesture, pointer)
  } else if (gesture?.kind === 'offset' && gesture.dragged && pointer) {
    resizePreview = offsetAt(gesture, pointer)
  }

  // 치수선: 끝점을 찍기 전에는 커서까지 재고, 찍은 뒤에는 놓일 자리를 보인다.
  const presetPreview = (object: DimensionObject | null) =>
    object && withPreset(object, store)
  let dimensionDraft: DimensionDraft | null = null
  let dimensionCursor: Point | null = null
  if (tool === 'dimension' && path.length > 0) {
    const [start, end] = path
    if (end) {
      dimensionDraft = {
        points: path,
        preview: presetPreview(
          createDimension(
            start,
            end,
            pointer ? placingOffset(start, end, pointer) : DEFAULT_OFFSET,
            'draft',
          ),
        ),
      }
    } else {
      dimensionCursor = pointer && pathPointAt(pointer)
      dimensionDraft = {
        points: path,
        preview:
          dimensionCursor &&
          presetPreview(createDimension(start, dimensionCursor, 0, 'draft')),
      }
    }
  }

  // 콜아웃: 기준점을 찍은 뒤에는 커서 자리에 놓일 모습을 보인다.
  let calloutDraft: CalloutDraft | null = null
  let calloutCursor: Point | null = null
  if (isCalloutTool(tool) && path.length > 0) {
    calloutCursor = pointer && pathPointAt(pointer)
    calloutDraft = {
      anchor: path[0],
      preview: calloutCursor && calloutAt(path[0], calloutCursor, 'draft'),
    }
  }

  let ruler: RulerDraft | null = null
  if (tool === 'ruler' && path.length > 0) {
    ruler = { points: path, cursor: pointer && pathPointAt(pointer) }
  } else if (tool === 'ruler' && measured.length > 0) {
    ruler = { points: measured, cursor: null }
  }

  const movePreview =
    gesture?.kind === 'move' && gesture.dragged && pointer
      ? moveAt(gesture.id, gesture.grab, pointer)
      : null

  // 글자 상자를 긋는 동안에도 같은 점선 사각형으로 보여 준다.
  let selectionBox: Box | null = null
  if (gesture?.kind === 'box' && gesture.dragged && pointer) {
    selectionBox = boundingBox([gesture.start, screenToDrawing(pointer, view)])
  } else if (
    gesture?.kind === 'draw' &&
    gesture.shape === 'textbox' &&
    gesture.dragged &&
    cursorPoint
  ) {
    selectionBox = boundingBox([gesture.start, cursorPoint])
  }

  // 움직이거나 놓는 객체의 선 가운데 다른 객체의 선과 겹친 것에 안내선을 긋는다.
  const guidesFor = (moving: SnapLines, excluded: string[]) =>
    store.attachSnap
      ? alignedLines(
          moving,
          snapLines(
            shownObjects
              .filter((o) => !excluded.includes(o.id))
              .map(boundsOf),
          ),
        )
      : null
  let guides: SnapLines | null = null
  if (movePreview && gesture?.kind === 'move') {
    const anchor = shownObjects.find((o) => o.id === gesture.id)
    if (anchor) {
      const moved = translateObject(anchor, movePreview.delta)
      guides = guidesFor(snapLines([attachBox(moved)]), movePreview.ids)
    }
  } else if (
    resizePreview &&
    isResizable(resizePreview) &&
    resizePreview.type !== 'marker' &&
    gesture?.kind === 'resize'
  ) {
    // 크기 변경은 끄는 변만 본다.
    const { dx, dy } = gesture.handle
    const edge = (start: number, size: number, dir: number) =>
      dir === 0 ? [] : [axisLines(start, size)[dir > 0 ? 2 : 0]]
    guides = guidesFor(
      {
        x: edge(resizePreview.x, resizePreview.width, dx),
        y: edge(resizePreview.y, resizePreview.height, dy),
      },
      [resizePreview.id],
    )
  } else if (
    resizePreview &&
    hasVertices(resizePreview) &&
    gesture?.kind === 'vertex' &&
    gesture.dragged
  ) {
    // 끄는 점을 지나는 선만 본다.
    const moved =
      resizePreview.points[gesture.index + (gesture.insert ? 1 : 0)]
    guides = guidesFor({ x: [moved.x], y: [moved.y] }, [resizePreview.id])
  } else if (
    resizePreview?.type === 'callout' &&
    gesture?.kind === 'callout' &&
    gesture.dragged
  ) {
    // 끄는 점을 지나는 선만 본다. 라벨은 가운데를 본다.
    const { part } = gesture
    const moved =
      part.kind === 'anchor'
        ? resizePreview.anchor
        : part.kind === 'bend'
          ? bendsOf(resizePreview)[part.index]
          : {
              x: resizePreview.x + resizePreview.width / 2,
              y: resizePreview.y + resizePreview.height / 2,
            }
    if (moved) {
      guides = guidesFor({ x: [moved.x], y: [moved.y] }, [resizePreview.id])
    }
  } else if (
    resizePreview?.type === 'dimension' &&
    gesture?.kind === 'measure'
  ) {
    const moved = resizePreview[gesture.which]
    guides = guidesFor({ x: [moved.x], y: [moved.y] }, [resizePreview.id])
  } else if (dimensionCursor && !panning) {
    guides = guidesFor({ x: [dimensionCursor.x], y: [dimensionCursor.y] }, [])
  } else if (calloutCursor && !panning) {
    guides = guidesFor({ x: [calloutCursor.x], y: [calloutCursor.y] }, [])
  } else if (ruler?.cursor && !panning) {
    guides = guidesFor({ x: [ruler.cursor.x], y: [ruler.cursor.y] }, [])
  } else if (ghost) {
    guides = guidesFor(snapLines([attachBox(ghost)]), [])
  } else if (pathDraft && isOpenPathTool(tool) && pathCursor && !panning) {
    guides = guidesFor({ x: [pathCursor.x], y: [pathCursor.y] }, [])
  }

  let cursor = tool === 'select' ? '' : 'cursor-crosshair'
  if (tool === 'text') cursor = 'cursor-text'
  if (spaceDown) cursor = 'cursor-grab'
  if (gesture?.kind === 'pan') cursor = 'cursor-grabbing'
  if (movePreview) cursor = 'cursor-move'
  // 크기를 바꾸는 동안에는 포인터가 손잡이를 벗어나도 같은 커서를 둔다.
  const resizing = gesture?.kind === 'resize' ? gesture.handle : null
  const handle =
    resizing ??
    (!gesture && !spaceDown && tool === 'select' && store.selectedIds.length === 1
      ? overHandle
      : null)
  if (handle) {
    cursor = resizeCursor(
      handle,
      handleTurn(gesture?.kind === 'resize' ? gesture.id : store.selectedIds[0]),
    )
  }
  if (!gesture && !spaceDown && tool === 'select' && overRotate) {
    cursor = 'cursor-grab'
  }
  if (gesture?.kind === 'rotate') cursor = 'cursor-grabbing'
  if (!gesture && !spaceDown && tool === 'select' && overPoint) {
    cursor = overPoint === 'vertex' ? 'cursor-move' : 'cursor-copy'
  }
  if (
    gesture?.kind === 'vertex' ||
    gesture?.kind === 'callout' ||
    gesture?.kind === 'measure' ||
    gesture?.kind === 'offset'
  ) {
    cursor = 'cursor-move'
  }

  if (overLink && !gesture && !spaceDown && tool === 'select') {
    cursor = 'cursor-pointer'
  }

  // 변의 가운데에 보이는 예비 점. 꼭짓점 위나 무언가 하는 중에는 없다.
  const middleEdge =
    tool === 'select' && !gesture && !spaceDown && overPoint !== 'vertex'
      ? overEdge
      : null

  // 누르면 선택될 객체를 알려 준다. 끄는 중이나 다른 도구에서는 없다.
  const hoveredId =
    tool === 'select' && !gesture && !spaceDown ? overObject : null

  return {
    handlePointerDown,
    handleClick,
    handleDoubleClick,
    trackHover,
    trackTarget,
    clearHover,
    cursor,
    draft,
    pathDraft,
    dimensionDraft,
    calloutDraft,
    ruler,
    ghost,
    movePreview,
    resizePreview,
    selectionBox,
    guides,
    hoveredId,
    middleEdge,
    editing,
    finishText,
  }
}
