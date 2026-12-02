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
  canClosePolygon,
  constrainToAxis,
  distance,
  drawingToScreen,
  samePoint,
  screenToDrawing,
  toInputPoint,
  toMoveDelta,
} from '../geometry'
import {
  createPolygon,
  createRect,
  createWall,
  moveBounds,
  placerFor,
  toolKinds,
  isGround,
  stepFor,
} from '../objects'
import { libraryItem } from '../library'
import { useEditorStore } from '../store'
import type { PlanObject, Point } from '../types'

/** 이 화면 거리(px) 안에서 누르고 떼면 드래그가 아니라 클릭이다. */
const CLICK_SLOP = 4
/** 다각형의 첫 점을 다시 클릭한 것으로 보는 화면 거리(px) */
const CLOSE_DISTANCE = 10

type DragShape = 'rect' | 'wall'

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
      kind: 'move'
      id: string
      origin: Point
      /** 누른 지점의 도면 좌표 */
      grab: Point
      dragged: boolean
    }

export interface PolygonDraft {
  points: Point[]
  cursor: Point | null
}

export interface MovePreview {
  id: string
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
  return createWall(
    start,
    shift ? constrainToAxis(start, end) : end,
    id,
    kind,
  )
}

/** 화면 좌표를 현재 보기와 스냅 설정에 따른 도면 입력 지점으로 바꾼다. */
function inputPointAt(screen: Point): Point {
  const { view, project, snapMode, libraryItemId, tool } =
    useEditorStore.getState()
  return toInputPoint(
    screenToDrawing(screen, view),
    project.canvas,
    // 라이브러리 물건은 놓을 때 스냅하므로 지점은 제한만 한다.
    tool === 'object' ? null : stepFor(snapMode, project.gridSize, libraryItemId),
  )
}

function moveDeltaAt(object: PlanObject, grab: Point, screen: Point): Point {
  const { view, project, snapMode } = useEditorStore.getState()
  const now = screenToDrawing(screen, view)
  return toMoveDelta(
    moveBounds(object),
    { x: now.x - grab.x, y: now.y - grab.y },
    project.canvas,
    stepFor(
      snapMode,
      project.gridSize,
      object.type === 'furniture' ? object.symbol : null,
    ),
  )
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
  return (
    p.x >= last.x &&
    p.x <= last.x + last.width &&
    p.y >= last.y &&
    p.y <= last.y + last.height
  )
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
  /** 클릭이 될 수 있는 누름의 시작 위치 */
  const pressRef = useRef<Point | null>(null)
  /** 직전 클릭이 그리기·선택 입력이었는지. 더블클릭 판정에 쓴다. */
  const tappedRef = useRef(false)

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
    setPolygon([])
    useEditorStore.getState().addObject(object)
  }, [polygonRef, setPolygon])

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
    setPolygon([...points, point])
  }

  // 우선순위: 휠 클릭·스페이스 드래그(이동) → 선택 도구 → 그리기 도구
  const handlePointerDown = (e: Konva.KonvaEventObject<PointerEvent>) => {
    if (gestureRef.current) return
    pressRef.current = null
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
      const node = e.target.findAncestor('.plan-object', true)
      if (node) {
        // 속성 단은 누르고 있는 동안 바뀌지 않으므로 선택보다 먼저 알린다.
        useEditorStore.getState().setInteracting(true)
        select(node.id())
        setGesture({
          kind: 'move',
          id: node.id(),
          origin: screen,
          grab: screenToDrawing(screen, view),
          dragged: false,
        })
      } else {
        pressRef.current = screen
        setGesture({ kind: 'pan', last: screen })
      }
      return
    }

    pressRef.current = screen
    if (tool === 'rect' || tool === 'wall') {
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
    const {
      tool,
      select,
      addObject,
      placementDirection,
      placementFlipped,
      placementKind,
    } = state
    if (tool === 'select') {
      select(null)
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
    if (placer) {
      // click 이벤트의 좌표는 정수로 반올림될 수 있어,
      // 미리보기와 같은 포인터 좌표를 쓴다.
      const at = inputPointAt(hoverRef.current ?? screen)
      const placed = placer.create(at, {
          direction: placementDirection,
          flipped: placementFlipped,
          kind: placementKind,
          step: stepFor(
            state.snapMode,
            state.project.gridSize,
            state.libraryItemId,
          ),
          canvas: state.project.canvas,
        })
      addObject(placed)
      useEditorStore.setState({ lastPlacedId: placed.id })
    }
  }

  const trackHover = (e: ReactPointerEvent) => {
    const placing = placerFor(useEditorStore.getState())
    setHover(placing ? toLocal(e) : null)
  }

  const clearHover = () => setHover(null)

  const handleDoubleClick = () => {
    if (tappedRef.current && useEditorStore.getState().tool === 'polygon') {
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
      if (!dragged) return

      const { objects, addObject, moveObject } = useEditorStore.getState()
      if (current.kind === 'draw') {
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
        const object = objects.find((o) => o.id === current.id)
        if (object) {
          moveObject(object.id, moveDeltaAt(object, current.grab, screen))
        }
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
  }, [gestureRef, polygonRef, setGesture, toLocal])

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
      containerRef.current?.contains(e.target as Node) ?? false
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
      if (!containerRef.current?.contains(e.target as Node)) return
      const current = gestureRef.current
      const state = useEditorStore.getState()
      if (
        polygonRef.current.length > 0 ||
        current?.kind === 'draw' ||
        current?.kind === 'move'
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
      if (target?.closest('input, textarea, select, [contenteditable]')) return
      // 포커스가 있는 버튼에서는 스페이스와 Enter의 기본 동작을 유지한다.
      const onButton = Boolean(target?.closest('button'))

      const drafting = polygonRef.current.length > 0
      const current = gestureRef.current
      const state = useEditorStore.getState()
      const {
        tool,
        selectedId,
        select,
        removeObject,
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
        } else if (selectedId) {
          select(null)
        } else if (tool !== 'select') {
          setTool('select')
        }
      } else if (
        e.code === 'KeyZ' &&
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        !e.altKey
      ) {
        e.preventDefault()
        // 누르고 있어도 한 번에 한 건이다. 그리기·이동 중에는 하지 않고,
        // 진행 중인 동작의 취소는 Esc가 맡는다. 놓기 전의 미리보기는
        // 진행 중이 아니다.
        const busy = drafting || (current !== null && current.kind !== 'pan')
        if (!e.repeat && !busy) state.undo()
      } else if (e.key === 'Backspace' && drafting) {
        e.preventDefault()
        setPolygon(polygonRef.current.slice(0, -1))
      } else if (e.key === 'Delete' && !drafting && selectedId) {
        e.preventDefault()
        if (current?.kind === 'move') setGesture(null)
        removeObject(selectedId)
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

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', release)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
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

  const tool = useEditorStore((s) => s.tool)
  const view = useEditorStore((s) => s.view)
  const project = useEditorStore((s) => s.project)
  const snapMode = useEditorStore((s) => s.snapMode)
  const itemId = useEditorStore((s) => s.libraryItemId)
  const direction = useEditorStore((s) => s.placementDirection)
  const flipped = useEditorStore((s) => s.placementFlipped)
  const kind = useEditorStore((s) => s.placementKind)
  const objects = useEditorStore((s) => s.objects)

  // 미리보기는 포인터와 현재 보기에서 매번 계산한다. (확대 중에도 따라온다)
  const step = stepFor(snapMode, project.gridSize, itemId)
  const previewPoint = (screen: Point) =>
    toInputPoint(
      screenToDrawing(screen, view),
      project.canvas,
      tool === 'object' ? null : step,
    )
  const cursorPoint = pointer && previewPoint(pointer)

  // 화면을 옮기는 중에는 놓일 객체를 보여 주지 않는다.
  const panning = spaceDown || gesture?.kind === 'pan'
  const placer = useEditorStore(placerFor)
  const ghost =
    placer && hover && !panning
      ? placer.create(
          previewPoint(hover),
          {
            direction,
            flipped,
            kind,
            step,
            canvas: project.canvas,
          },
          'ghost',
        )
      : null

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

  let movePreview: MovePreview | null = null
  if (gesture?.kind === 'move' && gesture.dragged && pointer) {
    const object = objects.find((o) => o.id === gesture.id)
    if (object) {
      movePreview = {
        id: object.id,
        delta: moveDeltaAt(object, gesture.grab, pointer),
      }
    }
  }

  let cursor = tool === 'select' ? '' : 'cursor-crosshair'
  if (spaceDown) cursor = 'cursor-grab'
  if (gesture?.kind === 'pan') cursor = 'cursor-grabbing'
  if (movePreview) cursor = 'cursor-move'

  return {
    handlePointerDown,
    handleClick,
    handleDoubleClick,
    trackHover,
    clearHover,
    cursor,
    draft,
    polygonDraft,
    ghost,
    movePreview,
  }
}
