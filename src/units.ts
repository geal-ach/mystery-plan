/**
 * 도면 크기와 축척. 축척은 격자 한 칸이 실제 몇 cm인지로 정하며, 없으면
 * 길이는 도면 단위 숫자 그대로 보인다.
 */
import type { Project, Size } from './types'

/** 격자 한 칸의 실제 길이(cm) 범위 */
export const CELL_CM_RANGE = { min: 1, max: 10000 }

/** 자주 쓰는 도면 크기. 이 밖의 크기는 가로·세로를 직접 적는다. */
export const CANVAS_PRESETS: { name: string; size: Size }[] = [
  { name: '800 × 600', size: { width: 800, height: 600 } },
  { name: '1200 × 900', size: { width: 1200, height: 900 } },
  { name: '1600 × 1200', size: { width: 1600, height: 1200 } },
  { name: '2400 × 1800', size: { width: 2400, height: 1800 } },
]

export const DEFAULT_CANVAS: Size = { width: 1200, height: 900 }

export const clampTo = (
  value: number,
  { min, max }: { min: number; max: number },
) => Math.round(Math.min(max, Math.max(min, value)))

/** 길이를 화면에 쓸 값. 축척이 없으면 도면 단위 숫자, 있으면 cm나 m다. */
export type Unit = Pick<Project, 'gridSize' | 'cellCm'>

export function lengthText(px: number, unit: Unit): string {
  if (unit.cellCm === undefined) return String(Math.round(px))
  const cm = (px / unit.gridSize) * unit.cellCm
  if (cm < 100) return `${Math.round(cm)}cm`
  return `${Number((cm / 100).toFixed(2))}m`
}
