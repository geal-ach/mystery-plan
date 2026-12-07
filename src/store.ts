import { DEFAULT_VERSION, showInVersion } from './versions'
import { create } from 'zustand'
import type { Box } from './geometry'
import type { LibraryCategory, LibraryItemId } from './library'
import {
  type AlignKind,
  alignObjects,
  boundsOf,
  cloneObjects,
  reach,
  distributeObjects,
  isResizable,
  isVertical,
  flipObject,
  kindCount,
  pasteObjects,
  nudgeObjects,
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
import {
  activeScene,
  addScene,
  applyView,
  moveScene,
  removeScene,
  renameScene,
  neighborOf,
  type Replay,
  type SceneStatus,
  sceneView,
  setEverywhere,
  setStatus,
} from './scenes'
import {
  copySheet,
  countObjects,
  createSheet,
  MAX_SHEETS,
  moveSheet,
  renameSheet,
  sheetAfter,
  sheetName,
  unusedSheetName,
} from './sheets'
import { findObject, linkOf, partnerOf, pruneLinks } from './links'
import { resizeWalkway } from './walkway'
import { numberCopies } from './markers'
import {
  groupObjects,
  pruneGroups,
  ungroupObjects,
  withGroupMates,
} from './groups'
import { SIGHT_TURN } from './sight'
import type {
  CloudLink,
  DocumentSnapshot,
  LinkKind,
  PlacementDirection,
  PlanObject,
  Point,
  Sheet,
  Size,
  SnapMode,
  Tool,
  Version,
  View,
} from './types'
import type { ColorSlot, Paint } from './colors'
import { CANVAS_RANGE, DEFAULT_PROJECT_NAME, MAX_OBJECTS } from './files'
import { CELL_CM_RANGE, clampTo, DEFAULT_CANVAS } from './units'
import { useSettings } from './settings'
import { fitView, focusView, zoomAt } from './view'

export interface ColorPreview {
  id: string
  slot: ColorSlot
  paint: Paint
}

/** 시트를 떠날 때 적어 두는 보던 시간대와 화면 위치 */
interface SheetPlace {
  sceneId: string | null
  scale: number
  /** 화면 가운데에 있던 도면 좌표. 창 크기가 달라져도 같은 곳을 본다. */
  center: Point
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
  /** 즐겨찾기한 물건. 계정별로 자동 보관하며 도면과는 따로 둔다. */
  favorites: LibraryItemId[]
  /** 내 색상('#RRGGBB'). 계정별로 자동 보관하며 도면과는 따로 둔다. */
  palette: string[]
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
  /** 지금 보는 시트. 문서가 아니라서 저장도 실행 취소도 하지 않는다. */
  sheetId: string
  /** 지금 시트에서 보는 시간대. 저장도 실행 취소도 하지 않는다. */
  sceneId: string | null
  /** 다른 시트에서 보던 시간대와 화면 위치 */
  sheetPlaces: Record<string, SheetPlace>
  /** 마지막으로 저장하거나 연 도면. 없으면 그런 적이 없다. 저장도 이력도 하지 않는다. */
  saved: DocumentSnapshot | null
  /** 지금 도면이 덮어쓸 서버의 도면. 도면을 통째로 바꾸면 사라진다. */
  cloud: CloudLink | null
  /** 도면을 통째로 바꿀 때마다 오른다. 오래 걸린 저장이 다른 도면에 붙지 않게 한다. */
  epoch: number
  /** 지금 도면을 저장한 것으로 적는다. */
  markSaved: (doc: DocumentSnapshot) => void
  /**
   * 서버에 올렸으니 도면이 link와 이어진 것으로 적고, saved가 있으면 그 내용을 저장한
   * 것으로 적는다. 올리는 사이 도면이 통째로 바뀌었으면(epoch가 다르면) 무시한다.
   */
  markCloudSaved: (
    link: CloudLink | null,
    epoch: number,
    saved?: DocumentSnapshot,
  ) => void
  /** 서버에서 받은 도면으로 바꾼다. 실행 취소 이력은 비운다. */
  openCloudDocument: (doc: DocumentSnapshot, link: CloudLink) => void

  /** 다른 시트로 간다. 선택은 풀린다. */
  showSheet: (id: string) => void
  /** 빈 시트를 끝에 더하고 그리로 간다. */
  addSheet: () => void
  /** 시트를 바로 뒤에 복제하고 그리로 간다. */
  duplicateSheet: (id: string) => void
  renameSheet: (id: string, name: string) => void
  moveSheet: (id: string, by: -1 | 1) => void
  /** 마지막 한 장은 지우지 않는다. */
  removeSheet: (id: string) => void

  /** 서로 다른 시트의, 아직 연결이 없는 두 물건을 잇는다. */
  linkObjects: (a: string, b: string, kind: LinkKind) => void
  /** id인 물건의 연결을 푼다. */
  unlinkObject: (id: string) => void
  /** id인 물건의 상대가 있는 시트로 가서 상대를 고르고 보이게 한다. */
  followLink: (id: string) => void

  /** 시간대를 바꾼다. 그 시간대에 없는 객체는 선택을 푼다. */
  showScene: (id: string) => void
  /** 지금 시간대를 옮겨 담은 새 시간대를 더하고 그리로 간다. */
  addScene: () => void
  renameScene: (id: string, name: string) => void
  moveScene: (id: string, by: -1 | 1) => void
  removeScene: (id: string) => void
  /** 고른 객체의 지금 시간대 표시 상태 */
  setSelectedStatus: (status: SceneStatus) => void
  /** 고른 객체를 모든 시간대에 두거나 지금 시간대에만 남긴다. */
  setSelectedEverywhere: (everywhere: boolean) => void
  /** 지금 편집하는 도면 버전. 저장도 실행 취소도 하지 않는다. */
  version: Version
  showVersion: (version: Version) => void
  /** 고른 객체를 version에 보이거나 뺀다. 모든 시간대에 함께 적용한다. */
  setSelectedInVersion: (version: Version, visible: boolean) => void

  /**
   * 문서(project, sheets, links)를 바꾸는 유일한 통로. 대상이 없어진 연결은
   * 여기서 함께 정리한다.
   * 변경 직전 상태를 past에 쌓고 future를 비운다.
   * recipe는 기존 값을 직접 수정하지 않고 새 값을 돌려줘야 한다.
   */
  commit: (recipe: (doc: DocumentSnapshot) => Partial<DocumentSnapshot>) => void
  /** 상한에 닿아 더하지 못하면 false다. */
  addObject: (object: PlanObject) => boolean
  moveObjects: (ids: string[], delta: Point) => void
  /** 고른 객체를 조금 옮긴다. merge면 앞의 옮김과 이력 한 건으로 묶는다. */
  nudgeSelected: (delta: Point, merge: boolean, ids?: string[]) => void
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
  toggleFavorite: (id: LibraryItemId) => void
  /** 내 색상에 없으면 더하고, 있으면 뺀다. */
  togglePaletteColor: (color: string) => void
  toggleGrid: () => void
  cycleSnap: () => void
  toggleAttachSnap: () => void
  rotatePlacement: () => void
  togglePlacementFlip: () => void
  cyclePlacementKind: () => void
  /** 고른 객체를 새 묶음 하나로 묶는다. 이미 묶인 것이 섞여 있으면 그 묶음은 풀린다. */
  groupSelected: () => void
  /** 고른 객체가 속한 묶음을 푼다. */
  ungroupSelected: () => void
  /** 하나만 고른다. null이면 모두 푼다. 묶음에 속하면 묶음 전체를 고른다. */
  select: (id: string | null) => void
  selectMany: (ids: string[]) => void
  /** 고른 것에 더하거나, 이미 고른 것이면 뺀다. */
  toggleSelect: (id: string) => void
  zoom: (anchor: Point, factor: number) => void
  pan: (dx: number, dy: number) => void
  resizeViewport: (size: Size, workspace: Size) => void
  fitToView: () => void
  /** 도면 크기를 바꾼다. 물건은 지우지 않는다. 모든 시트에 적용된다. */
  setCanvasSize: (size: Size) => void
  /** 격자 한 칸의 cm. null이면 축척을 없앤다. */
  setCellCm: (cm: number | null) => void
  /** 도면 이름을 바꾼다. 비우면 기본 이름이다. 실행 취소할 수 있다. */
  renameProject: (name: string) => void
  /** 파일에서 읽은 도면으로 바꾼다. 실행 취소하면 이전 도면으로 돌아간다. */
  openDocument: (doc: DocumentSnapshot) => void
  /**
   * 빈 시트 한 장으로 시작한다. 크기를 주지 않으면 기본 크기다. 시작 도면을
   * 주면 그 내용으로 시작하되, 새 도면이라 저장한 적은 없는 것으로 본다.
   */
  newDocument: (canvas?: Size, start?: DocumentSnapshot) => void
}

const newProject = (canvas: Size = DEFAULT_CANVAS) => ({
  name: DEFAULT_PROJECT_NAME,
  canvas: { ...canvas },
  gridSize: 40,
})

/** 도면을 통째로 바꿀 때 함께 버리는 편집 상태 */
const CLEARED = {
  tool: 'select',
  libraryItemId: null,
  selectedIds: [] as string[],
  lastPlacedId: null,
  panelShift: 0,
  sceneId: null,
} as const

const newSheets = () => {
  const sheet = createSheet(sheetName(1))
  return { sheets: [sheet], sheetId: sheet.id }
}

/** 이력에 남기는 문서 */
const snapshot = ({ project, sheets, links }: EditorState) => ({
  project,
  sheets,
  links,
})

/** 마지막으로 저장하거나 연 뒤로 고친 곳이 있는지. 그런 적이 없으면 내용이 있는지 본다. */
export const isDirty = (state: EditorState) =>
  state.saved
    ? state.project !== state.saved.project ||
      state.sheets !== state.saved.sheets ||
      state.links !== state.saved.links
    : countObjects(state.sheets) > 0 || state.sheets.length > 1

type SheetChoice = Pick<EditorState, 'sheets' | 'sheetId'>
type SceneChoice = SheetChoice & Pick<EditorState, 'sceneId'>

/** 지금 보는 시트 */
export const selectSheet = ({ sheets, sheetId }: SheetChoice) =>
  sheets.find((sheet) => sheet.id === sheetId) ?? sheets[0]

/** 지금 시트·시간대에 있는 객체. 화면과 편집은 이 목록을 다룬다. */
export const selectObjects = (state: SceneChoice) => {
  const { objects, scenes } = selectSheet(state)
  return sceneView(objects, activeScene(scenes, state.sceneId))
}

/** 지금 보는 곳에 있는 것만 남긴 선택 */
const keepSelected = (ids: string[], state: SceneChoice) => {
  const present = new Set(selectObjects(state).map((o) => o.id))
  return ids.filter((id) => present.has(id))
}

/** ids에 같은 묶음의 물건을 더한 선택. 지금 보는 곳에 있는 것만 더한다. */
const withMates = (state: SceneChoice, ids: string[]) =>
  withGroupMates(selectObjects(state), ids)

/** 지금 시트에서 보는 시간대와 화면 위치 */
const placeOf = ({ sceneId, view, viewport }: EditorState): SheetPlace => ({
  sceneId,
  scale: view.scale,
  center: {
    x: (viewport.width / 2 - view.x) / view.scale,
    y: (viewport.height / 2 - view.y) / view.scale,
  },
})

/**
 * 지금 시트의 보던 곳을 적어 두고 id 시트로 간다. 가 본 적 있는 시트는 보던
 * 시간대와 위치로, 처음 가는 시트는 도면에 맞춰 보여 준다.
 */
const turnTo = (state: EditorState, id: string) => {
  const sheetPlaces = {
    ...state.sheetPlaces,
    [state.sheetId]: placeOf(state),
  }
  const place = sheetPlaces[id]
  const { viewport, project } = state
  return {
    sheetId: id,
    sheetPlaces,
    sceneId: place?.sceneId ?? null,
    view: place
      ? {
          scale: place.scale,
          x: viewport.width / 2 - place.center.x * place.scale,
          y: viewport.height / 2 - place.center.y * place.scale,
        }
      : fitView(project.canvas, viewport),
    panelShift: 0,
    selectedIds: [] as string[],
    lastPlacedId: null,
  }
}

/**
 * 실행 취소·다시 실행으로 문서가 doc이 될 때의 화면. 보던 시트가 남아 있으면
 * 옮기지 않고, 없어졌으면 그 앞 시트로 간다.
 */
const stayAt = (state: EditorState, doc: DocumentSnapshot) =>
  doc.sheets.some((sheet) => sheet.id === state.sheetId)
    ? {
        // 되돌린 상태의 지금 시간대에 없는 객체는 선택을 푼다.
        selectedIds: keepSelected(state.selectedIds, { ...state, ...doc }),
      }
    : turnTo(state, sheetAfter(state.sheets, doc.sheets, state.sheetId))

/** 객체를 count개 더할 수 있는지. 모든 시트를 합친 상한을 넘으면 false다. */
const hasRoom = (sheets: Sheet[], count: number) => {
  if (countObjects(sheets) + count <= MAX_OBJECTS) return true
  window.alert(`물건은 ${MAX_OBJECTS}개까지 놓을 수 있습니다.`)
  return false
}

/** 지금 시트를 바꿔 문서에 넣는다. */
const commitSheet = (patch: Partial<Sheet>) => {
  const state = useEditorStore.getState()
  const { id } = selectSheet(state)
  state.commit(({ sheets }) => ({
    sheets: sheets.map((s) => (s.id === id ? { ...s, ...patch } : s)),
  }))
}

/** 지금 시간대의 객체 목록을 고쳐 문서에 넣는다. */
const commitView = (
  change: (view: PlanObject[]) => PlanObject[],
  replay?: Replay,
) => {
  const state = useEditorStore.getState()
  const { objects, scenes } = selectSheet(state)
  const active = activeScene(scenes, state.sceneId)
  // 지우거나 복제해 하나만 남은 묶음은 푼다.
  commitSheet({
    objects: pruneGroups(
      applyView(objects, active, change(sceneView(objects, active)), replay),
    ),
  })
}

/** 문서를 바꾼 뒤 지금 시간대에 없는 객체의 선택을 푼다. */
const dropAbsent = () =>
  useEditorStore.setState((state) => ({
    selectedIds: keepSelected(state.selectedIds, state),
  }))

/** 도면이 통째로 바뀌기 직전에 부른다. 바뀌기 전의 도면을 따로 챙기는 데 쓴다. */
export const replaceListeners = new Set<() => void>()
const notifyReplace = () => replaceListeners.forEach((listener) => listener())

export const useEditorStore = create<EditorState>()((set, get) => ({
  project: newProject(),
  ...newSheets(),
  links: [],
  sceneId: null,
  sheetPlaces: {},
  saved: null,
  cloud: null,
  epoch: 0,
  markSaved: (saved) => set({ saved }),
  markCloudSaved: (cloud, epoch, saved) => {
    if (get().epoch !== epoch) return
    set({ cloud, ...(saved && { saved }) })
  },
  openCloudDocument: (doc, cloud) => {
    notifyReplace()
    set(({ epoch }) => ({
      ...CLEARED,
      ...NEW_PLACEMENT,
      ...doc,
      sheetId: doc.sheets[0].id,
      sheetPlaces: {},
      history: { past: [], future: [] },
      version: DEFAULT_VERSION,
      saved: doc,
      cloud,
      epoch: epoch + 1,
    }))
    get().fitToView()
  },
  tool: 'select',
  libraryItemId: null,
  libraryCategory: null,
  favorites: [],
  palette: [],
  gridVisible: true,
  snapMode: 'full',
  attachSnap: true,
  presets: {},
  version: DEFAULT_VERSION,
  showVersion: (version) => set({ version }),
  setSelectedInVersion: (version, visible) => {
    const { objects } = selectSheet(get())
    const { selectedIds } = get()
    const next = objects.map((o) =>
      selectedIds.includes(o.id) ? showInVersion(o, version, visible) : o,
    )
    if (next.every((o, i) => o === objects[i])) return
    commitSheet({ objects: next })
  },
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
      const current = snapshot(state)
      const next = { ...current, ...recipe(current) }
      return {
        ...next,
        links: pruneLinks(next.links, next.sheets),
        history: {
          past: [...state.history.past, current].slice(-HISTORY_LIMIT),
          future: [],
        },
      }
    }),

  addObject: (object) => {
    if (!hasRoom(get().sheets, 1)) return false
    commitView((view) => [...view, object])
    return true
  },

  // 바뀌는 것이 없으면 히스토리에 쌓지 않는다. 함께 한 동작은 한 건이다.
  moveObjects: (ids, delta) => {
    if (delta.x === 0 && delta.y === 0) return
    const view = selectObjects(get())
    if (!view.some((object) => ids.includes(object.id))) return
    commitView((objects) =>
      objects.map((object) =>
        ids.includes(object.id) ? translateObject(object, delta) : object,
      ),
    )
  },

  removeObjects: (ids) => {
    const view = selectObjects(get())
    if (!view.some((object) => ids.includes(object.id))) return
    // 지우면 모든 시간대에서 없어진다.
    commitView((objects) =>
      objects.filter((object) => !ids.includes(object.id)),
    )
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
    const target = selectObjects(get()).find((object) => object.id === id)
    if (!target || !isResizable(target)) return
    const same =
      target.x === box.x &&
      target.y === box.y &&
      target.width === box.width &&
      target.height === box.height
    if (same) return
    commitView((objects) =>
      objects.map((object) =>
        object !== target
          ? object
          : target.type === 'walkway'
            ? resizeWalkway(target, box)
            : target.type === 'door'
              ? {
                  ...target,
                  ...box,
                  doorWidth: isVertical(target.rotation)
                    ? box.height
                    : box.width,
                }
              : { ...target, ...box },
      ),
    )
  },

  // 값이 그대로면 히스토리에 쌓지 않는다.
  editObject: (id, edit) => {
    const { project } = get()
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
    const target = selectObjects(get()).find((object) => object.id === id)
    const next = target && edit(target, project.canvas)
    if (!next || JSON.stringify(next) === JSON.stringify(target)) return
    commitView(
      (objects) =>
        objects.map((object) => (object === target ? next : object)),
      (other) => edit(other, project.canvas),
    )
  },

  duplicateSelected: () => {
    const { sheets, selectedIds, project, setTool } = get()
    const { objects } = selectSheet(get())
    const targets = selectObjects(get()).filter((object) =>
      selectedIds.includes(object.id),
    )
    if (!targets.length || !hasRoom(sheets, targets.length)) return
    const offset = { x: project.gridSize, y: project.gridSize }
    const copies = numberCopies(
      cloneObjects(targets, offset, project.canvas),
      objects,
    )
    commitView((view) => [...view, ...copies])
    setTool('select')
    set({ selectedIds: copies.map((copy) => copy.id) })
  },

  copySelected: () => {
    const { selectedIds } = get()
    const targets = selectObjects(get()).filter((object) =>
      selectedIds.includes(object.id),
    )
    if (targets.length) set({ clipboard: targets })
  },

  paste: (at) => {
    const { clipboard, sheets, project, snapMode, setTool } = get()
    if (!clipboard.length || !hasRoom(sheets, clipboard.length)) return
    const { objects } = selectSheet(get())
    const { canvas, gridSize } = project
    const copies = numberCopies(
      pasteObjects(
        clipboard,
        at ?? { x: canvas.width / 2, y: canvas.height / 2 },
        canvas,
        snapMode,
        gridSize,
        selectObjects(get()),
      ),
      objects,
    )
    commitView((view) => [...view, ...copies])
    setTool('select')
    set({ selectedIds: copies.map((copy) => copy.id) })
  },

  nudgeSelected: (delta, merge, ids) => {
    const { selectedIds, project } = get()
    const next = nudgeObjects(
      selectObjects(get()),
      ids ?? selectedIds,
      delta,
      project.canvas,
    )
    if (!next) return
    commitView(() => next)
    // 누르고 있는 동안의 반복은 첫 누름이 남긴 이력만 둔다.
    if (merge) {
      set(({ history }) => ({
        history: { ...history, past: history.past.slice(0, -1) },
      }))
    }
  },

  reorderSelected: (move) => {
    const next = reorderObjects(selectObjects(get()), get().selectedIds, move)
    if (next) commitView(() => next)
  },

  alignSelected: (kind) => {
    const { project, selectedIds } = get()
    const view = selectObjects(get())
    const next = alignObjects(view, selectedIds, kind, project.canvas)
    if (next) commitView(() => next)
  },

  distributeSelected: (axis) => {
    const { project, selectedIds } = get()
    const view = selectObjects(get())
    const next = distributeObjects(view, selectedIds, axis, project.canvas)
    if (next) commitView(() => next)
  },

  // 돌리거나 뒤집을 수 없는 객체는 히스토리에 쌓지 않는다.
  // 각 객체가 자기 중심으로 돈다.
  rotateSelected: () => {
    const { project } = get()
    get().changeSelected((object) => rotateObject(object, project.canvas))
  },

  flipSelected: () => get().changeSelected(flipObject),

  changeSelected: (change) => {
    const { selectedIds } = get()
    let changed = false
    const next = selectObjects(get()).map((object) => {
      const result = selectedIds.includes(object.id) && change(object)
      if (!result) return object
      changed = true
      return result
    })
    if (changed) commitView(() => next, change)
  },

  undo: () =>
    set((state) => {
      const previous = state.history.past.at(-1)
      if (!previous || state.interacting) return {}
      const current = snapshot(state)
      return {
        ...previous,
        ...stayAt(state, previous),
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
      const current = snapshot(state)
      return {
        ...next,
        ...stayAt(state, next),
        history: {
          past: [...state.history.past, current],
          future: rest,
        },
      }
    }),

  showSheet: (id) => {
    const { sheets, sheetId, interacting } = get()
    if (interacting || id === sheetId) return
    if (!sheets.some((sheet) => sheet.id === id)) return
    set(turnTo(get(), id))
  },

  addSheet: () => {
    const { sheets, commit } = get()
    if (sheets.length >= MAX_SHEETS) return
    const sheet = createSheet(unusedSheetName(sheets))
    commit(() => ({ sheets: [...sheets, sheet] }))
    set(turnTo(get(), sheet.id))
  },

  duplicateSheet: (id) => {
    const { sheets, commit } = get()
    const source = sheets.find((sheet) => sheet.id === id)
    if (!source || sheets.length >= MAX_SHEETS) return
    if (!hasRoom(sheets, source.objects.length)) return
    const { copy, sceneIds } = copySheet(source)
    // 복제본은 원본에서 보던 시간대와 위치로 연다.
    const place =
      id === get().sheetId ? placeOf(get()) : get().sheetPlaces[id]
    if (place) {
      const sceneId = sceneIds.get(place.sceneId ?? '') ?? null
      set(({ sheetPlaces }) => ({
        sheetPlaces: { ...sheetPlaces, [copy.id]: { ...place, sceneId } },
      }))
    }
    const at = sheets.indexOf(source) + 1
    commit(() => ({ sheets: sheets.toSpliced(at, 0, copy) }))
    set(turnTo(get(), copy.id))
  },

  renameSheet: (id, name) => {
    const sheets = renameSheet(get().sheets, id, name)
    if (sheets) get().commit(() => ({ sheets }))
  },

  moveSheet: (id, by) => {
    const sheets = moveSheet(get().sheets, id, by)
    if (sheets) get().commit(() => ({ sheets }))
  },

  removeSheet: (id) => {
    const { sheets, sheetId, commit } = get()
    const rest = sheets.filter((sheet) => sheet.id !== id)
    if (!rest.length || rest.length === sheets.length) return
    // 지우기 전에 옮겨야 지운 시트의 보던 곳도 남아, 되살렸을 때 쓴다.
    if (id === sheetId) set(turnTo(get(), sheetAfter(sheets, rest, id)))
    commit(() => ({ sheets: rest }))
  },

  linkObjects: (a, b, kind) => {
    const { sheets, links, commit } = get()
    const from = findObject(sheets, a)
    const to = findObject(sheets, b)
    if (!from || !to || from.sheet === to.sheet) return
    if (linkOf(links, a) || linkOf(links, b)) return
    commit(() => ({
      links: [...links, { id: crypto.randomUUID(), kind, a, b }],
    }))
  },

  unlinkObject: (id) => {
    const { links, commit } = get()
    const link = linkOf(links, id)
    if (link) commit(() => ({ links: links.filter((l) => l !== link) }))
  },

  followLink: (id) => {
    const { sheets, links, interacting } = get()
    const link = linkOf(links, id)
    const found = link && findObject(sheets, partnerOf(link, id))
    if (!found || interacting) return
    const { sheet, object } = found
    const turned = turnTo(get(), sheet.id)
    // 보던 시간대에 상대가 없으면 상대가 있는 첫 시간대로 간다.
    const { scenes } = sheet
    let sceneId = activeScene(scenes, turned.sceneId)
    if (sceneId !== null && !object.states?.[sceneId]) {
      sceneId = scenes.find((s) => object.states?.[s.id])?.id ?? sceneId
    }
    const shown = sceneView(sheet.objects, sceneId).find(
      (o) => o.id === object.id,
    )
    if (!shown) return
    get().setTool('select')
    set({
      ...turned,
      sceneId,
      selectedIds: [shown.id],
      view: focusView(turned.view.scale, reach(shown), get().viewport),
    })
  },

  setInteracting: (interacting) => set({ interacting }),

  showScene: (sceneId) => {
    const { scenes } = selectSheet(get())
    if (get().interacting) return
    if (sceneId === activeScene(scenes, get().sceneId)) return
    set({ sceneId, lastPlacedId: null })
    dropAbsent()
  },

  addScene: () => {
    const { scenes, objects } = selectSheet(get())
    const { id, ...next } = addScene(
      { scenes, objects },
      activeScene(scenes, get().sceneId),
    )
    commitSheet(next)
    set({ sceneId: id, lastPlacedId: null })
    dropAbsent()
  },

  renameScene: (id, name) => {
    const scenes = renameScene(selectSheet(get()).scenes, id, name)
    if (scenes) commitSheet({ scenes })
  },

  moveScene: (id, by) => {
    const { scenes } = selectSheet(get())
    const next = moveScene(scenes, id, by)
    if (!next) return
    // 첫 시간대를 보던 중이어도 순서만 바뀌고 보는 시간대는 그대로다.
    set({ sceneId: activeScene(scenes, get().sceneId) })
    commitSheet({ scenes: next })
  },

  removeScene: (id) => {
    const { scenes, objects } = selectSheet(get())
    const next = removeScene({ scenes, objects }, id)
    if (!next) return
    const active = activeScene(scenes, get().sceneId)
    set({
      sceneId: active === id ? neighborOf(scenes, id).id : active,
      lastPlacedId: null,
    })
    commitSheet(next)
    dropAbsent()
  },

  setSelectedStatus: (status) => {
    const { objects, scenes } = selectSheet(get())
    const { sceneId, selectedIds } = get()
    const active = activeScene(scenes, sceneId)
    if (active === null) return
    const next = setStatus(objects, selectedIds, active, status)
    if (!next) return
    commitSheet({ objects: next })
    dropAbsent()
  },

  setSelectedEverywhere: (everywhere) => {
    const { objects, scenes } = selectSheet(get())
    const { sceneId, selectedIds } = get()
    const active = activeScene(scenes, sceneId)
    if (active === null) return
    const next = setEverywhere(
      objects,
      selectedIds,
      scenes,
      active,
      everywhere,
    )
    if (next) commitSheet({ objects: next })
  },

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

  togglePaletteColor: (color) =>
    set((state) => {
      const value = color.toUpperCase()
      return {
        palette: state.palette.includes(value)
          ? state.palette.filter((c) => c !== value)
          : [...state.palette, value],
      }
    }),

  toggleFavorite: (id) =>
    set((state) => ({
      favorites: state.favorites.includes(id)
        ? state.favorites.filter((fav) => fav !== id)
        : [...state.favorites, id],
    })),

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

  select: (id) =>
    set((state) => ({
      selectedIds: id === null ? [] : withMates(state, [id]),
    })),
  selectMany: (ids) =>
    set((state) => ({ selectedIds: withMates(state, ids) })),
  // 묶음에 속한 것은 묶음째 더하고 뺀다.
  toggleSelect: (id) =>
    set((state) => {
      const { selectedIds } = state
      const group = withMates(state, [id])
      return {
        selectedIds: selectedIds.includes(id)
          ? selectedIds.filter((other) => !group.includes(other))
          : [...selectedIds, ...group.filter((o) => !selectedIds.includes(o))],
      }
    }),

  groupSelected: () => {
    const { objects } = selectSheet(get())
    const next = groupObjects(objects, get().selectedIds)
    if (next) commitSheet({ objects: next })
  },

  ungroupSelected: () => {
    const { objects } = selectSheet(get())
    const next = ungroupObjects(objects, get().selectedIds)
    if (next) commitSheet({ objects: next })
  },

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
        const selected = selectObjects(state).filter((o) =>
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

  setCanvasSize: (size) => {
    const canvas = {
      width: clampTo(size.width, CANVAS_RANGE),
      height: clampTo(size.height, CANVAS_RANGE),
    }
    const { project } = get()
    if (canvas.width === project.canvas.width && canvas.height === project.canvas.height) {
      return
    }
    get().commit(({ project }) => ({ project: { ...project, canvas } }))
    get().fitToView()
  },

  setCellCm: (cm) => {
    const next = cm === null ? null : clampTo(cm, CELL_CM_RANGE)
    if (next === (get().project.cellCm ?? null)) return
    get().commit(({ project }) => {
      const { name, canvas, gridSize } = project
      return {
        project:
          next === null
            ? { name, canvas, gridSize }
            : { name, canvas, gridSize, cellCm: next },
      }
    })
  },

  renameProject: (name) => {
    const next = name.trim() || DEFAULT_PROJECT_NAME
    if (next === get().project.name) return
    get().commit(({ project }) => ({ project: { ...project, name: next } }))
  },

  openDocument: (doc) => {
    notifyReplace()
    const sheetId = doc.sheets[0].id
    // 실행 취소로 돌아올 수 있게 지금 보던 곳을 적어 둔다.
    const { sheetPlaces } = turnTo(get(), sheetId)
    get().commit(() => doc)
    set(({ epoch }) => ({
      ...CLEARED,
      ...NEW_PLACEMENT,
      sheetId,
      sheetPlaces,
      version: DEFAULT_VERSION,
      // 파일에서 연 도면은 서버의 어느 도면과도 이어지지 않는다.
      saved: snapshot(get()),
      cloud: null,
      epoch: epoch + 1,
    }))
    get().fitToView()
  },

  newDocument: (canvas, start) => {
    notifyReplace()
    // 새 도면은 설정의 기본값으로 시작한다. 이미 있는 도면은 건드리지 않는다.
    const defaults = useSettings.getState()
    set(({ epoch }) => ({
      ...CLEARED,
      ...NEW_PLACEMENT,
      gridVisible: defaults.grid,
      snapMode: defaults.snap,
      project: start?.project ?? newProject(canvas ?? defaults.canvas),
      ...(start
        ? { sheets: start.sheets, sheetId: start.sheets[0].id }
        : newSheets()),
      links: start?.links ?? [],
      sheetPlaces: {},
      history: { past: [], future: [] },
      version: DEFAULT_VERSION,
      saved: null,
      cloud: null,
      epoch: epoch + 1,
    }))
    get().fitToView()
  },
}))
