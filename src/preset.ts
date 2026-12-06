/**
 * 놓기 전에 미리 정하는 속성. 속성 단은 견본 객체를 편집하고, 그 가운데 속성
 * 값만 도구·물건별로 남긴다. 세션 동안만 두며 저장하지 않는다.
 */
import { libraryItem, type LibraryItemId } from './library'
import {
  footprintScale,
  rescaleFootprint,
  restyleBlood,
  restyleFootprint,
} from './markers'
import type { BloodPattern, FootprintStyle } from './traceShapes'
import {
  createBlood,
  createCallout,
  createDimension,
  createDoor,
  createEvidence,
  createFootpath,
  createFootprint,
  createFurniture,
  createMarker,
  createPolygon,
  createRect,
  createRoute,
  createSight,
  createText,
  createTextBox,
  createWalkway,
  createConduit,
  createWall,
  createWindow,
  DOOR_KINDS,
  setCalloutFontSize,
  setCalloutLeader,
  setDoorWidth,
  setWindowWidth,
  WINDOW_KINDS,
  windowLength,
} from './objects'
import type {
  CalloutObject,
  Placement,
  PlanObject,
  Size,
  Tool,
} from './types'

/** 견본 객체의 id. 도면에는 없다. */
export const PRESET_ID = 'preset'

/** 남기는 값. 이름·내용·위치·크기·방향·숨김은 객체마다의 것이라 뺀다. */
const KEYS = [
  'strokeColor',
  'strokeOpacity',
  'fillColor',
  'fillOpacity',
  'strokeWidth',
  'color',
  'colorOpacity',
  'roof',
  'thickness',
  'cap',
  'windowWidth',
  'bandWidth',
  'startEnd',
  'finishEnd',
  'style',
  'stepGap',
  'footScale',
  'startFoot',
  'lineStyle',
  'arrows',
  'angle',
  'distance',
  'occlusion',
  'mode',
  'fontSize',
  'showArrows',
  'showExtension',
  'font',
  'bold',
  'italic',
  'underline',
  'align',
  'verticalAlign',
  'padding',
  'wrap',
  'background',
  'backgroundOpacity',
  'borderColor',
  'borderOpacity',
  'borderWidth',
  'doorWidth',
  'openState',
  'pose',
  'pattern',
  'showDirection',
  'directionAngle',
  'arrowLength',
] as const

/**
 * 콜아웃에서만 남기는 값. end는 치수선에서 잰 끝 점이라, 콜아웃이 아닌 객체의
 * 견본에 섞이면 새 객체의 끝 점을 덮는다.
 */
const CALLOUT_KEYS = ['leader', 'end', 'shape'] as const

export type Preset = Record<string, unknown>
export type Presets = Record<string, Preset>

interface Choice {
  tool: Tool
  libraryItemId: LibraryItemId | null
  /** Tab으로 고른 문·창문의 종류 */
  placementKind?: number
}

const ORIGIN = { x: 0, y: 0 }
const RIGHT = { x: 100, y: 0 }
const CORNER = { x: 200, y: 100 }
/** 견본 콜아웃의 라벨 자리. 기준점에서 비껴 있어 연결선이 보인다. */
const LABEL = { x: 120, y: 60 }

/** 놓는 방향 0, 첫 번호의 견본 배치 */
const placement = (canvas: Size, kind = 0): Placement => ({
  direction: 0,
  sightDirection: 0,
  flipped: false,
  kind,
  step: null,
  canvas,
  number: 1,
})

const TOOL_DRAFTS: Partial<
  Record<Tool, (placement: Placement) => PlanObject | null>
> = {
  rect: () => createRect(ORIGIN, CORNER, PRESET_ID),
  textbox: () => createTextBox(ORIGIN, CORNER, PRESET_ID),
  door: (p) => createDoor(ORIGIN, p, PRESET_ID),
  window: (p) => createWindow(ORIGIN, p, PRESET_ID),
  marker: (p) => createMarker(ORIGIN, p, PRESET_ID),
  evidence: (p) => createEvidence(ORIGIN, p, PRESET_ID),
  blood: (p) => createBlood(ORIGIN, p, PRESET_ID),
  footprint: (p) => createFootprint(ORIGIN, p, PRESET_ID),
  wall: () => createWall(ORIGIN, RIGHT, PRESET_ID),
  polygon: () => {
    const polygon = createPolygon([ORIGIN, RIGHT, { x: 0, y: 100 }])
    return polygon && { ...polygon, id: PRESET_ID }
  },
  walkway: () => createWalkway([ORIGIN, RIGHT], PRESET_ID),
  pipe: () => createConduit([ORIGIN, RIGHT], 'pipe', PRESET_ID),
  duct: () => createConduit([ORIGIN, RIGHT], 'duct', PRESET_ID),
  footpath: () => createFootpath([ORIGIN, RIGHT], PRESET_ID),
  route: () => createRoute([ORIGIN, RIGHT], PRESET_ID),
  sight: (p) => createSight(ORIGIN, p, PRESET_ID),
  dimension: () => createDimension(ORIGIN, RIGHT, 0, PRESET_ID),
  callout: (p) =>
    createCallout('number', ORIGIN, LABEL, 1, p.canvas, PRESET_ID),
  calloutNote: (p) =>
    createCallout('note', ORIGIN, LABEL, 1, p.canvas, PRESET_ID),
  text: () => createText(ORIGIN, PRESET_ID),
}

/** 속성을 미리 정할 수 있는 도구나 물건의 키. 아니면 null이다. */
export function presetKey({ tool, libraryItemId }: Choice): string | null {
  if (tool === 'object') return libraryItemId && `object:${libraryItemId}`
  return tool in TOOL_DRAFTS ? tool : null
}

/**
 * 미리 정한 값을 입힌 객체. 문 폭과 발자국 종류는 크기가 함께 바뀌므로 속성
 * 단에서 고칠 때와 같은 함수로 입힌다.
 */
export function withPreset<T extends PlanObject>(
  object: T,
  state: Choice & { presets: Presets },
  canvas: Size = { width: Infinity, height: Infinity },
): T {
  const key = presetKey(state)
  const preset = key ? state.presets[key] : undefined
  if (!preset) return object
  const { doorWidth, windowWidth, leader, fontSize, footScale, ...values } =
    preset
  let next: PlanObject = object
  if (next.type === 'door' && typeof doorWidth === 'number') {
    next = setDoorWidth(next, doorWidth, canvas) ?? next
  }
  if (next.type === 'window' && typeof windowWidth === 'number') {
    next = setWindowWidth(next, windowWidth, canvas) ?? next
  }
  if (next.type === 'marker' && next.kind === 'blood' && values.pattern) {
    next = restyleBlood(next, values.pattern as BloodPattern)
  }
  if (next.type === 'marker' && next.kind === 'footprint' && values.style) {
    next = restyleFootprint(next, values.style as FootprintStyle)
  }
  // 발자국 마커는 배율을 크기로 입히고, 경로는 값으로 둔다.
  if (next.type === 'marker' && next.kind === 'footprint') {
    if (typeof footScale === 'number') next = rescaleFootprint(next, footScale)
  } else if (footScale !== undefined) {
    next = { ...next, footScale } as PlanObject
  }
  // 번호형 라벨은 글자 크기에 맞춰 커지고, 꺾은선은 경유점이 있어야 꺾인다.
  if (next.type === 'callout') {
    next = { ...next, ...values } as PlanObject
    if (typeof fontSize === 'number') {
      next = setCalloutFontSize(next as CalloutObject, fontSize, canvas)
    }
    if (leader === 'bent') next = setCalloutLeader(next as CalloutObject, 'bent')
    return next as T
  }
  return { ...next, ...(fontSize !== undefined && { fontSize }), ...values } as T
}

/** 속성 단에 보여 줄 견본 객체 */
export function presetDraft(
  state: Choice & { presets: Presets },
  canvas: Size,
): PlanObject | null {
  const { tool, libraryItemId, placementKind } = state
  const draft =
    tool === 'object'
      ? libraryItemId &&
        createFurniture(
          libraryItem(libraryItemId),
          ORIGIN,
          placement(canvas),
          PRESET_ID,
        )
      : TOOL_DRAFTS[tool]?.(placement(canvas, placementKind))
  return draft ? withPreset(draft, state, canvas) : null
}

/** 객체에서 남길 속성만 고른다. */
export function pickPreset(object: PlanObject): Preset {
  const values = object as unknown as Preset
  const keys = object.type === 'callout' ? [...KEYS, ...CALLOUT_KEYS] : KEYS
  const preset = Object.fromEntries(
    keys.filter((key) => values[key] !== undefined).map((key) => [
      key,
      values[key],
    ]),
  )
  // 발자국 마커의 배율은 크기에서 구한다. 기본 크기면 남기지 않는다.
  if (object.type === 'marker' && object.kind === 'footprint') {
    const percent = footprintScale(object)
    if (percent !== 100) preset.footScale = percent
  }
  // 종류의 기본 폭은 남기지 않는다. 남기면 다른 종류에도 그 폭이 씌워진다.
  if (
    object.type === 'door' &&
    DOOR_KINDS.some(
      (k) => k.kind === object.kind && k.width === object.doorWidth,
    )
  ) {
    delete preset.doorWidth
  }
  // 창문 폭도 종류의 기본 폭이 아닐 때만 남긴다.
  if (object.type === 'window') {
    const length = windowLength(object)
    if (!WINDOW_KINDS.some((k) => k.width === length)) {
      preset.windowWidth = length
    }
  }
  return preset
}
