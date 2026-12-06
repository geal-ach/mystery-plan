/**
 * 사용자 설정. 바꾸는 즉시 적용하고 이 브라우저에 저장해 다음에도 유지한다.
 * 도면에는 담기지 않는다. 새 도면을 만들 때와 내보내기 창이 처음 값으로 읽는다.
 */
import { create } from 'zustand'
import { EXPORT_THEMES, type ExportTheme } from './exportThemes'
import { CANVAS_RANGE } from './files'
import type { Size, SnapMode } from './types'
import { DEFAULT_CANVAS } from './units'

const KEY = 'mystery-plan:settings'

export interface Settings {
  /** 새 도면의 기본 크기 */
  canvas: Size
  /** 새 도면의 격자 표시 */
  grid: boolean
  /** 새 도면의 격자 스냅 */
  snap: SnapMode
  /** PNG 내보내기 창에서 처음 고르는 테마 */
  exportTheme: ExportTheme
}

export const DEFAULT_SETTINGS: Settings = {
  canvas: DEFAULT_CANVAS,
  grid: true,
  snap: 'full',
  exportTheme: 'mono',
}

const SNAPS: SnapMode[] = ['full', 'half', 'quarter', 'off']

const inRange = (n: unknown): n is number =>
  typeof n === 'number' &&
  Number.isInteger(n) &&
  n >= CANVAS_RANGE.min &&
  n <= CANVAS_RANGE.max

/** 저장된 값을 읽는다. 없거나 잘못된 값은 항목마다 기본값으로 둔다. */
function load(): Settings {
  let raw: Record<string, unknown> = {}
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    if (parsed && typeof parsed === 'object') raw = parsed as typeof raw
  } catch {
    // 저장소를 읽을 수 없으면 기본값으로 쓴다.
  }
  const size = raw.canvas as Partial<Size> | undefined
  return {
    canvas:
      inRange(size?.width) && inRange(size?.height)
        ? { width: size.width, height: size.height }
        : DEFAULT_SETTINGS.canvas,
    grid: typeof raw.grid === 'boolean' ? raw.grid : DEFAULT_SETTINGS.grid,
    snap: SNAPS.includes(raw.snap as SnapMode)
      ? (raw.snap as SnapMode)
      : DEFAULT_SETTINGS.snap,
    exportTheme: EXPORT_THEMES.some((t) => t.theme === raw.exportTheme)
      ? (raw.exportTheme as ExportTheme)
      : DEFAULT_SETTINGS.exportTheme,
  }
}

export const useSettings = create<Settings>(load)

/** 설정을 바꾼다. 바로 적용되고 저장된다. 저장소가 막혀 있어도 이번 방문에는 적용된다. */
export function changeSettings(patch: Partial<Settings>) {
  useSettings.setState(patch)
  try {
    localStorage.setItem(KEY, JSON.stringify(useSettings.getState()))
  } catch {
    // 저장하지 못해도 이번 방문의 설정은 유지한다.
  }
}
