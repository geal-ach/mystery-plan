/**
 * 글자 객체의 글꼴, 기본값, 크기와 줄바꿈 계산. 자유 글자는 너비와 높이를
 * 갖지 않고, 필요할 때마다 내용과 글자 설정에서 계산한다.
 */
import { useSyncExternalStore } from 'react'
import type {
  Size,
  TextAlign,
  TextBoxObject,
  TextFont,
  TextObject,
  VerticalAlign,
} from './types'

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
export const VERTICAL_ALIGNS: VerticalAlign[] = ['top', 'middle', 'bottom']

/** 남는 자리 가운데 글 앞에 두는 비율 */
export const ALIGN_FACTOR = { left: 0, center: 0.5, right: 1 }
const VERTICAL_FACTOR = { top: 0, middle: 0.5, bottom: 1 }

/** 글자 상자의 돌리기 전 최소 크기 */
export const TEXT_BOX_MIN: Size = { width: 80, height: 40 }
/** 파일에 크기가 없는 상자에 주는 돌리기 전 크기 */
export const TEXT_BOX_DEFAULT: Size = { width: 200, height: 80 }
export const PADDING_RANGE = { min: 0, max: 40 }
export const DEFAULT_PADDING = 8
export const OPACITY_RANGE = { min: 0, max: 100 }
export const BORDER_WIDTH_RANGE = { min: 1, max: 10 }
export const DEFAULT_BORDER_WIDTH = 2

/** 90도와 270도에서는 가로와 세로가 바뀐다. */
export const turnSize = ({ width, height }: Size, rotation: number): Size =>
  rotation % 180 === 90
    ? { width: height, height: width }
    : { width, height }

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

/** 계산한 크기와 줄바꿈. 글꼴이 새로 실리면 비운다. */
const cache = new Map<string, Size>()
const wrapCache = new Map<string, string>()
const MAX_CACHE = 500
let context: CanvasRenderingContext2D | null = null

function measurer(font: string) {
  context ??= document.createElement('canvas').getContext('2d')!
  context.font = font
  return (line: string) => context!.measureText(line).width
}

function remember<T>(map: Map<string, T>, key: string, value: T): T {
  if (map.size >= MAX_CACHE) map.clear()
  map.set(key, value)
  return value
}

/**
 * 돌리기 전의 글자 영역. 회전과 저장이 어긋나지 않게 정수로 올린다.
 * 줄은 content의 줄바꿈에서만 나뉜다.
 */
export function textSize(text: FontStyle & { content: string }): Size {
  const font = fontOf(text)
  const key = `${font}\n${text.content}`
  const known = cache.get(key)
  if (known) return known
  const lines = text.content.split('\n')
  return remember(cache, key, {
    width: Math.ceil(Math.max(...lines.map(measurer(font)))),
    height: Math.ceil(lines.length * text.fontSize * LINE_HEIGHT),
  })
}

/**
 * 한 문단을 maxWidth에 맞춰 나눈다. 빈칸과 붙임표 뒤에서 나누고, 한 낱말이
 * 폭보다 길면 글자 단위로 나눈다. 폭이 아무리 좁아도 한 줄에 한 글자는 둔다.
 * 입력 칸의 CSS(keep-all, anywhere)와 같은 규칙이다.
 */
function wrapParagraph(
  paragraph: string,
  maxWidth: number,
  measure: (line: string) => number,
): string[] {
  const lines: string[] = []
  let line = ''
  const breakLine = () => {
    lines.push(line.trimEnd())
    line = ''
  }
  for (const token of paragraph.match(/\s+|[^\s-]*-|[^\s-]+/g) ?? []) {
    // 줄 끝의 빈칸은 폭을 넘어도 줄을 넘기지 않는다.
    if (!token.trim() || measure(line + token) <= maxWidth) {
      line += token
      continue
    }
    if (line) breakLine()
    if (measure(token) <= maxWidth) {
      line = token
      continue
    }
    for (const char of token) {
      if (line && measure(line + char) > maxWidth) breakLine()
      line += char
    }
  }
  breakLine()
  return lines
}

/** 폭에 맞춰 줄바꿈을 넣은 내용 */
function wrapContent(
  text: FontStyle & { content: string },
  maxWidth: number,
): string {
  const font = fontOf(text)
  const key = `${font}\n${maxWidth}\n${text.content}`
  const known = wrapCache.get(key)
  if (known !== undefined) return known
  const measure = measurer(font)
  const wrapped = text.content
    .split('\n')
    .flatMap((paragraph) => wrapParagraph(paragraph, maxWidth, measure))
  return remember(wrapCache, key, wrapped.join('\n'))
}

/**
 * 글자 상자 안의 글 배치. 좌표는 돌리기 전 상자의 왼쪽 위가 기준이다.
 * 글이 상자보다 높으면 세로 정렬과 관계없이 위에서 시작해 아래로 넘친다.
 */
export function textBoxLayout(box: TextBoxObject) {
  const { width, height } = turnSize(box, box.rotation)
  const innerWidth = Math.max(0, width - box.padding * 2)
  const content = box.wrap ? wrapContent(box, innerWidth) : box.content
  const text = textSize({ ...box, content })
  const spare = Math.max(0, height - box.padding * 2 - text.height)
  return {
    width,
    height,
    innerWidth,
    /** 그릴 줄바꿈이 들어간 내용 */
    content,
    textWidth: text.width,
    textHeight: text.height,
    textX: box.padding + (innerWidth - text.width) * ALIGN_FACTOR[box.align],
    textY: box.padding + spare * VERTICAL_FACTOR[box.verticalAlign],
  }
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
  wrapCache.clear()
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
