/**
 * PNG 내보내기 테마. 옮겨 담은 그림의 색만 바꾸며 화면과 저장 데이터는 두고,
 * 모양·위치·투명도는 그대로다. 모노크롬은 원본 색 그대로 내보낸다.
 */
import Konva from 'konva'
import { COLORS } from './theme'

export type ExportTheme = 'mono' | 'blueprint' | 'dark'

export const EXPORT_THEMES: { theme: ExportTheme; name: string }[] = [
  { theme: 'mono', name: '모노크롬' },
  { theme: 'blueprint', name: '클래식 블루프린트' },
  { theme: 'dark', name: '다크 테크니컬' },
]

type Rgb = [number, number, number]

const brightness = ([r, g, b]: Rgb) => 0.299 * r + 0.587 * g + 0.114 * b

/** 흰색은 바탕, 검정은 선 색이 되는 한 색 계조 */
const ramp =
  (paper: Rgb, ink: Rgb) =>
  (color: Rgb): Rgb => {
    const t = 1 - brightness(color) / 255
    return paper.map((p, i) => Math.round(p + (ink[i] - p) * t)) as Rgb
  }

function toHsl([r, g, b]: Rgb) {
  const max = Math.max(r, g, b) / 255
  const min = Math.min(r, g, b) / 255
  const d = max - min
  const l = (max + min) / 2
  if (!d) return { h: 0, s: 0, l }
  const [x, y, z] = [r / 255, g / 255, b / 255]
  const h =
    max === x
      ? ((y - z) / d + 6) % 6
      : max === y
        ? (z - x) / d + 2
        : (x - y) / d + 4
  return { h: h / 6, s: d / (1 - Math.abs(2 * l - 1)), l }
}

function fromHsl(h: number, s: number, l: number): Rgb {
  const channel = (n: number) => {
    const k = (n + h * 12) % 12
    const a = s * Math.min(l, 1 - l)
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
  }
  return [channel(0), channel(8), channel(4)]
}

const DARK_PAPER: Rgb = [0x1e, 0x21, 0x24]
const darkRamp = ramp(DARK_PAPER, [0xe6, 0xe8, 0xeb])

/**
 * 무채색은 계조로 옮기고, 색이 있으면 색상을 지키며 어두운 바탕에서 보이는
 * 밝기로 옮긴다. 옅은 색은 어두운 색이 된다.
 */
function darkColor(color: Rgb): Rgb {
  const { h, s, l } = toHsl(color)
  if (s < 0.15) return darkRamp(color)
  return fromHsl(h, s * 0.85, l > 0.75 ? 0.22 : Math.min(0.72, Math.max(0.55, l)))
}

/** 색을 바꾸는 테마의 바탕색과 변환 규칙. 모노크롬은 없다. */
const RULES: Partial<
  Record<ExportTheme, { paper: Rgb; map: (color: Rgb) => Rgb }>
> = {
  blueprint: {
    paper: [0x12, 0x42, 0x7a],
    map: ramp([0x12, 0x42, 0x7a], [0xff, 0xff, 0xff]),
  },
  dark: { paper: DARK_PAPER, map: darkColor },
}

export const themePaper = (theme: ExportTheme) => {
  const rule = RULES[theme]
  return rule ? `rgb(${rule.paper.join(',')})` : COLORS.background
}

/** 색 표기를 맞추는 데만 쓰는 그림판 */
let probe: CanvasRenderingContext2D | undefined

/** #RRGGBB, rgb(), 색 이름을 [r, g, b, 투명도]로 읽는다. */
function parse(color: string): [Rgb, number] {
  const context = (probe ??= document.createElement('canvas').getContext('2d')!)
  context.fillStyle = color
  const value = String(context.fillStyle)
  if (value.startsWith('#')) {
    const at = (i: number) => parseInt(value.slice(i, i + 2), 16)
    return [[at(1), at(3), at(5)], 1]
  }
  const [r, g, b, a = 1] = value.match(/[\d.]+/g)!.map(Number)
  return [[r, g, b], a]
}

export function themeColor(theme: ExportTheme, color: string) {
  const rule = RULES[theme]
  if (!rule) return color
  const [rgb, alpha] = parse(color)
  // 누르기만 받는 투명한 칠은 그대로 둔다.
  return alpha ? `rgba(${rule.map(rgb).join(',')},${alpha})` : color
}

function paint(theme: ExportTheme, node: Konva.Node) {
  for (const key of ['fill', 'stroke']) {
    const color: unknown = node.getAttr(key)
    if (typeof color === 'string' && color) {
      node.setAttr(key, themeColor(theme, color))
    }
  }
  if (node instanceof Konva.Container) {
    for (const child of node.getChildren()) paint(theme, child)
  }
}

/** 색 바탕에 바로 적은 증거 번호는 바뀐 바탕에서 읽히는 색으로 고른다. */
function readableNumber(node: Konva.Node) {
  if (!(node instanceof Konva.Container)) return
  const number = node.findOne<Konva.Text>('.marker-number')
  const face = node.findOne<Konva.Rect>('.marker-body')
  // 시신의 번호는 따로 둔 흰 원 위에 있어 함께 바뀐다.
  if (!number || !face || node.findOne('.marker-badge')) return
  const [rgb, alpha] = parse(String(face.fill()))
  // 바탕이 옅으면 도면이 비치므로 선 색 그대로 둔다.
  if (alpha < 0.5) return
  number.fill(brightness(rgb) < 140 ? '#FFFFFF' : '#111111')
}

/** 내보내려고 옮겨 담은 도형에 테마 색을 입힌다. */
export function applyTheme(theme: ExportTheme, node: Konva.Node) {
  if (!RULES[theme]) return
  paint(theme, node)
  readableNumber(node)
}
