import { create } from 'zustand'
import type { LibraryCategory, LibraryItemId } from './library'
import { kindCount, translateObject } from './objects'
import type {
  DocumentSnapshot,
  PlacementDirection,
  PlanObject,
  Point,
  Size,
  SnapMode,
  Tool,
  View,
} from './types'
import { fitView, zoomAt } from './view'

const HISTORY_LIMIT = 100

const NEXT_SNAP: Record<SnapMode, SnapMode> = {
  full: 'half',
  half: 'quarter',
  quarter: 'off',
  off: 'full',
}

/** 도구나 놓을 물건을 바꿨을 때의 배치 값 */
const NEW_PLACEMENT = {
  placementDirection: 0,
  placementFlipped: false,
  placementKind: 0,
} as const

interface EditorState extends DocumentSnapshot {
  tool: Tool
  /** object 도구로 놓을 라이브러리 물건. 다른 도구에서는 null이다. */
  libraryItemId: LibraryItemId | null
  /** 라이브러리에서 접어 둔 분류. 저장하지 않는다. */
  collapsedCategories: LibraryCategory[]
  gridVisible: boolean
  snapMode: SnapMode
  placementDirection: PlacementDirection
  placementFlipped: boolean
  /** 문·창문 종류 번호 */
  placementKind: number
  selectedId: string | null
  history: { past: DocumentSnapshot[]; future: DocumentSnapshot[] }
  view: View
  /** 그리기나 이동이 진행 중인지. 그동안에는 실행 취소를 하지 않는다. */
  interacting: boolean
  /** 캔버스 영역의 화면 크기 */
  viewport: Size
  /** 캔버스와 속성 단을 합친 영역의 크기. 속성 단을 접고 펴도 그대로다. */
  workspace: Size
  /** 배치 도구로 방금 놓은 객체. 그 객체를 누르면 배치가 아니라 선택이 된다. */
  lastPlacedId: string | null
  /** 속성 단을 펼칠 때 물건이 가려져 도면을 왼쪽으로 민 만큼 */
  panelShift: number

  /**
   * 문서(project, objects)를 바꾸는 유일한 통로.
   * 변경 직전 상태를 past에 쌓고 future를 비운다.
   * recipe는 기존 값을 직접 수정하지 않고 새 값을 돌려줘야 한다.
   */
  commit: (recipe: (doc: DocumentSnapshot) => Partial<DocumentSnapshot>) => void
  addObject: (object: PlanObject) => void
  moveObject: (id: string, delta: Point) => void
  removeObject: (id: string) => void
  /** 문서를 직전 상태로 되돌린다. 히스토리에 새로 쌓지 않는다. */
  undo: () => void
  setInteracting: (interacting: boolean) => void
  setTool: (tool: Exclude<Tool, 'object'>) => void
  /** 물건을 고르고 object 도구로 바꾼다. */
  selectLibraryItem: (id: LibraryItemId) => void
  toggleCategory: (category: LibraryCategory) => void
  toggleGrid: () => void
  cycleSnap: () => void
  rotatePlacement: () => void
  togglePlacementFlip: () => void
  cyclePlacementKind: () => void
  select: (id: string | null) => void
  zoom: (anchor: Point, factor: number) => void
  pan: (dx: number, dy: number) => void
  resizeViewport: (size: Size, workspace: Size) => void
  fitToView: () => void
}

export const useEditorStore = create<EditorState>()((set, get) => ({
  project: {
    name: '새 프로젝트',
    canvas: { width: 1200, height: 900 },
    gridSize: 40,
  },
  objects: [],
  tool: 'select',
  libraryItemId: null,
  collapsedCategories: [],
  gridVisible: true,
  snapMode: 'full',
  placementDirection: 0,
  placementFlipped: false,
  placementKind: 0,
  selectedId: null,
  history: { past: [], future: [] },
  view: { scale: 1, x: 0, y: 0 },
  interacting: false,
  viewport: { width: 0, height: 0 },
  workspace: { width: 0, height: 0 },
  panelShift: 0,
  lastPlacedId: null,

  commit: (recipe) =>
    set((state) => {
      const current = { project: state.project, objects: state.objects }
      return {
        ...recipe(current),
        history: {
          past: [...state.history.past, current].slice(-HISTORY_LIMIT),
          future: [],
        },
      }
    }),

  addObject: (object) =>
    get().commit(({ objects }) => ({ objects: [...objects, object] })),

  // 바뀌는 것이 없으면 히스토리에 쌓지 않는다.
  moveObject: (id, delta) => {
    if (delta.x === 0 && delta.y === 0) return
    if (!get().objects.some((object) => object.id === id)) return
    get().commit(({ objects }) => ({
      objects: objects.map((object) =>
        object.id === id ? translateObject(object, delta) : object,
      ),
    }))
  },

  removeObject: (id) => {
    if (!get().objects.some((object) => object.id === id)) return
    get().commit(({ objects }) => ({
      objects: objects.filter((object) => object.id !== id),
    }))
    if (get().selectedId === id) set({ selectedId: null })
  },

  undo: () =>
    set((state) => {
      const previous = state.history.past.at(-1)
      if (!previous || state.interacting) return {}
      const current = { project: state.project, objects: state.objects }
      // 되돌린 상태에 없는 객체는 선택을 푼다.
      const kept = previous.objects.some((o) => o.id === state.selectedId)
      return {
        ...previous,
        selectedId: kept ? state.selectedId : null,
        history: {
          past: state.history.past.slice(0, -1),
          future: [current, ...state.history.future],
        },
      }
    }),

  setInteracting: (interacting) => set({ interacting }),

  // 다른 도구나 물건으로 바꾸면 배치 방향과 반전은 처음 값으로 돌아간다.
  setTool: (tool) =>
    set((state) =>
      tool === state.tool
        ? {}
        : { tool, libraryItemId: null, lastPlacedId: null, ...NEW_PLACEMENT },
    ),

  selectLibraryItem: (id) =>
    set((state) =>
      id === state.libraryItemId
        ? {}
        : {
            tool: 'object',
            libraryItemId: id,
            lastPlacedId: null,
            ...NEW_PLACEMENT,
          },
    ),

  toggleCategory: (category) =>
    set(({ collapsedCategories }) => ({
      collapsedCategories: collapsedCategories.includes(category)
        ? collapsedCategories.filter((c) => c !== category)
        : [...collapsedCategories, category],
    })),

  toggleGrid: () => set((state) => ({ gridVisible: !state.gridVisible })),

  cycleSnap: () => set((state) => ({ snapMode: NEXT_SNAP[state.snapMode] })),

  rotatePlacement: () =>
    set((state) => ({
      placementDirection: ((state.placementDirection + 90) %
        360) as PlacementDirection,
    })),

  togglePlacementFlip: () =>
    set((state) => ({ placementFlipped: !state.placementFlipped })),

  cyclePlacementKind: () =>
    set((state) => ({
      placementKind: (state.placementKind + 1) % kindCount(state.tool),
    })),

  select: (id) => set({ selectedId: id }),

  zoom: (anchor, factor) =>
    set((state) => ({ view: zoomAt(state.view, anchor, factor) })),

  pan: (dx, dy) =>
    set(({ view }) => ({
      view: { ...view, x: view.x + dx, y: view.y + dy },
    })),

  // 처음 크기가 정해질 때는 도면을 맞추고, 창 크기가 바뀌면 화면 중심을
  // 유지한다. 속성 단을 펼칠 때 고른 물건이 가려지면 그만큼만 도면을 왼쪽으로
  // 밀고, 접으면 밀었던 만큼만 되돌린다. 배율은 그대로다.
  resizeViewport: (size, workspace) =>
    set((state) => {
      if (size.width === 0 || size.height === 0) return {}
      const prev = state.workspace
      // 전체 영역의 변화 없이 캔버스 폭만 달라진 만큼이 속성 단의 폭이다.
      const resized = workspace.width - prev.width
      const panel = size.width - state.viewport.width - resized
      if (state.viewport.width === 0) {
        return {
          viewport: size,
          workspace,
          view: fitView(state.project.canvas, size),
          panelShift: 0,
        }
      }
      let x = state.view.x + resized / 2
      let panelShift = state.panelShift
      if (panel < 0) {
        // 펼칠 때: 고른 물건이 가려질 때만, 보이게 할 만큼만 민다.
        const selected = state.objects.find((o) => o.id === state.selectedId)
        if (selected) {
          const right = (selected.x + selected.width) * state.view.scale + x
          const push = Math.min(Math.max(right - size.width, 0), -panel)
          x -= push
          panelShift += push
        }
      } else if (panel > 0) {
        // 접을 때: 밀었던 만큼만 되돌린다.
        x += panelShift
        panelShift = 0
      }
      const view = {
        ...state.view,
        x,
        y: state.view.y + (workspace.height - prev.height) / 2,
      }
      return { viewport: size, workspace, view, panelShift }
    }),

  fitToView: () =>
    set((state) => ({
      view: fitView(state.project.canvas, state.viewport),
    })),
}))
