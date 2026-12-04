/**
 * 놓기 전에 미리 정하는 속성. 속성 단은 견본 객체를 편집하고, 그 가운데 속성
 * 값만 도구·물건별로 남긴다. 세션 동안만 두며 저장하지 않는다.
 */
import { libraryItem, type LibraryItemId } from './library'
import {
  createDimension,
  createFootpath,
  createFurniture,
  createPolygon,
  createRoute,
  createSight,
  createText,
  createWalkway,
  createWall,
} from './objects'
import type { Placement, PlanObject, Size, Tool } from './types'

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
  'bandWidth',
  'startEnd',
  'finishEnd',
  'style',
  'stepGap',
  'startFoot',
  'lineStyle',
  'arrows',
  'angle',
  'distance',
  'mode',
  'fontSize',
  'showArrows',
  'showExtension',
  'font',
  'bold',
  'italic',
  'underline',
  'align',
] as const

export type Preset = Record<string, unknown>
export type Presets = Record<string, Preset>

interface Choice {
  tool: Tool
  libraryItemId: LibraryItemId | null
}

const ORIGIN = { x: 0, y: 0 }
const RIGHT = { x: 100, y: 0 }

const TOOL_DRAFTS: Partial<Record<Tool, () => PlanObject | null>> = {
  wall: () => createWall(ORIGIN, RIGHT, PRESET_ID),
  polygon: () => {
    const polygon = createPolygon([ORIGIN, RIGHT, { x: 0, y: 100 }])
    return polygon && { ...polygon, id: PRESET_ID }
  },
  walkway: () => createWalkway([ORIGIN, RIGHT], PRESET_ID),
  footpath: () => createFootpath([ORIGIN, RIGHT], PRESET_ID),
  route: () => createRoute([ORIGIN, RIGHT], PRESET_ID),
  sight: () => createSight(ORIGIN, { sightDirection: 0 } as Placement, PRESET_ID),
  dimension: () => createDimension(ORIGIN, RIGHT, 0, PRESET_ID),
  text: () => createText(ORIGIN, PRESET_ID),
}

/** 속성을 미리 정할 수 있는 도구나 물건의 키. 아니면 null이다. */
export function presetKey({ tool, libraryItemId }: Choice): string | null {
  if (tool === 'object') return libraryItemId && `object:${libraryItemId}`
  return tool in TOOL_DRAFTS ? tool : null
}

/** 미리 정한 값을 입힌 객체 */
export function withPreset<T extends PlanObject>(
  object: T,
  state: Choice & { presets: Presets },
): T {
  const key = presetKey(state)
  const preset = key ? state.presets[key] : undefined
  return preset ? { ...object, ...preset } : object
}

/** 속성 단에 보여 줄 견본 객체 */
export function presetDraft(
  state: Choice & { presets: Presets },
  canvas: Size,
): PlanObject | null {
  const { tool, libraryItemId } = state
  const draft =
    tool === 'object'
      ? libraryItemId &&
        createFurniture(
          libraryItem(libraryItemId),
          ORIGIN,
          { direction: 0, flipped: false, step: null, canvas } as Placement,
          PRESET_ID,
        )
      : TOOL_DRAFTS[tool]?.()
  return draft ? withPreset(draft, state) : null
}

/** 객체에서 남길 속성만 고른다. */
export function pickPreset(object: PlanObject): Preset {
  const values = object as unknown as Preset
  return Object.fromEntries(
    KEYS.filter((key) => values[key] !== undefined).map((key) => [
      key,
      values[key],
    ]),
  )
}
