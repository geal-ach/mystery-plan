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
  constrainToAxis,
  distance,
  drawingToScreen,
  resizeBox,
  type ResizeHandle,
  samePoint,
  screenToDrawing,
  type SnapLines,
  toInputPoint,
} from '../geometry'
import {
  attachBox,
  boundsOf,
  createPolygon,
  createRect,
  createText,
  createTextBox,
  createWall,
  fitText,
  groupMoveDelta,
  objectsTouching,
  placerFor,
  toolKinds,
  isGround,
  isResizable,
  placeObject,
  setText,
  snapLines,
  stepFor,
  translateObject,
  turnMarker,
} from '../objects'
import { MAX_POLYGON_POINTS } from '../files'
import { libraryItem } from '../library'
import { angleAt, nextMarkerNumber, resizeMarker } from '../markers'
import { useEditorStore } from '../store'
import { TEXT_BOX_MIN, turnSize } from '../text'
import type { PlanObject, Point, TextObject, Tool } from '../types'

/** 이 화면 거리(px) 안에서 누르고 떼면 드래그가 아니라 클릭이다. */
const CLICK_SLOP = 4
/** 다각형의 첫 점을 다시 클릭한 것으로 보는 화면 거리(px) */
const CLOSE_DISTANCE = 10
/** 붙임 스냅이 걸리는 화면 거리(px) */
const ATTACH_DISTANCE = 8

type DragShape = 'rect' | 'wall' | 'textbox'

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
  /** 마커의 회전 손잡이를 끄는 중 */
  | { kind: 'rotate'; id: string; origin: Point; dragged: boolean }

/** 열려 있는 글자 입력 칸. isNew면 아직 도면에 없는 글자다. */
export interface TextEditing {
  text: TextObject
  isNew: boolean
}

export interface PolygonDraft {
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
  shift: boolean,
  id?: string,
  kind = 0,
): PlanObject | null {
  if (shape === 'rect') return createRect(start, end, id)
  // 글자 상자는 놓을 때 바로 만들지 않고 입력 칸을 연다.
  if (shape === 'textbox') return null
  return createWall(
    start,
    shift ? constrainToAxis(start, end) : end,
    id,
    kind,
  )
}

const snapsOnPlace = (tool: Tool) =>
  tool === 'object' || tool === 'marker' || tool === 'evidence'

/** 화면 좌표를 현재 보기와 스냅 설정에 따른 도면 입력 지점으로 바꾼다. */
function inputPointAt(screen: Point): Point {
  const { view, project, snapMode, libraryItemId, tool } =
    useEditorStore.getState()
  return toInputPoint(
    screenToDrawing(screen, view),
    project.canvas,
    // 라이브러리 물건과 마커는 놓을 때 스냅하므로 지점은 제한만 한다.
    snapsOnPlace(tool) ? null : stepFor(snapMode, project.gridSize, libraryItemId),
  )
}

/** 붙임 스냅의 대상. excluded는 움직이는 객체다. 꺼져 있으면 undefined다. */
function attachFor(excluded: string[]): Attach | undefined {
  const { objects, view, attachSnap } = useEditorStore.getState()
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
  return placeObject(
    placer.create,
    toInputPoint(screenToDrawing(screen, view), project.canvas, null),
    inputPointAt(screen),
    {
      direction: state.placementDirection,
      flipped: state.placementFlipped,
      kind: state.placementKind,
      step: stepFor(snapMode, project.gridSize, libraryItemId),
      canvas: project.canvas,
      number: nextMarkerNumber(
        state.objects,
        state.tool === 'evidence' ? 'evidence' : 'body',
      ),
    },
    attachFor([]),
    id,
  )
}

/** 끄는 객체와 함께 고른 객체들의 이동량 */
function moveAt(id: string, grab: Point, screen: Point): MovePreview | null {
  const { objects, selectedIds, view, project, snapMode } =
    useEditorStore.getState()
  const anchor = objects.find((o) => o.id === id)
  if (!anchor) return null
  const now = screenToDrawing(screen, view)
  const moving = objects.filter((o) => selectedIds.includes(o.id))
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
  const last = state.objects.find((o) => o.id === state.lastPlacedId)
  if (!last) return false
  const placingGround =
    state.tool === 'object' &&
    state.libraryItemId !== null &&
    libraryItem(state.libraryItemId).area
  if (isGround(last) && !placingGround) return false
  const p = screenToDrawing(screen, state.view)
  const box = boundsOf(last)
  return (
    p.x >= box.x &&
    p.x <= box.x + box.width &&
    p.y >= box.y &&
    p.y <= box.y + box.height
  )
}

/** 크기를 바꾸는 중인 물건·글자 상자·마커. 대상이 없으면 null이다. */
function resizedAt(
  gesture: Extract<Gesture, { kind: 'resize' }>,
  screen: Point,
  keepRatio: boolean,
) {
  const { objects, view, project, snapMode } = useEditorStore.getState()
  const object = objects.find((o) => o.id === gesture.id)
  if (!object || !isResizable(object)) return null
  const now = screenToDrawing(screen, view)
  // 마커는 늘 비율을 지키고, 돌아간 몸을 격자에 맞추지 않는다.
  if (object.type === 'marker') {
    return resizeMarker(
      object,
      gesture.handle,
      { x: now.x - gesture.grab.x, y: now.y - gesture.grab.y },
      project.canvas,
    )
  }
  const box = resizeBox(
    object,
    gesture.handle,
    { x: now.x - gesture.grab.x, y: now.y - gesture.grab.y },
    project.canvas,
    stepFor(
      snapMode,
      project.gridSize,
      object.type === 'furniture' ? object.symbol : null,
    ),
    keepRatio,
    attachFor([object.id]),
    object.type === 'text'
      ? turnSize(TEXT_BOX_MIN, object.rotation)
      : undefined,
  )
  return { ...object, ...box }
}

/** 회전 손잡이를 끄는 중인 시신 마커. 대상이 없으면 null이다. */
function rotatedAt(id: string, screen: Point, snap: boolean) {
  const { objects, view, project } = useEditorStore.getState()
  const marker = objects.find((o) => o.id === id)
  if (marker?.type !== 'marker' || marker.kind !== 'body') return null
  const angle = angleAt(marker, screenToDrawing(screen, view), snap)
  return turnMarker(marker, angle, project.canvas)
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
  const object = useEditorStore.getState().objects.find((o) => o.id === id)
  return object?.type === 'marker' ? object.rotation : 0
}

export function useCanvasInteraction(
  containerRef: RefObject<HTMLElement | null>,
) {
  const [gesture, gestureRef, setGesture] = useLiveState<Gesture | null>(null)
  const [polygon, polygonRef, setPolygon] = useLiveState<Point[]>([])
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
  /** 마우스가 올라가 있는 객체. 표시에만 쓴다. */
  const [overObject, setOverObject] = useState<string | null>(null)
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

  const finishPolygon = useCallback(() => {
    const object = createPolygon(polygonRef.current)
    if (!object) return
    // 더하지 못하면 그리던 점을 남겨 둔다.
    if (useEditorStore.getState().addObject(object)) setPolygon([])
  }, [polygonRef, setPolygon])

  /**
   * 글자 입력을 마친다. content가 null이면 취소다. 빈 내용으로는 글자를
   * 만들지 않고, 고치던 글자는 그대로 둔다. 이력은 여기에서 한 건만 생긴다.
   */
  const finishText = useCallback(
    (content: string | null) => {
      const current = editingRef.current
      if (!current) return
      setEditing(null)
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

  const addVertex = (screen: Point) => {
    const points = polygonRef.current
    const point = inputPointAt(screen)
    if (points.length > 0) {
      const first = points[0]
      const { view } = useEditorStore.getState()
      const onFirst =
        samePoint(point, first) ||
        distance(screen, drawingToScreen(first, view)) <= CLOSE_DISTANCE
      if (onFirst && canClosePolygon(points)) {
        finishPolygon()
        return
      }
      if (samePoint(point, first) || samePoint(point, points.at(-1)!)) return
    }
    // 상한에 닿으면 더 찍지 않는다. 첫 점을 누르거나 Enter로 닫을 수 있다.
    if (points.length >= MAX_POLYGON_POINTS) return
    setPolygon([...points, point])
  }

  // 우선순위: 휠 클릭·스페이스 드래그(이동) → 선택 도구 → 그리기 도구
  const handlePointerDown = (e: Konva.KonvaEventObject<PointerEvent>) => {
    if (gestureRef.current) return
    pressRef.current = null
    pressedIdRef.current = null
    const { button, shiftKey } = e.evt
    if (button !== 0 && button !== 1) return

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
      const { selectedIds, toggleSelect } = useEditorStore.getState()
      const additive = shiftKey || e.evt.ctrlKey || e.evt.metaKey
      const handle: ResizeHandle | undefined = e.target.attrs.resizeHandle
      if (e.target.attrs.rotateHandle && selectedIds.length === 1) {
        useEditorStore.getState().setInteracting(true)
        setGesture({
          kind: 'rotate',
          id: selectedIds[0],
          origin: screen,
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
      if (node && additive) {
        toggleSelect(node.id())
      } else if (node) {
        pressedIdRef.current = node.id()
        // 속성 단은 누르고 있는 동안 바뀌지 않으므로 선택보다 먼저 알린다.
        useEditorStore.getState().setInteracting(true)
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
        setEditing({ text: createText(point), isNew: true })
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
    if (tool === 'polygon') addVertex(screen)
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
  }

  const trackTarget = (e: Konva.KonvaEventObject<PointerEvent>) => {
    const handle: ResizeHandle | undefined = e.target.attrs.resizeHandle
    setOverHandle(handle ?? null)
    setOverRotate(Boolean(e.target.attrs.rotateHandle))
    const node = e.target.findAncestor('.plan-object', true)
    setOverObject(node?.id() ?? null)
  }

  const clearHover = () => {
    setOverHandle(null)
    setOverRotate(false)
    setOverObject(null)
    mouseRef.current = null
    setHover(null)
  }

  const handleDoubleClick = () => {
    const state = useEditorStore.getState()
    if (state.tool === 'select') {
      const target = state.objects.find((o) => o.id === pressedIdRef.current)
      pressedIdRef.current = null
      if (target?.type !== 'text') return
      state.select(target.id)
      setEditing({ text: target, isNew: false })
    } else if (tappedRef.current && state.tool === 'polygon') {
      finishPolygon()
    }
  }

  // 캔버스 밖으로 나가도 드래그가 이어지도록 window에서 받는다.
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const current = gestureRef.current
      if (!current && polygonRef.current.length === 0) return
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
      if (!dragged) {
        // 여럿 중 하나를 끌지 않고 눌렀다 떼면 그것만 고른다.
        if (current.kind === 'move') {
          useEditorStore.getState().select(current.id)
        }
        return
      }

      const state = useEditorStore.getState()
      const { objects, addObject, moveObjects } = state
      if (current.kind === 'box') {
        const touched = objectsTouching(
          objects,
          current.start,
          screenToDrawing(screen, state.view),
        )
        const kept = current.additive ? state.selectedIds : []
        state.selectMany([...new Set([...kept, ...touched])])
      } else if (current.kind === 'rotate') {
        const next = rotatedAt(current.id, screen, e.shiftKey)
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
          setEditing({ text: box, isNew: true })
        }
      } else if (current.kind === 'draw') {
        const object = shapeFromDrag(
          current.shape,
          current.start,
          inputPointAt(screen),
          e.shiftKey,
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
  }, [gestureRef, polygonRef, setEditing, setGesture, toLocal])

  /** 그리던 도형이나 드래그 중인 동작을 버린다. */
  const cancelInProgress = useCallback(() => {
    // 버튼을 누른 채였어도 떼는 동작으로 확정되지 않는다.
    setGesture(null)
    setPolygon([])
    pressRef.current = null
  }, [setGesture, setPolygon])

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
        polygonRef.current.length > 0 ||
        current?.kind === 'draw' ||
        current?.kind === 'move' ||
        current?.kind === 'resize' ||
        current?.kind === 'rotate' ||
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
    polygonRef,
    spaceRef,
  ])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShiftDown(true)
      const target = e.target instanceof Element ? e.target : null
      // 입력 칸과 대화 상자 안의 키는 도면 단축키로 쓰지 않는다.
      // 선택 목록에는 복사할 글자가 없어 Ctrl+C·V는 그대로 도면에 쓴다.
      const clip =
        (e.ctrlKey || e.metaKey) && (e.code === 'KeyC' || e.code === 'KeyV')
      const typing = 'input, textarea, [contenteditable], dialog'
      if (target?.closest(clip ? typing : `${typing}, select`)) return
      // 포커스가 있는 버튼에서는 스페이스와 Enter의 기본 동작을 유지한다.
      const onButton = Boolean(target?.closest('button'))

      const drafting = polygonRef.current.length > 0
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
        finishPolygon()
      } else if (e.key === 'Escape' || e.code === 'Escape') {
        // 한 번에 한 단계: 진행 중인 동작 취소 → 선택 해제 → 선택 도구로 복귀
        // 길게 눌러 반복되는 입력은 다음 단계로 넘기지 않는다.
        e.preventDefault()
        if (e.repeat) return
        if (drafting || current) {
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
      } else if (e.key === 'Backspace' && drafting) {
        e.preventDefault()
        setPolygon(polygonRef.current.slice(0, -1))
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
    finishPolygon,
    gestureRef,
    polygonRef,
    spaceRef,
    setGesture,
    setPolygon,
    setSpaceDown,
  ])

  // 상단 막대의 실행 취소 버튼도 진행 중에는 막는다.
  const interacting =
    polygon.length > 0 || (gesture !== null && gesture.kind !== 'pan')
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
  }
  useEffect(() => {
    document.body.style.cursor = dragCursor
    return () => {
      document.body.style.cursor = ''
    }
  }, [dragCursor])

  // 도구를 바꾸면 그리던 것을 버린다.
  useEffect(
    () =>
      useEditorStore.subscribe((state, previous) => {
        if (state.tool === previous.tool) return
        pressRef.current = null
        setGesture(null)
        setPolygon([])
      }),
    [setGesture, setPolygon],
  )

  // 미리보기는 대상 객체와 보기, 배치 값이 바뀔 때마다 다시 계산하므로
  // 스토어 전체를 구독한다.
  const store = useEditorStore()
  const { tool, view, project, snapMode } = store
  const itemId = store.libraryItemId
  const kind = store.placementKind

  // 미리보기는 포인터와 현재 보기에서 매번 계산한다. (확대 중에도 따라온다)
  const step = stepFor(snapMode, project.gridSize, itemId)
  const previewPoint = (screen: Point) =>
    toInputPoint(
      screenToDrawing(screen, view),
      project.canvas,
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
          cursorPoint,
          shiftDown,
          'draft',
          kind,
        )
      : null

  const polygonDraft: PolygonDraft | null =
    polygon.length > 0 ? { points: polygon, cursor: cursorPoint } : null

  // 크기나 각도를 바꾸는 중의 모습
  let resizePreview: PlanObject | null = null
  if (gesture?.kind === 'resize' && gesture.dragged && pointer) {
    resizePreview = resizedAt(gesture, pointer, shiftDown)
  } else if (gesture?.kind === 'rotate' && gesture.dragged && pointer) {
    resizePreview = rotatedAt(gesture.id, pointer, shiftDown)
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
            store.objects
              .filter((o) => !excluded.includes(o.id))
              .map(boundsOf),
          ),
        )
      : null
  let guides: SnapLines | null = null
  if (movePreview && gesture?.kind === 'move') {
    const anchor = store.objects.find((o) => o.id === gesture.id)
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
  } else if (ghost) {
    guides = guidesFor(snapLines([attachBox(ghost)]), [])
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
    polygonDraft,
    ghost,
    movePreview,
    resizePreview,
    selectionBox,
    guides,
    hoveredId,
    editing,
    finishText,
  }
}
