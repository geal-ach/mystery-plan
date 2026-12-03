/**
 * 글자 객체의 글꼴, 기본값, 크기 계산. 글자 객체는 너비와 높이를 갖지 않고,
 * 필요할 때마다 내용과 글자 설정에서 계산한다.
 */
import { useSyncExternalStore } from 'react'
import type { Size, TextAlign, TextFont, TextObject } from './types'

/** 첫째가 기본이다. 글꼴 파일은 앱에 담겨 있다. */
export const TEXT_FONTS: { font: TextFont; name: string; family: string }[] = [
  { font: 'suit', name: 'SUIT', family: '"SUIT Variable", sans-serif' },
  {
    font: 'pretendard',
    name: 'Pretendard',
    family: '"Pretendard Variable", sans-serif',
  },
  {
    font: 'noto',
    name: 'Noto Sans KR',
    family: '"Noto Sans KR Variable", sans-serif',
  },
]

export const TEXT_ALIGNS: TextAlign[] = ['left', 'center', 'right']

export const FONT_SIZE_RANGE = { min: 10, max: 100 }
export const DEFAULT_FONT_SIZE = 20
/** 글자 객체 하나에 담는 글자 수 */
export const MAX_TEXT_LENGTH = 1000
/** 글자 크기에 대한 줄 높이의 비율 */
export const LINE_HEIGHT = 1.3

export const fontFamily = (font: TextFont) =>
  (TEXT_FONTS.find((f) => f.font === font) ?? TEXT_FONTS[0]).family

type FontStyle = Pick<TextObject, 'font' | 'fontSize' | 'bold' | 'italic'>

/** 캔버스와 글꼴 불러오기에 쓰는 CSS font 값 */
const fontOf = ({ font, fontSize, bold, italic }: FontStyle) =>
  `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${fontSize}px ${fontFamily(font)}`

/** 계산한 크기. 글꼴이 새로 실리면 비운다. */
const cache = new Map<string, Size>()
const MAX_CACHE = 500
let context: CanvasRenderingContext2D | null = null

/**
 * 돌리기 전의 글자 영역. 회전과 저장이 어긋나지 않게 정수로 올린다.
 * 줄은 입력한 줄바꿈에서만 나뉜다.
 */
export function textSize(text: FontStyle & { content: string }): Size {
  const font = fontOf(text)
  const key = `${font}\n${text.content}`
  const known = cache.get(key)
  if (known) return known
  context ??= document.createElement('canvas').getContext('2d')!
  context.font = font
  const lines = text.content.split('\n')
  const size = {
    width: Math.ceil(
      Math.max(...lines.map((line) => context!.measureText(line).width)),
    ),
    height: Math.ceil(lines.length * text.fontSize * LINE_HEIGHT),
  }
  if (cache.size >= MAX_CACHE) cache.clear()
  cache.set(key, size)
  return size
}

/** 이 글에 필요한 글꼴 조각을 불러온다. 실패해도 대체 글꼴로 그린다. */
export const loadTextFont = (text: FontStyle & { content: string }) =>
  document.fonts.load(fontOf(text), text.content).then(
    () => undefined,
    () => undefined,
  )

let version = 0
const listeners = new Set<() => void>()

// 늦게 실린 글꼴은 글자 폭이 다르므로 다시 재고 다시 그리게 알린다.
document.fonts.addEventListener('loadingdone', () => {
  cache.clear()
  version++
  listeners.forEach((listener) => listener())
})

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** 글꼴이 새로 실릴 때마다 바뀌는 값. 글자 영역을 쓰는 화면이 구독한다. */
export const useFontVersion = () => useSyncExternalStore(subscribe, () => version)
