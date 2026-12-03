/**
 * 색과 투명도. 색은 '#RRGGBB' 문자열, 투명도는 0~100(100이 불투명)이다.
 * 객체의 색 자리마다 색 값과 투명도 값을 따로 둔다.
 */
import { SIGHT_OPACITY } from './sight'
import type { PlanObject } from './types'

export type ColorSlot = 'stroke' | 'fill' | 'text' | 'background' | 'border'

/** 자리마다 색과 투명도를 담는 객체의 값 이름 */
const KEYS = {
  stroke: ['strokeColor', 'strokeOpacity'],
  fill: ['fillColor', 'fillOpacity'],
  text: ['color', 'colorOpacity'],
  background: ['background', 'backgroundOpacity'],
  border: ['borderColor', 'borderOpacity'],
} as const

export interface Paint {
  /** 없으면 그 자리의 기본색(배경·테두리는 없음)이다. */
  color: string | undefined
  opacity: number
}

/** 값이 없을 때의 투명도. 시야 범위의 채움만 옅다. */
const defaultOpacity = (object: PlanObject, slot: ColorSlot) =>
  object.type === 'sight' && slot === 'text' ? SIGHT_OPACITY : 100

export function readPaint(object: PlanObject, slot: ColorSlot): Paint {
  const [colorKey, opacityKey] = KEYS[slot]
  const values = object as unknown as Record<string, unknown>
  return {
    color: values[colorKey] as string | undefined,
    opacity:
      (values[opacityKey] as number | undefined) ??
      defaultOpacity(object, slot),
  }
}

/** 색과 투명도를 바꾼 객체. 기본 투명도는 값을 두지 않는다. */
export function withPaint(
  object: PlanObject,
  slot: ColorSlot,
  { color, opacity }: Paint,
): PlanObject {
  const [colorKey, opacityKey] = KEYS[slot]
  // 상자의 배경 투명도는 전부터 늘 저장하던 값이라 100도 남긴다.
  const keep =
    slot === 'background' || opacity !== defaultOpacity(object, slot)
  return {
    ...object,
    [colorKey]: color,
    [opacityKey]: keep ? opacity : undefined,
  }
}

export interface Rgb {
  r: number
  g: number
  b: number
}

/** h는 0~360, s와 v는 0~1 */
export interface Hsv {
  h: number
  s: number
  v: number
}

/** '#RRGGBB'나 'RRGGBB'를 대문자 '#RRGGBB'로. 그 밖의 글은 null이다. */
export function parseHex(text: string): string | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(text.trim())
  return match ? `#${match[1].toUpperCase()}` : null
}

export function hexToRgb(hex: string): Rgb {
  const value = parseInt((parseHex(hex) ?? '#000000').slice(1), 16)
  return { r: value >> 16, g: (value >> 8) & 255, b: value & 255 }
}

export const rgbToHex = ({ r, g, b }: Rgb) =>
  `#${[r, g, b]
    .map((part) => Math.round(part).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`

/** 회색과 검정은 색상이 정해지지 않으므로 hue를 그대로 둔다. */
export function hexToHsv(hex: string, hue = 0): Hsv {
  const { r, g, b } = hexToRgb(hex)
  const max = Math.max(r, g, b)
  const range = max - Math.min(r, g, b)
  let h = hue
  if (range) {
    const sector =
      max === r
        ? (g - b) / range
        : max === g
          ? (b - r) / range + 2
          : (r - g) / range + 4
    h = (sector * 60 + 360) % 360
  }
  return { h, s: max ? range / max : 0, v: max / 255 }
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const channel = (n: number) => {
    const k = (n + h / 60) % 6
    return 255 * v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1)))
  }
  return rgbToHex({ r: channel(5), g: channel(3), b: channel(1) })
}

/**
 * 그릴 때 쓰는 색. 불투명하면 값 그대로이고, 아니면 rgba다.
 * '#RRGGBB'가 아닌 값(손으로 고친 파일)은 그대로 둔다.
 */
export function paintColor(color: string, opacity: number | undefined) {
  if (opacity === undefined || opacity >= 100 || !parseHex(color)) return color
  const { r, g, b } = hexToRgb(color)
  return `rgba(${r}, ${g}, ${b}, ${opacity / 100})`
}

/**
 * 색 바탕 위에서 읽히는 글자 색. 어둡고 진한 바탕에만 흰색을 쓴다. 바탕이
 * 옅으면 흰 도면이 비치므로 검정이다.
 */
export function readableOn(color: string, opacity: number | undefined) {
  const { r, g, b } = hexToRgb(color)
  const dark = 0.299 * r + 0.587 * g + 0.114 * b < 140
  return dark && (opacity ?? 100) >= 50 ? '#FFFFFF' : '#000000'
}

export interface RecentColor {
  color: string
  opacity: number
}

/** 최근 사용 색은 도면 파일이 아니라 브라우저에 둔다. */
const RECENT_KEY = 'mystery-plan:recent-colors'
export const MAX_RECENT = 12

export function loadRecentColors(): RecentColor[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    if (!Array.isArray(list)) return []
    return list
      .filter(
        (item): item is RecentColor =>
          typeof item?.color === 'string' &&
          parseHex(item.color) !== null &&
          typeof item.opacity === 'number' &&
          item.opacity >= 0 &&
          item.opacity <= 100,
      )
      .slice(0, MAX_RECENT)
  } catch {
    return []
  }
}

/** 맨 앞에 더한다. 같은 색과 투명도가 있으면 앞으로 당긴다. */
export function addRecentColor({ color, opacity }: RecentColor) {
  const hex = parseHex(color)
  if (!hex) return
  const next = [
    { color: hex, opacity },
    ...loadRecentColors().filter(
      (item) => parseHex(item.color) !== hex || item.opacity !== opacity,
    ),
  ].slice(0, MAX_RECENT)
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  } catch {
    // 저장하지 못해도 색 적용에는 지장이 없다.
  }
}
