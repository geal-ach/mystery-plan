import { create } from 'zustand'
import type { LibraryItemId } from './library'
import { translateObject } from './objects'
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
} as const

interface EditorState extends DocumentSnapshot {
  tool: Tool
  /** object 도구로 놓을 라이브러리 물건. 다른 도구에서는 null이다. */
  libraryItemId: LibraryItemId | null
  gridVisible: boolean
  snapMode: SnapMode
  placementDirection: PlacementDirection
  placementFlipped: boolean
  selectedId: string | null
  history: { past: DocumentSnapshot[]; future: DocumentSnapshot[] }
  view: View
  /** 캔버스 영역의 화면 크기 */
  viewport: Size

  /**
   * 문서(project, objects)를 바꾸는 유일한 통로.
   * 변경 직전 상태를 past에 쌓고 future를 비운다.
   * recipe는 기존 값을 직접 수정하지 않고 새 값을 돌려줘야 한다.
   */
  commit: (recipe: (doc: DocumentSnapshot) => Partial<DocumentSnapshot>) => void
  addObject: (object: PlanObject) => void
  moveObject: (id: string, delta: Point) => void
  removeObject: (id: string) => void
  setTool: (tool: Exclude<Tool, 'object'>) => void
  /** 물건을 고르고 object 도구로 바꾼다. */
  selectLibraryItem: (id: LibraryItemId) => void
  toggleGrid: () => void
  cycleSnap: () => void
  rotatePlacement: () => void
  togglePlacementFlip: () => void
  select: (id: string | null) => void
  zoom: (anchor: Point, factor: number) => void
  pan: (dx: number, dy: number) => void
  resizeViewport: (size: Size) => void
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
  gridVisible: true,
  snapMode: 'full',
  placementDirection: 0,
  placementFlipped: false,
  selectedId: null,
  history: { past: [], future: [] },
  view: { scale: 1, x: 0, y: 0 },
  viewport: { width: 0, height: 0 },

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

  // 다른 도구나 물건으로 바꾸면 배치 방향과 반전은 처음 값으로 돌아간다.
  setTool: (tool) =>
    set((state) =>
      tool === state.tool
        ? {}
        : { tool, libraryItemId: null, ...NEW_PLACEMENT },
    ),

  selectLibraryItem: (id) =>
    set((state) =>
      id === state.libraryItemId
        ? {}
        : { tool: 'object', libraryItemId: id, ...NEW_PLACEMENT },
    ),

  toggleGrid: () => set((state) => ({ gridVisible: !state.gridVisible })),

  cycleSnap: () => set((state) => ({ snapMode: NEXT_SNAP[state.snapMode] })),

  rotatePlacement: () =>
    set((state) => ({
      placementDirection: ((state.placementDirection + 90) %
        360) as PlacementDirection,
    })),

  togglePlacementFlip: () =>
    set((state) => ({ placementFlipped: !state.placementFlipped })),

  select: (id) => set({ selectedId: id }),

  zoom: (anchor, factor) =>
    set((state) => ({ view: zoomAt(state.view, anchor, factor) })),

  pan: (dx, dy) =>
    set(({ view }) => ({
      view: { ...view, x: view.x + dx, y: view.y + dy },
    })),

  // 처음 크기가 정해질 때는 도면을 맞추고, 이후에는 화면 중심을 유지한다.
  resizeViewport: (size) =>
    set((state) => {
      if (size.width === 0 || size.height === 0) return {}
      const prev = state.viewport
      const view =
        prev.width === 0
          ? fitView(state.project.canvas, size)
          : {
              ...state.view,
              x: state.view.x + (size.width - prev.width) / 2,
              y: state.view.y + (size.height - prev.height) / 2,
            }
      return { viewport: size, view }
    }),

  fitToView: () =>
    set((state) => ({
      view: fitView(state.project.canvas, state.viewport),
    })),
}))
