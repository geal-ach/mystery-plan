/**
 * 도면 파일. 저장·열기와 자동 보관이 같은 JSON 형식을 쓴다.
 * 형식에 맞지 않는 내용은 받아들이지 않는다.
 */
import { LIBRARY } from './library'
import { DOOR_KINDS, WALL_MATERIALS, WINDOW_KINDS, WINDOW_OPEN_STATES } from './objects'
import type { DocumentSnapshot, PlanObject, Project } from './types'

const FORMAT = 'mystery-plan'
const VERSION = 1

export const DEFAULT_PROJECT_NAME = '제목 없음'

/** 파일에서 받아들이는 도면 크기와 격자 간격. 벗어나면 맞지 않는 파일이다. */
export const CANVAS_RANGE = { min: 100, max: 4000 }
export const GRID_RANGE = { min: 4, max: 200 }
/** 파일 하나에 받아들이는 객체 수 */
export const MAX_OBJECTS = 5000
/** 다각형 하나의 꼭짓점 수 */
export const MAX_POLYGON_POINTS = 200
/** 객체의 좌표·크기·각도·두께가 벗어나면 안 되는 크기 */
const MAX_VALUE = 10000

/** 좌표와 크기는 소수 둘째 자리까지만 남긴다. */
const round = (_key: string, value: unknown) =>
  typeof value === 'number' ? Math.round(value * 100) / 100 : value

export const serialize = ({ project, objects }: DocumentSnapshot) =>
  JSON.stringify(
    { format: FORMAT, version: VERSION, project, objects },
    round,
    2,
  )

type Data = Record<string, unknown>

const isData = (value: unknown): value is Data =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)
const isWithin = (value: unknown, { min, max }: { min: number; max: number }) =>
  isNumber(value) && value >= min && value <= max
const isText = (value: unknown) => typeof value === 'string'
const isCoordinate = (value: unknown) =>
  isWithin(value, { min: -MAX_VALUE, max: MAX_VALUE })
const isLength = (value: unknown) =>
  isWithin(value, { min: 0, max: MAX_VALUE })
const isPositiveLength = (value: unknown) => isLength(value) && value !== 0
const isOptionalText = (value: unknown) => value === undefined || isText(value)
const isOneOf = (value: unknown, allowed: readonly unknown[]) =>
  allowed.includes(value)
const isPoints = (value: unknown, min: number, max = Infinity) =>
  Array.isArray(value) &&
  value.length >= min &&
  value.length <= max &&
  value.every((p) => isData(p) && isCoordinate(p.x) && isCoordinate(p.y))

/** 객체 종류마다 더 있어야 하는 값 */
const EXTRA: Record<PlanObject['type'], (o: Data) => boolean> = {
  rect: () => true,
  polygon: (o) => isPoints(o.points, 3, MAX_POLYGON_POINTS),
  wall: (o) =>
    isPoints(o.points, 2, 2) &&
    isPositiveLength(o.thickness) &&
    isOneOf(
      o.material,
      WALL_MATERIALS.map((m) => m.material),
    ),
  door: (o) =>
    isOneOf(
      o.kind,
      DOOR_KINDS.map((k) => k.kind),
    ) &&
    isPositiveLength(o.doorWidth) &&
    isOneOf(o.openDirection, ['left', 'right']),
  window: (o) =>
    isOneOf(
      o.kind,
      WINDOW_KINDS.map((k) => k.kind),
    ) &&
    isOneOf(
      o.openState,
      WINDOW_OPEN_STATES.map((s) => s.state),
    ),
  furniture: (o) =>
    isOneOf(
      o.symbol,
      LIBRARY.map((item) => item.id),
    ) && typeof o.flipped === 'boolean',
}

const isObject = (o: unknown) =>
  isData(o) &&
  isText(o.id) &&
  [o.x, o.y, o.rotation].every(isCoordinate) &&
  [o.width, o.height].every(isLength) &&
  [o.name, o.strokeColor, o.fillColor].every(isOptionalText) &&
  Object.hasOwn(EXTRA, String(o.type)) &&
  EXTRA[o.type as PlanObject['type']](o)

const isProject = (p: unknown) =>
  isData(p) &&
  isText(p.name) &&
  isWithin(p.gridSize, GRID_RANGE) &&
  isData(p.canvas) &&
  isWithin(p.canvas.width, CANVAS_RANGE) &&
  isWithin(p.canvas.height, CANVAS_RANGE)

/** 파일 내용을 도면으로 읽는다. 형식에 맞지 않으면 null이다. */
export function parseDocument(text: string): DocumentSnapshot | null {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  if (!isData(data) || data.format !== FORMAT || data.version !== VERSION) {
    return null
  }
  const { project, objects } = data
  if (!isProject(project) || !Array.isArray(objects)) return null
  if (objects.length > MAX_OBJECTS || !objects.every(isObject)) return null
  const list = objects as PlanObject[]
  if (new Set(list.map((o) => o.id)).size !== list.length) return null
  return { project: project as Project, objects: list }
}

/** 파일 이름에 쓸 수 없는 글자를 바꾼다. */
export const fileName = (projectName: string, extension: string) => {
  const safe = projectName.replace(/[\\/:*?"<>|]/g, '_').trim()
  return `${safe || DEFAULT_PROJECT_NAME}.${extension}`
}

/** 만든 내용을 파일로 내려받는다. */
export function downloadFile(content: Blob, name: string) {
  const url = URL.createObjectURL(content)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  // 내려받기가 시작된 뒤에 주소를 없앤다.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const downloadDocument = (doc: DocumentSnapshot) =>
  downloadFile(
    new Blob([serialize(doc)], { type: 'application/json' }),
    fileName(doc.project.name, 'json'),
  )

const STORAGE_KEY = 'mystery-plan:document'

/** 읽지 못한 보관 내용을 옮겨 두는 키의 앞부분. 뒤에 시각이 붙는다. */
const BACKUP_PREFIX = 'mystery-plan:backup:'

export type Autosave =
  | { status: 'none' }
  | { status: 'ok'; doc: DocumentSnapshot }
  /** 읽지 못했다. backupKey가 null이면 백업도 만들지 못했다. */
  | { status: 'broken'; backupKey: string | null }

/**
 * 브라우저에 보관한 마지막 작업. 읽을 수 없는 내용은 백업 키로 옮긴다.
 * 자동 보관은 백업 키를 쓰지 않으므로 백업은 덮어써지지 않는다.
 */
export function loadAutosave(): Autosave {
  try {
    const text = localStorage.getItem(STORAGE_KEY)
    if (text === null) return { status: 'none' }
    const doc = parseDocument(text)
    if (doc) return { status: 'ok', doc }
    const backupKey = BACKUP_PREFIX + new Date().toISOString()
    localStorage.setItem(backupKey, text)
    localStorage.removeItem(STORAGE_KEY)
    return { status: 'broken', backupKey }
  } catch {
    return { status: 'broken', backupKey: null }
  }
}

/** 보관에 실패하면(저장 공간 부족, 저장소 차단) false다. */
export function writeAutosave(doc: DocumentSnapshot): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, serialize(doc))
    return true
  } catch {
    return false
  }
}
