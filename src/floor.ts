/**
 * 바닥 무늬의 줄눈. 무늬는 영역의 왼쪽 위(0, 0)에서 시작하는 선 목록이며,
 * 그리는 쪽이 영역 모양으로 잘라 쓴다.
 */
import { hexToRgb, parseHex, rgbToHex } from './colors'
import { libraryItem } from './library'
import { symbolParts } from './symbols'
import { COLORS } from './theme'
import type { FloorPattern, FloorScale, PlanObject } from './types'

export const FLOOR_PATTERNS: { value: FloorPattern; name: string }[] = [
  { value: 'square', name: '정사각 타일' },
  { value: 'brick', name: '엇갈린 타일' },
  { value: 'diamond', name: '마름모 타일' },
  { value: 'wood', name: '나무 판자' },
]

export const FLOOR_SCALES: { value: FloorScale; name: string }[] = [
  { value: 0.5, name: '0.5칸' },
  { value: 1, name: '1칸' },
  { value: 2, name: '2칸' },
]

export const isFloorPattern = (value: unknown): value is FloorPattern =>
  FLOOR_PATTERNS.some((p) => p.value === value)

export const isFloorScale = (value: unknown): value is FloorScale =>
  FLOOR_SCALES.some((s) => s.value === value)

/** 줄눈 굵기(도면 px) */
export const GROUT_WIDTH = 1

/** 줄눈은 채우기 색보다 한 단계 진한 회색이다. 밝기를 이 비율로 낮춘다. */
const GROUT_DARKNESS = 0.8

/** 채우기 색에서 줄눈 색을 만든다. '#RRGGBB'가 아니면 기본 줄눈 색이다. */
export function groutColor(fill: string | undefined) {
  const hex = fill && parseHex(fill)
  if (!hex) return '#C4C4C4'
  const { r, g, b } = hexToRgb(hex)
  const dark = (v: number) => Math.round(v * GROUT_DARKNESS)
  return rgbToHex({ r: dark(r), g: dark(g), b: dark(b) })
}

/** 줄눈 색의 바탕이 되는 채우기 색. 고른 색이 없으면 base다. */
export const groutBase = (object: PlanObject, base: string | undefined) =>
  groutColor(object.fillColor ?? base ?? COLORS.fill)

/** 도면 원점에 맞춘 줄눈이 덮을 영역(도면 좌표) */
export interface FloorArea {
  x0: number
  y0: number
  x1: number
  y1: number
}

/** 0 이상으로 맞춘 나머지 */
const mod = (value: number, size: number) => ((value % size) + size) % size

/**
 * area를 덮는 줄눈. 한 줄이 [x1, y1, x2, y2]다. 줄눈은 영역마다 따로 시작하지
 * 않고 도면 원점(0, 0)에서 이어지므로 이웃한 영역의 줄눈이 서로 이어진다.
 * unit은 무늬 한 칸의 크기(도면 px)다.
 */
export function floorLines(
  pattern: FloorPattern,
  unit: number,
  { x0, y0, x1, y1 }: FloorArea,
): number[][] {
  const lines: number[][] = []
  const firstRow = Math.floor(y0 / unit)
  const lastRow = Math.ceil(y1 / unit)
  /** x0~x1 안에서 offset + k * step인 x들 */
  const stops = (step: number, offset: number) => {
    const out: number[] = []
    for (
      let x = x0 - mod(x0 - offset, step);
      x <= x1;
      x += step
    ) {
      out.push(x)
    }
    return out
  }
  const rowLines = () => {
    for (let r = firstRow; r <= lastRow; r++) lines.push([x0, r * unit, x1, r * unit])
  }
  /** 행마다 start(r)에서 시작해 step 간격으로 서는 이음새 */
  const joints = (step: number, start: (row: number) => number) => {
    for (let r = firstRow; r < lastRow; r++) {
      for (const x of stops(step, start(r))) {
        lines.push([x, r * unit, x, (r + 1) * unit])
      }
    }
  }
  switch (pattern) {
    case 'square':
      for (const x of stops(unit, 0)) lines.push([x, y0, x, y1])
      rowLines()
      break
    case 'brick':
      // 벽돌 하나는 두 칸이고 행마다 한 칸씩 어긋난다.
      rowLines()
      joints(2 * unit, (r) => mod(r, 2) * unit)
      break
    case 'diamond': {
      // 45도 줄눈. 가로 간격이 한 칸이다.
      for (let c = Math.floor((x0 - y1) / unit) * unit; c <= x1 - y0; c += unit) {
        lines.push([c + y0, y0, c + y1, y1])
      }
      for (let c = Math.floor((x0 + y0) / unit) * unit; c <= x1 + y1; c += unit) {
        lines.push([c - y0, y0, c - y1, y1])
      }
      break
    }
    case 'wood':
      // 판자는 길이 세 칸, 폭 한 칸이고 행마다 한 칸씩 어긋난다.
      rowLines()
      joints(3 * unit, (r) => mod(r, 3) * unit)
      break
  }
  return lines
}

/** 바닥 무늬를 줄 수 있는 객체인지. 물건은 건물이 아닌 바닥 층 영역 물건이다. */
export function canHaveFloor(object: PlanObject): boolean {
  if (object.type === 'rect' || object.type === 'polygon') return true
  if (object.type !== 'furniture') return false
  const item = libraryItem(object.symbol)
  return (
    item.area &&
    item.category !== '건물 및 시설' &&
    symbolParts(object.symbol)[0]?.shape === 'rect'
  )
}
