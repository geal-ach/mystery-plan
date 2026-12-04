import { create } from 'zustand'
import type { Box } from './geometry'
import type { LibraryCategory, LibraryItemId } from './library'
import {
  type AlignKind,
  alignObjects,
  boundsOf,
  cloneObjects,
  distributeObjects,
  isResizable,
  flipObject,
  kindCount,
  pasteObjects,
  reorderObjects,
  type OrderMove,
  rotateObject,
  translateObject,
} from './objects'
import {
  pickPreset,
  PRESET_ID,
  presetDraft,
  presetKey,
  type Presets,
} from './preset'
import { resizeWalkway } from './walkway'
import { numberCopies } from './markers'
import { SIGHT_TURN } from './sight'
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
import type { ColorSlot, Paint } from './colors'
import { DEFAULT_PROJECT_NAME, MAX_OBJECTS } from './files'
import { fitView, zoomAt } from './view'

export interface ColorPreview {
  id: string
  slot: ColorSlot
  paint: Paint
}

const HISTORY_LIMIT = 100

const NEXT_SNAP: Record<SnapMode, SnapMode> = {
  full: 'half',
  half: 'quarter',
  quarter: 'off',
  off: 'full',
}

/** 도구나 놓을 물건을 바꿨을 때의 배치 값 */
const NEW_PLACEMENT = {
  sightDirection: 0,
  placementDirection: 0,
  placementFlipped: false,
  placementKind: 0,
} as const

interface EditorState extends DocumentSnapshot {
  tool: Tool
  /** object 도구로 놓을 라이브러리 물건. 다른 도구에서는 null이다. */
  libraryItemId: LibraryItemId | null
  /** 라이브러리에서 골라 보는 분류. null이면 전체다. 저장하지 않는다. */
  libraryCategory: LibraryCategory | null
  gridVisible: boolean
  snapMode: SnapMode
  /** 다른 객체의 변·중앙선에 달라붙는 스냅 */
  attachSnap: boolean
  placementDirection: PlacementDirection
  /** 시야 범위를 놓을 방향. R키로 15도씩 돈다. */
  sightDirection: number
  placementFlipped: boolean
  /** 문·창문 종류 번호 */
  placementKind: number
  /** 고른 객체들. 하나만 골랐을 때만 속성과 손잡이가 보인다. */
  selectedIds: string[]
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
  /** 앱 안 복사판. 문서가 아니라서 실행 취소 대상이 아니다. */
  clipboard: PlanObject[]
  /** 속성 단을 펼칠 때 물건이 가려져 도면을 왼쪽으로 민 만큼 */
  panelShift: number

  /**
   * 문서(project, objects)를 바꾸는 유일한 통로.
   * 변경 직전 상태를 past에 쌓고 future를 비운다.
   * recipe는 기존 값을 직접 수정하지 않고 새 값을 돌려줘야 한다.
   */
  commit: (recipe: (doc: DocumentSnapshot) => Partial<DocumentSnapshot>) => void
  /** 상한에 닿아 더하지 못하면 false다. */
  addObject: (object: PlanObject) => boolean
  moveObjects: (ids: string[], delta: Point) => void
  removeObjects: (ids: string[]) => void
  resizeObject: (id: string, box: Box) => void
  /** 색을 고르는 동안 도면에만 보이는 값. 저장도 이력도 남기지 않는다. */
  colorPreview: ColorPreview | null
  setColorPreview: (preview: ColorPreview | null) => void
  /** 슬라이더를 끄는 동안 도면에만 보이는 객체. 저장도 이력도 남기지 않는다. */
  objectPreview: PlanObject | null
  setObjectPreview: (preview: PlanObject | null) => void
  /** 놓기 전에 도구·물건별로 정한 속성 */
  presets: Presets
  /** 속성 단의 편집. edit이 null이거나 같은 값을 주면 아무것도 하지 않는다. */
  editObject: (
    id: string,
    edit: (object: PlanObject, canvas: Size) => PlanObject | null,
  ) => void
  rotateSelected: () => void
  /** 고른 객체를 한 번에 바꾼다. null을 준 객체는 그대로다. */
  changeSelected: (change: (object: PlanObject) => PlanObject | null) => void
  /** 고른 객체를 격자 한 칸 대각선 자리에 복제하고 복제본을 고른다. */
  duplicateSelected: () => void
  copySelected: () => void
  /** 하나만 골랐을 때 같은 층 안에서 순서를 바꾼다. */
  reorderSelected: (move: OrderMove) => void
  /** 고른 객체를 맞춘다. 한 번이 이력 한 건이다. */
  alignSelected: (kind: AlignKind) => void
  /** 고른 객체의 사이 간격을 axis 방향으로 같게 한다. */
  distributeSelected: (axis: 'x' | 'y') => void
  /** 복사한 객체를 도면 좌표 at에 붙인다. null이면 도면 가운데다. */
  paste: (at: Point | null) => void
  flipSelected: () => void
  /** 문서를 직전 상태로 되돌린다. 히스토리에 새로 쌓지 않는다. */
  undo: () => void
  /** 실행 취소한 것을 하나 되돌린다. 새 동작을 하면 되돌릴 것이 없어진다. */
  redo: () => void
  setInteracting: (interacting: boolean) => void
  setTool: (tool: Exclude<Tool, 'object'>) => void
  /** 물건을 고르고 object 도구로 바꾼다. */
  selectLibraryItem: (id: LibraryItemId) => void
  showCategory: (category: LibraryCategory | null) => void
  toggleGrid: () => void
  cycleSnap: () => void
  toggleAttachSnap: () => void
  rotatePlacement: () => void
  togglePlacementFlip: () => void
  cyclePlacementKind: () => void
  /** 하나만 고른다. null이면 모두 푼다. */
  select: (id: string | null) => void
  selectMany: (ids: string[]) => void
  /** 고른 것에 더하거나, 이미 고른 것이면 뺀다. */
  toggleSelect: (id: string) => void
  zoom: (anchor: Point, factor: number) => void
  pan: (dx: number, dy: number) => void
  resizeViewport: (size: Size, workspace: Size) => void
  fitToView: () => void
  /** 도면 이름을 바꾼다. 비우면 기본 이름이다. 실행 취소할 수 있다. */
  renameProject: (name: string) => void
  /** 파일에서 읽은 도면으로 바꾼다. 실행 취소하면 이전 도면으로 돌아간다. */
  openDocument: (doc: DocumentSnapshot) => void
  /** 빈 도면으로 시작한다. 이름과 이력도 처음 상태가 된다. */
  newDocument: () => void
}

const newProject = () => ({
  name: DEFAULT_PROJECT_NAME,
  canvas: { width: 1200, height: 900 },
  gridSize: 40,
})

/** 도면을 통째로 바꿀 때 함께 버리는 편집 상태 */
const CLEARED = {
  tool: 'select',
  libraryItemId: null,
  selectedIds: [] as string[],
  lastPlacedId: null,
  panelShift: 0,
} as const

/** 객체를 count개 더할 수 있는지. 상한을 넘으면 알리고 false다. */
const hasRoom = (objects: PlanObject[], count: number) => {
  if (objects.length + count <= MAX_OBJECTS) return true
  window.alert(`물건은 ${MAX_OBJECTS}개까지 놓을 수 있습니다.`)
  return false
}

export const useEditorStore = create<EditorState>()((set, get) => ({
  project: newProject(),
  objects: [],
  tool: 'select',
  libraryItemId: null,
  libraryCategory: null,
  gridVisible: true,
  snapMode: 'full',
  attachSnap: true,
  presets: {},
  sightDirection: 0,
  placementDirection: 0,
  placementFlipped: false,
  placementKind: 0,
  selectedIds: [],
  history: { past: [], future: [] },
  view: { scale: 1, x: 0, y: 0 },
  interacting: false,
  viewport: { width: 0, height: 0 },
  workspace: { width: 0, height: 0 },
  panelShift: 0,
  lastPlacedId: null,
  clipboard: [],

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

  addObject: (object) => {
    if (!hasRoom(get().objects, 1)) return false
    get().commit(({ objects }) => ({ objects: [...objects, object] }))
    return true
  },

  // 바뀌는 것이 없으면 히스토리에 쌓지 않는다. 함께 한 동작은 한 건이다.
  moveObjects: (ids, delta) => {
    if (delta.x === 0 && delta.y === 0) return
    if (!get().objects.some((object) => ids.includes(object.id))) return
    get().commit(({ objects }) => ({
      objects: objects.map((object) =>
        ids.includes(object.id) ? translateObject(object, delta) : object,
      ),
    }))
  },

  removeObjects: (ids) => {
    if (!get().objects.some((object) => ids.includes(object.id))) return
    get().commit(({ objects }) => ({
      objects: objects.filter((object) => !ids.includes(object.id)),
    }))
    set(({ selectedIds }) => ({
      selectedIds: selectedIds.filter((id) => !ids.includes(id)),
    }))
  },

  colorPreview: null,
  setColorPreview: (colorPreview) => set({ colorPreview }),
  objectPreview: null,
  setObjectPreview: (objectPreview) => set({ objectPreview }),

  // 크기가 그대로면 히스토리에 쌓지 않는다.
  resizeObject: (id, box) => {
    const target = get().objects.find((object) => object.id === id)
    if (!target || !isResizable(target)) return
    const same =
      target.x === box.x &&
      target.y === box.y &&
      target.width === box.width &&
      target.height === box.height
    if (same) return
    get().commit(({ objects }) => ({
      objects: objects.map((object) =>
        object !== target
          ? object
          : target.type === 'walkway'
            ? resizeWalkway(target, box)
            : { ...target, ...box },
      ),
    }))
  },

  // 값이 그대로면 히스토리에 쌓지 않는다.
  editObject: (id, edit) => {
    const { objects, project, commit } = get()
    // 견본 객체의 편집은 이력에 남기지 않고 미리 정한 값만 바꾼다.
    if (id === PRESET_ID) {
      const state = get()
      const key = presetKey(state)
      const draft = presetDraft(state, project.canvas)
      const next = draft && edit(draft, project.canvas)
      if (key && next) {
        set({ presets: { ...state.presets, [key]: pickPreset(next) } })
      }
      return
    }
    const target = objects.find((object) => object.id === id)
    const next = target && edit(target, project.canvas)
    if (!next || JSON.stringify(next) === JSON.stringify(target)) return
    commit(() => ({
      objects: objects.map((object) => (object === target ? next : object)),
    }))
  },

  duplicateSelected: () => {
    const { objects, selectedIds, project, commit, setTool } = get()
    const targets = objects.filter((object) => selectedIds.includes(object.id))
    if (!targets.length || !hasRoom(objects, targets.length)) return
    const offset = { x: project.gridSize, y: project.gridSize }
    const copies = numberCopies(
      cloneObjects(targets, offset, project.canvas),
      objects,
    )
    commit(() => ({ objects: [...objects, ...copies] }))
    setTool('select')
    set({ selectedIds: copies.map((copy) => copy.id) })
  },

  copySelected: () => {
    const { objects, selectedIds } = get()
    const targets = objects.filter((object) => selectedIds.includes(object.id))
    if (targets.length) set({ clipboard: targets })
  },

  paste: (at) => {
    const { clipboard, objects, project, snapMode, commit, setTool } = get()
    if (!clipboard.length || !hasRoom(objects, clipboard.length)) return
    const { canvas, gridSize } = project
    const copies = numberCopies(
      pasteObjects(
        clipboard,
        at ?? { x: canvas.width / 2, y: canvas.height / 2 },
        canvas,
        snapMode,
        gridSize,
        objects,
      ),
      objects,
    )
    commit(() => ({ objects: [...objects, ...copies] }))
    setTool('select')
    set({ selectedIds: copies.map((copy) => copy.id) })
  },

  reorderSelected: (move) => {
    const { objects, selectedIds, commit } = get()
    if (selectedIds.length !== 1) return
    const next = reorderObjects(objects, selectedIds[0], move)
    if (next) commit(() => ({ objects: next }))
  },

  alignSelected: (kind) => {
    const { project, objects, selectedIds, commit } = get()
    const next = alignObjects(objects, selectedIds, kind, project.canvas)
    if (next) commit(() => ({ objects: next }))
  },

  distributeSelected: (axis) => {
    const { project, objects, selectedIds, commit } = get()
    const next = distributeObjects(objects, selectedIds, axis, project.canvas)
    if (next) commit(() => ({ objects: next }))
  },

  // 돌리거나 뒤집을 수 없는 객체는 히스토리에 쌓지 않는다.
  // 각 객체가 자기 중심으로 돈다.
  rotateSelected: () => {
    const { project } = get()
    get().changeSelected((object) => rotateObject(object, project.canvas))
  },

  flipSelected: () => get().changeSelected(flipObject),

  changeSelected: (change) => {
    const { objects, selectedIds, commit } = get()
    let changed = false
    const next = objects.map((object) => {
      const result = selectedIds.includes(object.id) && change(object)
      if (!result) return object
      changed = true
      return result
    })
    if (changed) commit(() => ({ objects: next }))
  },

  undo: () =>
    set((state) => {
      const previous = state.history.past.at(-1)
      if (!previous || state.interacting) return {}
      const current = { project: state.project, objects: state.objects }
      // 되돌린 상태에 없는 객체는 선택을 푼다.
      const kept = state.selectedIds.filter((id) =>
        previous.objects.some((o) => o.id === id),
      )
      return {
        ...previous,
        selectedIds: kept,
        history: {
          past: state.history.past.slice(0, -1),
          future: [current, ...state.history.future],
        },
      }
    }),

  redo: () =>
    set((state) => {
      const [next, ...rest] = state.history.future
      if (!next || state.interacting) return {}
      const current = { project: state.project, objects: state.objects }
      return {
        ...next,
        selectedIds: state.selectedIds.filter((id) =>
          next.objects.some((o) => o.id === id),
        ),
        history: {
          past: [...state.history.past, current],
          future: rest,
        },
      }
    }),

  setInteracting: (interacting) => set({ interacting }),

  // 다른 도구나 물건으로 바꾸면 배치 방향과 반전은 처음 값으로 돌아간다.
  setTool: (tool) =>
    set((state) =>
      tool === state.tool
        ? {}
        : {
            tool,
            libraryItemId: null,
            lastPlacedId: null,
            // 도구를 들면 선택을 풀어 속성 단에 그 도구의 값이 보이게 한다.
            ...(tool !== 'select' && { selectedIds: [] }),
            ...NEW_PLACEMENT,
          },
    ),

  selectLibraryItem: (id) =>
    set((state) =>
      id === state.libraryItemId
        ? {}
        : {
            tool: 'object',
            libraryItemId: id,
            lastPlacedId: null,
            selectedIds: [],
            ...NEW_PLACEMENT,
          },
    ),

  showCategory: (libraryCategory) => set({ libraryCategory }),

  toggleGrid: () => set((state) => ({ gridVisible: !state.gridVisible })),

  cycleSnap: () => set((state) => ({ snapMode: NEXT_SNAP[state.snapMode] })),

  toggleAttachSnap: () =>
    set((state) => ({ attachSnap: !state.attachSnap })),

  rotatePlacement: () =>
    set((state) =>
      state.tool === 'sight'
        ? { sightDirection: (state.sightDirection + SIGHT_TURN) % 360 }
        : {
            placementDirection: ((state.placementDirection + 90) %
              360) as PlacementDirection,
          },
    ),

  togglePlacementFlip: () =>
    set((state) => ({ placementFlipped: !state.placementFlipped })),

  cyclePlacementKind: () =>
    set((state) => ({
      placementKind: (state.placementKind + 1) % kindCount(state.tool),
    })),

  select: (id) => set({ selectedIds: id === null ? [] : [id] }),
  selectMany: (ids) => set({ selectedIds: ids }),
  toggleSelect: (id) =>
    set(({ selectedIds }) => ({
      selectedIds: selectedIds.includes(id)
        ? selectedIds.filter((other) => other !== id)
        : [...selectedIds, id],
    })),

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
        const selected = state.objects.filter((o) =>
          state.selectedIds.includes(o.id),
        )
        if (selected.length) {
          const edge = Math.max(
            ...selected.map(boundsOf).map((box) => box.x + box.width),
          )
          const right = edge * state.view.scale + x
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

  renameProject: (name) => {
    const next = name.trim() || DEFAULT_PROJECT_NAME
    if (next === get().project.name) return
    get().commit(({ project }) => ({ project: { ...project, name: next } }))
  },

  openDocument: (doc) => {
    get().commit(() => doc)
    set({ ...CLEARED, ...NEW_PLACEMENT })
    get().fitToView()
  },

  newDocument: () => {
    set({
      ...CLEARED,
      ...NEW_PLACEMENT,
      project: newProject(),
      objects: [],
      history: { past: [], future: [] },
    })
    get().fitToView()
  },
}))
