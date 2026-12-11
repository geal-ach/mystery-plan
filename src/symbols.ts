/**
 * 라이브러리 기호의 탑뷰 설계도. 좌표는 방향 0일 때의 로컬 도면 px이다.
 * 캔버스와 라이브러리 썸네일이 같은 설계도를 그린다.
 */
import {
  cornerSofa,
  curlSofa,
  halfMoonSofa,
  type SofaBand,
  uSofa,
} from './curves'
import { type Leaf, LARGE_LEAVES, MEDIUM_LEAVES, SMALL_LEAVES } from './leaves'
import {
  type CodeItemId,
  type LibraryItemId,
  svgParts,
} from './library'
import { isSvgId } from './svgSymbols'
import { COLORS, DETAIL_WIDTH, OUTLINE_WIDTH } from './theme'

/** 선 색은 모두 같다. fill이 없으면 안쪽을 채우지 않는다. */
export type SymbolPart = {
  strokeWidth: number
  fill?: string
  /**
   * 채우기에서 이 면의 구실. trim은 손잡이·수도꼭지·바퀴처럼 작은 부품이라
   * 채우기 색을 받지 않는다. body는 회색이어도 몸체의 일부다.
   */
  role?: 'trim' | 'body'
  /** 건물에 처음부터 있는 능선. 지붕 형태를 고르면 숨긴다. */
  ridge?: boolean
  /** 펼침·당김·열림 범위를 나타내는 점선 */
  dashed?: boolean
  /** 점선의 간격을 촘촘하게(짧은 선용) */
  fine?: boolean
  /**
   * 점선을 더 짧고 촘촘하게(대시 2·간격 1.3 안팎). 선 길이에 맞춰 간격을 조금
   * 고쳐서 선의 양 끝이 모두 대시로 끝난다.
   */
  tight?: boolean
  /**
   * 점선을 길게(대시 6·간격 3.5 안팎). 선 길이에 맞춰 간격을 골라 양 끝이 대시로 끝난다.
   */
  long?: boolean
  /** 점선을 길게(대시 6·간격 3.5). 선 길이와 상관없이 간격이 늘 같다. */
  even?: boolean
  /** 점선의 [대시, 간격]을 직접 정한다. */
  dash?: [number, number]
  /** 구멍 뚫린 면을 짝홀 규칙으로 채운다(SVG fill-rule="evenodd"). */
  evenOdd?: boolean
  /**
   * 눈에 보이지 않는 클릭 영역. 점선뿐인 기호는 안쪽을 눌러도 골라지도록 이 면을 깐다.
   * 그려지지도, 라이브러리 썸네일에 나오지도, 채우기 색을 받지도 않는다.
   */
  hit?: boolean
  /**
   * 가로로 늘일 때 사각형이 하는 일. grow는 왼쪽을 두고 늘어난 만큼 길어지고,
   * center는 크기 그대로 가운데를 따라간다. 없으면 설계도와 함께 늘어난다.
   */
  scale?: 'grow' | 'center'
} & (
  | {
      shape: 'rect'
      x: number
      y: number
      width: number
      height: number
      radius?: number
    }
  /** round는 이어 그은 선분의 꺾이는 자리가 벌어지지 않게 끝을 둥글게 한다. */
  | {
      shape: 'line'
      points: [number, number, number, number]
      cap?: 'round'
    }
  /** 점을 차례로 이어 닫은 다각형. x, y를 번갈아 적는다. */
  | { shape: 'polygon'; points: number[] }
  /** 곡선 모양. d는 절대 좌표의 M, L, Q, C, Z만 쓴다. */
  | { shape: 'path'; d: string }
  /** x, y는 중심. 물건을 돌리거나 뒤집어도 글자는 바로 선다. */
  | { shape: 'text'; x: number; y: number; text: string; size: number }
  /** x, y는 중심 */
  | { shape: 'circle'; x: number; y: number; radius: number }
  /** x, y는 중심 */
  | {
      shape: 'ellipse'
      x: number
      y: number
      radiusX: number
      radiusY: number
    }
)

/** 바깥 윤곽 */
const body = { strokeWidth: OUTLINE_WIDTH, fill: COLORS.background }
/** 안쪽 세부선 */
const detail = { strokeWidth: DETAIL_WIDTH }
/** 테두리 없는 흰 면. fill을 바꾸면 그 색의 면이다. */
const white = { strokeWidth: 0, fill: COLORS.background }

const line = (x1: number, y1: number, x2: number, y2: number): SymbolPart => ({
  shape: 'line',
  points: [x1, y1, x2, y2],
  ...detail,
})

/** 물건 전체를 두르는 외곽 사각형 */
const outline = (
  width: number,
  height: number,
  radius?: number,
): SymbolPart => ({
  shape: 'rect',
  x: 0,
  y: 0,
  width,
  height,
  radius,
  ...body,
})

/** 윤곽선을 두른 사각형. 아래에 깔린 것을 가린다. */
const rect = (
  x: number,
  y: number,
  width: number,
  height: number,
): SymbolPart => ({ shape: 'rect', x, y, width, height, ...body })

/** 안쪽 사각형 */
const inner = (
  x: number,
  y: number,
  width: number,
  height: number,
  radius?: number,
): SymbolPart => ({
  shape: 'rect',
  x,
  y,
  width,
  height,
  radius,
  ...detail,
})

const pillow = (x: number) => inner(x, 26, 64, 36, 6)

/** 안을 채우지 않는 세부선 원. x, y는 중심 */
const ring = (x: number, y: number, radius: number): SymbolPart => ({
  shape: 'circle',
  x,
  y,
  radius,
  ...detail,
})

/** 선 색으로 채운 점. x, y는 중심 */
const dot = (x: number, y: number, radius: number): SymbolPart => ({
  ...ring(x, y, radius),
  fill: COLORS.line,
  role: 'trim',
})

/** 가로등의 지주. 작은 부품이라 채우기 색을 받지 않는다. */
const pole = (x: number, y: number): SymbolPart => ({
  ...dot(x, y, 4),
  strokeWidth: OUTLINE_WIDTH,
})

/** 가로등의 등기구. x는 왼쪽 끝이고 세로는 30 상자의 가운데다. */
const luminaire = (x: number): SymbolPart => ({
  shape: 'rect',
  x,
  y: 10,
  width: 12,
  height: 10,
  radius: 4,
  strokeWidth: OUTLINE_WIDTH,
  fill: COLORS.background,
})

/**
 * 신호등의 등 하나. x는 중심이다. 색은 기호의 것이라 채우기 색을 받지 않는다.
 */
const signalLight = (x: number, fill: string): SymbolPart => ({
  ...ring(x, 15, 3.5),
  fill,
  role: 'trim',
})

/** 가로등과 같은 지주와 팔 끝의 신호 상자. 상자가 채우기 색을 받는다. */
const signal = (...lights: SymbolPart[]): SymbolPart[] => [
  edge(9, 15, 18, 15),
  pole(5, 15),
  { shape: 'rect', x: 18, y: 9, width: 30, height: 12, radius: 3, ...body },
  ...lights,
]

/** 선 색으로 채운 작은 수도꼭지 */
const tap = (x: number, y: number): SymbolPart => dot(x, y, 2.5)

/** 바깥 윤곽 굵기의 선 */
const edge = (x1: number, y1: number, x2: number, y2: number): SymbolPart => ({
  ...line(x1, y1, x2, y2),
  strokeWidth: OUTLINE_WIDTH,
})

/** 식탁 세트의 의자 한 줄. 36×30 네모에 등받이 줄 하나 */
const chairRow = (xs: number[], y: number, top: boolean): SymbolPart[] =>
  xs.flatMap((x) => [
    inner(x, y, 36, 30),
    line(x, top ? y + 7 : y + 23, x + 36, top ? y + 7 : y + 23),
  ])

/** 경계 물건의 기둥 */
const post = (
  x: number,
  y: number,
  width: number,
  height: number,
  fill: string = COLORS.background,
): SymbolPart => ({ shape: 'rect', x, y, width, height, ...body, fill })

/** 카펫은 채움 색으로 다른 물건과 구분한다. */
const carpet = (width: number, height: number): SymbolPart[] => [
  { ...outline(width, height), fill: COLORS.fill },
  inner(8, 8, width - 16, height - 16), // 안쪽 테두리
]

/** 위에서 본 지붕. 양끝에서 inset만큼 들어온 가운데 능선을 긋는다. */
const roof = (width: number, height: number, inset: number): SymbolPart[] => [
  outline(width, height),
  { ...line(inset, height / 2, width - inset, height / 2), ridge: true },
]

/** 정자의 육각 꼭짓점. 위에서부터 시계 방향이다. */
const GAZEBO_CORNERS: [number, number][] = [
  [80, 4],
  [146, 42],
  [146, 118],
  [80, 156],
  [14, 118],
  [14, 42],
]

/** 바깥 윤곽 원. x, y는 중심 */
const disc = (x: number, y: number, radius: number): SymbolPart => ({
  shape: 'circle',
  x,
  y,
  radius,
  ...body,
})

/** 위에서 본 나무. 수관 가운데에서 가지가 뻗고 줄기를 점으로 찍는다. */
const tree = (
  center: number,
  crown: number,
  trunk: number,
  branches: [number, number][],
): SymbolPart[] => [
  disc(center, center, crown),
  ...branches.map(([x, y]) => line(center, center, x, y)),
  dot(center, center, trunk),
]

/** 풀 두 가닥. x, y는 왼쪽 가닥의 아래 끝 */
const tuft = (x: number, y: number): SymbolPart[] => [
  line(x, y, x + 4, y - 6),
  line(x + 6, y, x + 10, y - 6),
]

/** 선 색으로 채운 자동차 바퀴 */
const wheel = (x: number, y: number): SymbolPart => ({
  shape: 'rect',
  x,
  y,
  width: 20,
  height: 8,
  ...body,
  fill: COLORS.line,
  role: 'trim',
})

/** 윤곽선 없이 채움만 있는 면. 이어 붙여도 경계선이 생기지 않는다. */
const surface = (width: number, height: number): SymbolPart => ({
  ...outline(width, height),
  strokeWidth: 0,
  fill: COLORS.fill,
})

/** 휠체어 픽토그램의 선. 끝이 둥글어 꺾인 자리가 이어진다. */
const stroke = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  strokeWidth = 3,
): SymbolPart => ({
  shape: 'line',
  points: [x1, y1, x2, y2],
  cap: 'round',
  strokeWidth,
})

/** 앞이 트인 바퀴. 중심 (15,26), 반지름 12의 원호를 30°부터 290°까지 긋는다. */
const wheelArc = (): SymbolPart[] => {
  const at = (degrees: number): [number, number] => {
    const angle = (degrees * Math.PI) / 180
    return [15 + 12 * Math.cos(angle), 26 + 12 * Math.sin(angle)]
  }
  return Array.from({ length: 13 }, (_, i) =>
    stroke(...at(30 + i * 20), ...at(50 + i * 20), OUTLINE_WIDTH),
  )
}

/** 직각 소파. 등받이와 팔걸이는 두툼한 띠, 좌석은 seats칸이다. 등이 위 */
function boxSofa(width: number, seats: number): SymbolPart[] {
  const arm = 18
  const seat = (width - arm * 2) / seats
  return [
    outline(width, 80, 8),
    inner(arm, 3, width - arm * 2, 19, 4), // 등받이
    ...Array.from({ length: seats }, (_, i) =>
      inner(arm + i * seat, 22, seat, 55, 5),
    ),
    inner(3, 3, arm - 3, 74, 6), // 팔걸이
    inner(width - arm, 3, arm - 3, 74, 6),
  ]
}

/** 곡선 소파. 등이 곡선의 바깥쪽이다. */
function curvedSofa({ outline, back, dividers }: SofaBand): SymbolPart[] {
  return [
    { shape: 'path', d: outline, ...body },
    { shape: 'path', d: back, ...detail },
    ...dividers.map(
      (points): SymbolPart => ({
        shape: 'line',
        points,
        cap: 'round',
        ...detail,
      }),
    ),
  ]
}

/**
 * 위에서 본 화분. 동심원 테두리 안에 잎이 있고, 흰 잎이 뒤의 잎을 가린다.
 */
function pot(size: number, leaves: Leaf[], center: number): SymbolPart[] {
  const half = size / 2
  return [
    { shape: 'circle', x: half, y: half, radius: half - 1, ...body },
    ring(half, half, half - 5),
    ...leaves.flatMap(([outline, rib]): SymbolPart[] => [
      {
        shape: 'path',
        d: outline,
        strokeWidth: DETAIL_WIDTH,
        fill: COLORS.background,
      },
      { shape: 'path', d: rib, strokeWidth: 1 },
    ]),
    dot(half, half, center),
  ]
}

/** 60×40 세면대. 손잡이 둘 사이의 토수구가 세면볼 위로 뻗는다. */
function washbasin(basin: SymbolPart): SymbolPart[] {
  return [
    outline(60, 40, 2),
    basin,
    dot(21, 6, 2),
    dot(39, 6, 2),
    { ...inner(28, 3, 4, 13, 2), fill: COLORS.background, role: 'trim' },
  ]
}

/** 부품은 적힌 순서대로 겹쳐 그린다. */
/** 점선 범위. 안을 채우지 않는다. */
const reach = (
  x: number,
  y: number,
  width: number,
  height: number,
  radius?: number,
): SymbolPart => ({ ...inner(x, y, width, height, radius), dashed: true })

/** 점선 세부선 */
const dashedLine = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  fine?: boolean,
): SymbolPart => ({ ...line(x1, y1, x2, y2), dashed: true, fine })

/** 짧고 촘촘한 점선 세부선 */
const tightLine = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): SymbolPart => ({ ...line(x1, y1, x2, y2), dashed: true, tight: true })

/** 짧고 촘촘한 점선 곡선 */
const tightPath = (d: string): SymbolPart => ({
  shape: 'path',
  d,
  dashed: true,
  tight: true,
  ...detail,
})

/** 점선 다각형. x, y를 번갈아 적는다. */
const dashedPolygon = (points: number[]): SymbolPart => ({
  shape: 'polygon',
  points,
  dashed: true,
  ...detail,
})

/** 점선 원. x, y는 중심 */
const dashedRing = (x: number, y: number, radius: number): SymbolPart => ({
  ...ring(x, y, radius),
  dashed: true,
})

/** 조리대 본체. 실선 외곽의 흰 면이라 눌러서 고를 수 있다. x, y를 번갈아 적는다. */
const counter = (...points: number[]): SymbolPart => ({
  shape: 'polygon',
  points,
  ...body,
})

/** 조리대 본체 가운데를 따라 형태대로 흐르는 점선 한 줄. x, y를 번갈아 적는다. */
const centerline = (...points: number[]): SymbolPart => ({
  shape: 'path',
  d: points
    .map((v, i) => (i % 2 ? String(v) : `${i ? 'L' : 'M'} ${v}`))
    .join(' '),
  dashed: true,
  ...detail,
})

/** 보이지 않는 클릭 영역(사각형) */
const hitRect = (width: number, height: number): SymbolPart => ({
  shape: 'rect',
  x: 0,
  y: 0,
  width,
  height,
  strokeWidth: 0,
  hit: true,
})

/** 보이지 않는 클릭 영역(다각형) */
const hitPolygon = (points: number[]): SymbolPart => ({
  shape: 'polygon',
  points,
  strokeWidth: 0,
  hit: true,
})

/** 보이지 않는 클릭 영역(원). x, y는 중심 */
const hitCircle = (x: number, y: number, radius: number): SymbolPart => ({
  shape: 'circle',
  x,
  y,
  radius,
  strokeWidth: 0,
  hit: true,
})

/** 따로 놓인 부품의 외곽. 부품마다 채우기 색을 받는다. */
const piece = (
  x: number,
  y: number,
  width: number,
  height: number,
  radius?: number,
): SymbolPart => ({ ...inner(x, y, width, height, radius), ...body })

/** 옷걸이 봉과 얇은 수직선 옷걸이. y는 봉, half는 옷걸이 길이의 절반이다. */
const rail = (y: number, half: number): SymbolPart[] => [
  line(4, y, 116, y),
  ...Array.from({ length: 18 }, (_, i): SymbolPart => {
    const x = 9 + i * 6
    return { ...line(x, y - half, x, y + half), strokeWidth: 1 }
  }),
]

/** 가스 버너. 바깥 원, 안쪽 원, 중심점, 바깥 원을 살짝 뚫는 네 눈금 */
const burners = (centers: number[][]): SymbolPart[] =>
  centers.flatMap(([x, y]) => [
    ring(x, y, 9),
    ring(x, y, 4),
    dot(x, y, 1),
    line(x, y - 11, x, y - 7),
    line(x, y + 7, x, y + 11),
    line(x - 11, y, x - 7, y),
    line(x + 7, y, x + 11, y),
  ])

/** 인덕션 화구. 검게 채운 원 */
const ink = (x: number, y: number): SymbolPart => ({
  ...ring(x, y, 10),
  fill: COLORS.line,
  role: 'trim',
})

/** 점선으로 그리는 문 개폐 반경 */
const swing = (d: string): SymbolPart => ({
  shape: 'path',
  d,
  dashed: true,
  ...detail,
})

/** 폭 70인 몸체의 왼쪽 경첩 문 */
const LEFT_SWING_70 = 'M 0 70 L 0 140 C 38.7 140 70 108.7 70 70'

/** 거울의 반사 빗금. 아래 끝점(x, y)에서 오른쪽 위로 길이만큼 올라가는 가는 선 */
const reflection = (x: number, y: number, length: number): SymbolPart => ({
  ...line(x, y, x + length / Math.SQRT2, y - length / Math.SQRT2),
  strokeWidth: 1,
})

const BOOKCASE_CELL = 60
const BOOKCASE_DEPTH = 35
/** 붙박이 책장 개폐호의 폭 */
const BOOKCASE_ARC_WIDTH = 40
/** 폭 40, 깊이 35 사분 타원 호의 베지어 제어점 비율 */
const ARC_K = 0.5523

/**
 * 붙박이 책장. 칸 너비 60이고 깊이 35이며, 호까지 포함하면 깊이가 두 배다.
 * 칸 나뉨마다 두 줄 쌍의 세로 점선이 본체 뒤쪽 끝에서 앞면까지, 가운데 깊이에
 * 전체 폭의 가로 점선 한 줄이 지난다. 개폐호는 첫째와 마지막 나뉨에서 시작해
 * 양끝 쪽 바깥으로 열리고, 호의 바깥쪽 끝에 문짝 선이 선다. 점선은 모두 촘촘하다.
 */
function builtinBookcase(cells: number): SymbolPart[] {
  const width = cells * BOOKCASE_CELL
  const depth = BOOKCASE_DEPTH
  const splits = Array.from(
    { length: cells - 1 },
    (_, i) => (i + 1) * BOOKCASE_CELL,
  )
  const first = splits[0]
  const last = splits[splits.length - 1]
  const open = BOOKCASE_ARC_WIDTH
  const kw = ARC_K * open
  const kd = ARC_K * depth
  const end = depth * 2
  return [
    outline(width, depth),
    tightLine(0, depth / 2, width, depth / 2),
    ...splits.flatMap((x) => [
      tightLine(x - 2, 0, x - 2, depth),
      tightLine(x + 2, 0, x + 2, depth),
    ]),
    tightPath(
      `M ${first} ${depth} C ${first} ${depth + kd} ${first - open + kw} ${end} ${first - open} ${end}`,
    ),
    tightLine(first - open, depth, first - open, end),
    tightPath(
      `M ${last} ${depth} C ${last} ${depth + kd} ${last + open - kw} ${end} ${last + open} ${end}`,
    ),
    tightLine(last + open, depth, last + open, end),
  ]
}

/** 협탁의 1px 가는 선. dash를 주면 그 [대시, 간격]의 점선 */
const hair = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  dash?: [number, number],
): SymbolPart => ({
  shape: 'line',
  points: [x1, y1, x2, y2],
  strokeWidth: 1,
  ...(dash ? { dashed: true, dash } : {}),
})

/** 협탁의 1px 가는 직사각형. dash를 주면 점선 */
const hairRect = (
  x: number,
  y: number,
  width: number,
  height: number,
  options: { radius?: number; dash?: [number, number] } = {},
): SymbolPart => ({
  shape: 'rect',
  x,
  y,
  width,
  height,
  radius: options.radius,
  strokeWidth: 1,
  ...(options.dash ? { dashed: true, dash: options.dash } : {}),
})

/** 협탁의 1px 가는 원. x, y는 중심 */
const hairRing = (x: number, y: number, radius: number): SymbolPart => ({
  shape: 'circle',
  x,
  y,
  radius,
  strokeWidth: 1,
})

/** 직사각형 안을 45도(오른쪽 위로 올라가는) 가는 빗금으로 채운다. */
function hatch45(width: number, height: number, step: number): SymbolPart[] {
  const parts: SymbolPart[] = []
  for (let c = step; c < width + height; c += step) {
    const x1 = Math.max(0, c - height)
    const x2 = Math.min(width, c)
    parts.push(hair(x1, c - x1, x2, c - x2))
  }
  return parts
}

/** 서랍형 협탁(입면): 좌·우·위 프레임, 서랍 앞판, 손잡이 홈, 전체 폭의 바닥 받침 두 줄 */
const NIGHTSTAND_ELEVATION: SymbolPart[] = [
  { shape: 'rect', x: 0, y: 0, width: 65, height: 65, strokeWidth: 0, fill: COLORS.background },
  { shape: 'path', d: 'M 0 65 L 0 0 L 65 0 L 65 65', strokeWidth: OUTLINE_WIDTH },
  { shape: 'path', d: 'M 5 65 L 5 5 L 60 5 L 60 65', ...detail },
  hairRect(26, 5, 13, 4, { radius: 2 }),
  hair(5, 23, 60, 23, [3, 2]),
  line(5, 26, 60, 26),
  line(0, 62, 65, 62),
  line(0, 65, 65, 65),
]

/** 침대 베개. 반듯한 직사각형에 네 모서리만 살짝 둥글다. 흰 면이라 뒤의 선을 가린다. */
const bedPillow = (
  x: number,
  y: number,
  width: number,
  height: number,
): SymbolPart => ({
  shape: 'rect',
  x,
  y,
  width,
  height,
  radius: 3,
  strokeWidth: 1,
  fill: COLORS.background,
  role: 'trim',
})

/** 침대 이불·헤드보드의 1px 가는 선 */
const bedLine = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): SymbolPart => ({ shape: 'line', points: [x1, y1, x2, y2], strokeWidth: 1 })

/** 본체 위쪽 외곽선 위로 양옆 overhang만큼 돌출된 얇은 헤드보드 바 */
const headboardBar = (
  width: number,
  overhang: number,
): SymbolPart => ({
  shape: 'rect',
  x: 0,
  y: 0,
  width: width + 2 * overhang,
  height: 8,
  strokeWidth: 1,
  fill: COLORS.background,
  role: 'trim',
})

/**
 * 직사각형 영역 안을 45도·135도 대각선이 교차하는 다이아몬드 격자로 채운다.
 * 가로 간격 10, 연한 0.5px 선
 */
function diamondLattice(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): SymbolPart[] {
  const parts: SymbolPart[] = []
  const lattice = (x2: number, y2: number, x3: number, y3: number) =>
    parts.push({
      shape: 'line',
      points: [x2, y2, x3, y3],
      strokeWidth: 0.5,
    })
  for (let c = Math.floor((x0 - y1) / 10) * 10; c <= x1 - y0; c += 10) {
    const xs = Math.max(x0, y0 + c)
    const xe = Math.min(x1, y1 + c)
    if (xe > xs) lattice(xs, xs - c, xe, xe - c)
  }
  for (let c = Math.ceil((x0 + y0) / 10) * 10; c <= x1 + y1; c += 10) {
    const xs = Math.max(x0, c - y1)
    const xe = Math.min(x1, c - y0)
    if (xe > xs) lattice(xs, c - xs, xe, c - xe)
  }
  return parts
}

/** 침대 머리 쪽 베개 n개. 좌우 여백 margin, 사이 간격 gap */
const bedPillows = (
  ox: number,
  oy: number,
  width: number,
  count: number,
  top: number,
  height: number,
  margin: number,
  gap: number,
): SymbolPart[] => {
  const w = (width - 2 * margin - (count - 1) * gap) / count
  return Array.from({ length: count }, (_, i) =>
    bedPillow(ox + margin + i * (w + gap), oy + top, w, height),
  )
}

/**
 * 돌출 헤드보드 바가 있는 침대(더블·퀸·킹). 베개 아래에 나란한 수평선 2줄(y=56, 66)을
 * 긋고, 더블·퀸은 아래쪽 선 아래를 다이아몬드 격자로 채운다. 바 때문에 폭은
 * 양옆 overhang, 높이는 위로 2 늘어난다.
 */
function barBed(
  width: number,
  overhang: number,
  pillows: SymbolPart[],
  quilted: boolean,
): SymbolPart[] {
  const ox = overhang
  const oy = 2
  return [
    { shape: 'rect', x: ox, y: oy, width, height: 200, ...body },
    ...(quilted ? diamondLattice(ox + 1, oy + 66, ox + width - 1, oy + 199) : []),
    ...pillows,
    bedLine(ox, oy + 56, ox + width, oy + 56),
    bedLine(ox, oy + 66, ox + width, oy + 66),
    headboardBar(width, overhang),
  ]
}

/** 붙박이 옷장의 점선. 길이에 맞춰 간격을 고르는 긴 점선 */
const longLine = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): SymbolPart => ({ ...line(x1, y1, x2, y2), dashed: true, long: true })

const longPath = (d: string): SymbolPart => ({
  shape: 'path',
  d,
  dashed: true,
  long: true,
  ...detail,
})

/** ㄱ자 코너 붙박이장의 점선. 모두 같은 간격의 긴 점선 */
const evenLine = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): SymbolPart => ({ ...line(x1, y1, x2, y2), dashed: true, even: true })

const evenPath = (d: string): SymbolPart => ({
  shape: 'path',
  d,
  dashed: true,
  even: true,
  ...detail,
})

/** 얇은 선의 작은 원. 옷걸이 옆 표시 */
const smallRing = (x: number, y: number, radius = 3): SymbolPart => ({
  shape: 'circle',
  x,
  y,
  radius,
  strokeWidth: 1,
})

/** 얇은 선의 작은 네모. x, y는 중심 */
const smallBox = (x: number, y: number, size: number): SymbolPart => ({
  shape: 'rect',
  x: x - size / 2,
  y: y - size / 2,
  width: size,
  height: size,
  strokeWidth: 1,
})

/** 얇은 직사각형 문짝·슬라이딩 도어·옷봉. 흰 면이라 뒤의 점선을 가린다. */
const slab = (x: number, y: number, w: number, h: number): SymbolPart => ({
  shape: 'rect',
  x,
  y,
  width: w,
  height: h,
  strokeWidth: DETAIL_WIDTH,
  fill: COLORS.background,
  role: 'trim',
})

/**
 * 옷걸이 36×30 모양. 박스 안 좌표를 map으로 옮겨 그린다. 고리는 시계 반대 방향으로 휘어
 * 끝이 왼쪽 아래에서 열려 있고, 어깨는 목 (18,13)에서 곧게 기울어 끝만 둥글게
 * 아랫변 (6.5,26)-(29.5,26)으로 닫힌다.
 */
function hangerShape(
  map: (x: number, y: number) => [number, number],
  strokeWidth: number,
): SymbolPart[] {
  const p = (x: number, y: number) => {
    const [px, py] = map(x, y)
    return `${+px.toFixed(2)} ${+py.toFixed(2)}`
  }
  return [
    {
      shape: 'path',
      d: `M ${p(18, 13)} L ${p(18, 11.5)} C ${p(23.5, 10.5)} ${p(23, 2.5)} ${p(17, 2.5)} C ${p(11, 2.5)} ${p(10.5, 6)} ${p(12.5, 8)}`,
      strokeWidth,
    },
    {
      shape: 'path',
      d: `M ${p(18, 13)} L ${p(5.5, 23.2)} Q ${p(2.8, 26)} ${p(6.5, 26)} L ${p(29.5, 26)} Q ${p(33.2, 26)} ${p(30.5, 23.2)} Z`,
      strokeWidth,
    },
  ]
}

/** 옷장 안의 작은 옷걸이. 박스의 중심이 (cx, cy)에 온다. */
const smallHanger = (cx: number, cy: number, scale: number): SymbolPart[] =>
  hangerShape((x, y) => [cx + (x - 18) * scale, cy + (y - 14) * scale], 1)

/** 삼각형의 밑변이 가로 옷봉(y=lineY) 바로 위에 얹힌 옷걸이. 고리가 위(벽 쪽)를 본다. */
const hangerOnRod = (cx: number, lineY: number, scale: number): SymbolPart[] =>
  smallHanger(cx, lineY - 12 * scale, scale)

/** 고리가 왼쪽(벽 쪽)을 보게 90도 눕힌 옷걸이. 밑변이 세로 옷봉(x=baseX) 바로 왼쪽에 얹힌다. */
const hangerBesideRod = (
  baseX: number,
  cy: number,
  scale: number,
): SymbolPart[] => {
  const ox = baseX - 29 * scale
  const oy = cy - 15 * scale
  return hangerShape((x, y) => [ox + (y + 3) * scale, oy + (33 - x) * scale], 1)
}

/**
 * 문 하나의 개폐호. 닫힌 문의 자유단 (freeX, front)에서 경첩 hingeX까지 열리는
 * 긴 점선 호와, 경첩에서 선 열린 문짝의 점선
 */
const wardrobeDoor = (
  freeX: number,
  hingeX: number,
  front: number,
  depth: number,
): SymbolPart[] => {
  const width = Math.abs(freeX - hingeX)
  const dir = hingeX < freeX ? -1 : 1
  return [
    longPath(
      `M ${freeX} ${front} C ${freeX} ${front + ARC_K * depth} ${hingeX - dir * ARC_K * width} ${front + depth} ${hingeX} ${front + depth}`,
    ),
    longLine(hingeX, front, hingeX, front + depth),
  ]
}

/**
 * 여닫이형 붙박이장 240×60(문 열림까지 240×110). 세로 점선으로 세 칸을 나누고,
 * 첫 칸은 원·옷걸이·원, 가운데 칸은 네모 둘, 셋째 칸은 원·옷걸이·네모를 넣는다.
 * 앞면 가운데는 점선, 양옆은 실선 막대이고, 양끝에 문짝 실선이 서며 문 넷이 열린다.
 */
const SWING_WARDROBE: SymbolPart[] = [
  outline(240, 60),
  longLine(75, 0, 75, 60),
  longLine(165, 0, 165, 60),
  smallRing(17, 25),
  ...smallHanger(38, 25, 0.8),
  smallRing(59, 25),
  smallBox(97, 25, 6),
  smallBox(143, 25, 6),
  smallRing(179, 25),
  ...smallHanger(200, 25, 0.8),
  smallBox(221, 25, 6),
  line(50, 55, 75, 55),
  line(50, 55, 50, 60),
  line(75, 55, 75, 60),
  longLine(75, 55, 165, 55),
  line(165, 55, 190, 55),
  line(165, 55, 165, 60),
  line(190, 55, 190, 60),
  wardrobeDoor(50, 0, 60, 50)[0],
  line(0, 55, 0, 110),
  ...wardrobeDoor(120, 75, 60, 37),
  ...wardrobeDoor(120, 165, 60, 37),
  wardrobeDoor(190, 240, 60, 50)[0],
  line(240, 55, 240, 110),
]

/**
 * 슬라이딩형 붙박이장 240×60. 맨 왼쪽 칸(x 0~80)의 앞면은 실선 없이 점선이고,
 * 세로 점선 쌍 둘로 세 칸을 나눈다. 옷봉은 두 칸에 걸친 직사각형이고, 앞면에는
 * 레일 점선과 도어 실선이 꺾여 이어진다.
 */
const SLIDING_WARDROBE: SymbolPart[] = [
  { shape: 'path', d: 'M 0 60 L 0 0 L 240 0 L 240 60 L 80 60', ...body },
  ...[80, 160].flatMap((x) => [
    longLine(x - 2, 7, x - 2, 60),
    longLine(x + 2, 7, x + 2, 60),
  ]),
  longLine(0, 4, 240, 4),
  slab(88, 22, 148, 4),
  longPath('M 0 51 L 170 51 L 170 56'),
  line(162, 51, 170, 51),
  longLine(0, 60, 80, 60),
  { shape: 'path', d: 'M 240 56 L 72 56 L 72 60', ...detail },
]

/**
 * ㄱ자 코너 붙박이장 300×180. 깊이 60이고 모든 칸이 60×60이다.
 * 코너 1칸, 세로 날개 2칸, 가로 날개 4칸. 벽에 닿는 면과 양 끝은 굵은 실선,
 * 칸 경계·옷봉·문 궤적은 모두 같은 간격의 점선이다. 옷봉 위에 얹힌 옷걸이는
 * 세로 날개 둘과 가로 날개 왼쪽 둘에만 있다. 세로 날개와 가로 날개 오른쪽 둘은
 * 여닫이, 가로 날개 왼쪽 둘은 슬라이딩 도어다.
 */
const CORNER_WARDROBE: SymbolPart[] = [
  {
    shape: 'polygon',
    points: [0, 0, 300, 0, 300, 60, 60, 60, 60, 180, 0, 180],
    strokeWidth: 0,
    fill: COLORS.background,
    role: 'body',
  },
  { shape: 'path', d: 'M 60 180 L 0 180 L 0 0 L 300 0 L 300 60', strokeWidth: OUTLINE_WIDTH },
  { shape: 'path', d: 'M 60 180 L 60 60 L 300 60', ...detail },
  ...[60, 120, 180, 240].map((x) => evenLine(x, 0, x, 60)),
  evenLine(0, 60, 60, 60),
  evenLine(0, 120, 60, 120),
  evenPath('M 180 30 L 30 30 L 30 176'),
  ...[90, 150].flatMap((cy) => [
    ...hangerBesideRod(30, cy, 0.7),
    smallRing(36, cy),
  ]),
  ...[90, 150].flatMap((cx) => [
    ...hangerOnRod(cx, 30, 0.7),
    smallRing(cx, 36),
  ]),
  slab(60, 60, 60, 3),
  evenPath('M 120 60 C 120 93.1 93.1 120 60 120'),
  slab(60, 177, 60, 3),
  evenPath('M 120 180 C 120 146.9 93.1 120 60 120'),
  slab(60, 52, 70, 4),
  slab(110, 55.5, 70, 4),
  slab(180, 60, 3, 60),
  evenPath('M 240 60 C 240 93.1 213.1 120 180 120'),
  slab(297, 60, 3, 60),
  evenPath('M 240 60 C 240 93.1 266.9 120 300 120'),
]

/** 도면 기호의 글자. x, y는 중심 */
const label = (x: number, y: number, text: string): SymbolPart => ({
  shape: 'text',
  x,
  y,
  text,
  size: 13,
  strokeWidth: 0,
})

/** 120×60 옷장. 문짝이 아래이고, 앞의 점선은 여닫이문 두 짝의 개폐 반경이다. */
function swingWardrobe(label: string, inside: SymbolPart[]): SymbolPart[] {
  return [
    swing('M 0 60 L 0 120 C 33.1 120 60 93.1 60 60'),
    swing('M 120 60 L 120 120 C 86.9 120 60 93.1 60 60'),
    outline(120, 60),
    ...inside,
    { shape: 'text', x: 60, y: 102, text: label, size: 12, strokeWidth: 0 },
  ]
}

/** 신발장 기호의 굵은 외곽선(2.5)과 얇은 세부선(1) */
const SHOE_OUTLINE = 2.5
const SHOE_THIN = 1
/** 여닫이문이 열린 각도(도). 살짝만 열린 건축 도면 표기 */
const SHOE_DOOR_ANGLE = 27

const shoeBox = (x: number, y: number, w: number, h: number): SymbolPart => ({
  shape: 'rect',
  x,
  y,
  width: w,
  height: h,
  strokeWidth: SHOE_OUTLINE,
  fill: COLORS.background,
})

const shoeLine = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): SymbolPart => ({
  shape: 'line',
  points: [x1, y1, x2, y2],
  strokeWidth: SHOE_THIN,
})

const shoeDashed = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): SymbolPart => ({ ...shoeLine(x1, y1, x2, y2), dashed: true, long: true })

/** 칸 안의 X자 대각선 */
const shoeCross = (x: number, y: number, w: number, h: number): SymbolPart[] => [
  shoeLine(x, y, x + w, y + h),
  shoeLine(x, y + h, x + w, y),
]

/**
 * 여닫이문 한 짝. 경첩 (hx, hy), 닫힌 문의 자유단 (fx, fy), 열리는 쪽 단위벡터 (nx, ny).
 * 문짝은 실선, 문이 쓸고 가는 부채꼴 호는 점선이다. 호는 3차 곡선 하나로 근사한다.
 */
function shoeDoor(
  hx: number,
  hy: number,
  fx: number,
  fy: number,
  nx: number,
  ny: number,
  degrees = SHOE_DOOR_ANGLE,
): SymbolPart[] {
  const w = Math.hypot(fx - hx, fy - hy)
  const ux = (fx - hx) / w
  const uy = (fy - hy) / w
  const t = (degrees * Math.PI) / 180
  const ex = hx + w * (ux * Math.cos(t) + nx * Math.sin(t))
  const ey = hy + w * (uy * Math.cos(t) + ny * Math.sin(t))
  const k = (4 / 3) * Math.tan(t / 4) * w
  const c1x = fx + nx * k
  const c1y = fy + ny * k
  const c2x = ex - k * (-ux * Math.sin(t) + nx * Math.cos(t))
  const c2y = ey - k * (-uy * Math.sin(t) + ny * Math.cos(t))
  const n = (v: number) => +v.toFixed(2)
  return [
    shoeLine(hx, hy, n(ex), n(ey)),
    {
      shape: 'path',
      d: `M ${fx} ${fy} C ${n(c1x)} ${n(c1y)} ${n(c2x)} ${n(c2y)} ${n(ex)} ${n(ey)}`,
      strokeWidth: SHOE_THIN,
      dashed: true,
      long: true,
    },
  ]
}

/** 일자형 신발장 150×40. 세 칸 모두 X자, 양끝 칸에만 문이 달린다. */
const SHOE_STRAIGHT: SymbolPart[] = [
  shoeBox(0, 0, 150, 40),
  shoeLine(50, 0, 50, 40),
  shoeLine(100, 0, 100, 40),
  ...[0, 50, 100].flatMap((x) => shoeCross(x, 0, 50, 40)),
  ...shoeDoor(0, 40, 50, 40, 0, 1),
  ...shoeDoor(150, 40, 100, 40, 0, 1),
]

/** 하부 띄움형 150×40. 아랫변 밖으로 7 돌출된 점선 띠 위로 양문이 열린다. */
const SHOE_RAISED: SymbolPart[] = [
  shoeBox(0, 0, 150, 40),
  {
    shape: 'path',
    d: 'M 0 40 L 0 47 L 150 47 L 150 40',
    strokeWidth: SHOE_THIN,
    dashed: true,
    dash: [4, 2.5],
  },
  ...shoeDoor(0, 40, 75, 40, 0, 1, 22),
  ...shoeDoor(150, 40, 75, 40, 0, 1, 22),
]

/** 벤치형 192×45. 양쪽 40칸은 X자, 가운데 112는 벤치 좌판. 문은 바깥 끝이 경첩이다. */
const SHOE_BENCH: SymbolPart[] = [
  shoeBox(0, 0, 192, 45),
  shoeLine(40, 0, 40, 45),
  shoeLine(152, 0, 152, 45),
  ...shoeCross(0, 0, 40, 45),
  ...shoeCross(152, 0, 40, 45),
  { shape: 'rect', x: 46, y: 6, width: 100, height: 33, strokeWidth: SHOE_THIN },
  ...shoeDoor(0, 45, 40, 45, 0, 1),
  ...shoeDoor(192, 45, 152, 45, 0, 1),
]

/** ㄱ자형 코너 150×80, 다리 깊이 40. 코너 칸은 비고, 세로 1칸과 가로 3칸이 X자다. */
const SHOE_CORNER_CELL = 110 / 3
const SHOE_CORNER: SymbolPart[] = [
  {
    shape: 'polygon',
    points: [0, 0, 150, 0, 150, 40, 40, 40, 40, 80, 0, 80],
    strokeWidth: SHOE_OUTLINE,
    fill: COLORS.background,
  },
  shoeLine(40, 0, 40, 40),
  shoeLine(0, 40, 40, 40),
  ...shoeCross(0, 40, 40, 40),
  ...[0, 1, 2].flatMap((i) => {
    const x = +(40 + i * SHOE_CORNER_CELL).toFixed(2)
    return [
      ...(i > 0 ? [shoeLine(x, 0, x, 40)] : []),
      ...shoeCross(x, 0, SHOE_CORNER_CELL, 40),
    ]
  }),
  ...shoeDoor(40, 40, 40 + SHOE_CORNER_CELL, 40, 0, 1),
  ...shoeDoor(40 + 2 * SHOE_CORNER_CELL, 40, 40 + SHOE_CORNER_CELL, 40, 0, 1),
  ...shoeDoor(150, 40, 40 + 2 * SHOE_CORNER_CELL, 40, 0, 1),
  ...shoeDoor(40, 40, 40, 80, 1, 0),
]

/**
 * 팬트리 결합형 240×89. 왼쪽 팬트리 120×85는 위·좌·우 벽과 아래 양쪽 날개벽으로 둘러싸이고,
 * 안쪽에 ㄱ자 점선 선반이 있다. 입구에는 날개벽에 겹친 슬라이딩 도어 바가 있다.
 * 오른쪽은 깊이 40의 빈 신발장이고 양문이 열린다.
 */
const SHOE_PANTRY: SymbolPart[] = [
  {
    shape: 'polygon',
    points: [0, 0, 120, 0, 120, 85, 0, 85],
    strokeWidth: 0,
    fill: COLORS.background,
    role: 'body',
  },
  shoeBox(120, 0, 120, 40),
  {
    shape: 'path',
    d: 'M 25 85 L 0 85 L 0 0 L 120 0 L 120 85 L 85 85',
    strokeWidth: SHOE_OUTLINE,
  },
  shoeDashed(24, 30, 120, 30),
  shoeDashed(24, 0, 24, 85),
  {
    shape: 'rect',
    x: 65.5,
    y: 86,
    width: 50,
    height: 3,
    strokeWidth: 1.5,
    fill: COLORS.background,
    role: 'trim',
  },
  ...shoeDoor(120, 40, 180, 40, 0, 1),
  ...shoeDoor(240, 40, 180, 40, 0, 1),
]

/** 현관 중문 문고리 치수. 가로(문선)용은 보이는 크기를 세로(문짝)용과 맞추려고 따로 보정했다. */
const ENTRY_HANDLE_GAP = 3.5
const ENTRY_HANDLE_LENGTH = 10.5
const ENTRY_HANDLE_GAP_H = 3
const ENTRY_HANDLE_LENGTH_H = 9.5
/** 문 끝(또는 중간 기둥) 테두리 바깥선에서 문고리 부착점까지 */
const ENTRY_HANDLE_OFFSET = 9.5
/** 중간 기둥 끝 x. 왼쪽이 픽스창 구간이다. */
const ENTRY_FIX_END = 35

/**
 * 현관 중문. 윗변이 문틀 선이고 문은 아래로 열린다.
 * 양끝은 6×8 문틀 박스이고, 오른쪽 문틀이 경첩인 문짝(두께 4)이 90도로 열려 선다.
 * 문짝은 실선, 호는 1px 실선이다. 닫힌 문 자리는 수평 이중 실선이다.
 * fix는 왼쪽 35가 픽스창(문틀·중간 기둥 사이 이중 테두리와 가운데 유리선 2줄)이고,
 * mirror면 좌우를 뒤집는다. 문고리는 문짝 아래쪽 양면과 닫힌 문선 중간 기둥 옆 위·아래에 둔다.
 */
function entryDoor(
  width: number,
  fix: boolean,
  mirror: boolean,
): SymbolPart[] {
  // 윗변 위로 문선 문고리가 나오므로 문고리 쪽 여유를 위로 둔다.
  const oy = fix ? 4 : 0
  const n = (v: number) => +v.toFixed(2)
  const X = (x: number) => n(mirror ? width - x : x)
  const Y = (y: number) => n(y + oy)
  const box = (x: number, y: number, w: number, h: number): SymbolPart => ({
    shape: 'rect',
    x: Math.min(X(x), X(x + w)),
    y: Y(y),
    width: w,
    height: h,
    strokeWidth: 2,
    fill: COLORS.background,
  })
  const hline = (
    x1: number,
    x2: number,
    y: number,
    strokeWidth = 1,
  ): SymbolPart => ({
    shape: 'line',
    points: [X(x1), Y(y), X(x2), Y(y)],
    strokeWidth,
  })
  /** 문고리 1개. 부착점 (px, py)에서 바깥(-x)으로 gap, 이어 위(-y)로 length 꺾인다. rot 90이면 시계 방향으로 돈다. */
  const hook = (
    px: number,
    py: number,
    rot: 0 | 90,
    flip: boolean,
    gap: number,
    length: number,
  ): SymbolPart => {
    const pt = (lx: number, ly: number): string => {
      const fx = flip ? -lx : lx
      const [rx, ry] = rot === 90 ? [-ly, fx] : [fx, ly]
      return `${X(px + rx)} ${Y(py + ry)}`
    }
    return {
      shape: 'path',
      d: `M ${pt(0, 0)} L ${pt(-(gap - 1), 0)} Q ${pt(-gap, 0)} ${pt(-gap, -1)} L ${pt(-gap, -length)}`,
      strokeWidth: 1.2,
    }
  }

  const hinge = width - 6
  const doorStart = fix ? ENTRY_FIX_END : 6
  const leaf = hinge - doorStart
  const k = 0.5523 * leaf
  const parts: SymbolPart[] = [
    hitPolygon([0, oy, width, oy, width, oy + 8, 0, oy + 8]),
    box(0, 0, 6, 8),
    box(hinge, 0, 6, 8),
  ]
  if (fix) {
    parts.push(
      box(ENTRY_FIX_END - 6, 0, 6, 8),
      hline(6, ENTRY_FIX_END - 6, 0),
      hline(6, ENTRY_FIX_END - 6, 8),
      hline(6, ENTRY_FIX_END - 6, 3.3, 0.8),
      hline(6, ENTRY_FIX_END - 6, 4.7, 0.8),
    )
  }
  parts.push(
    hline(doorStart, hinge, 0),
    hline(doorStart, hinge, 5),
    box(hinge - 4, 0, 4, leaf),
    {
      shape: 'path',
      d: `M ${X(doorStart)} ${Y(0)} C ${X(doorStart)} ${Y(k)} ${X(hinge - k)} ${Y(leaf)} ${X(hinge)} ${Y(leaf)}`,
      strokeWidth: 1,
    },
  )
  // 문짝 문고리: 문짝 외곽선(2px) 바깥 표면에서 시작
  const ys = leaf + 1 - ENTRY_HANDLE_OFFSET
  parts.push(
    hook(hinge - 5, ys, 0, false, ENTRY_HANDLE_GAP, ENTRY_HANDLE_LENGTH),
    hook(hinge + 1, ys, 0, true, ENTRY_HANDLE_GAP, ENTRY_HANDLE_LENGTH),
  )
  if (fix) {
    // 닫힌 문선 문고리: 문선 외곽선(1px) 바깥 표면에서 시작
    const hx = ENTRY_FIX_END + 1 + ENTRY_HANDLE_OFFSET
    parts.push(
      hook(hx, -0.5, 90, false, ENTRY_HANDLE_GAP_H, ENTRY_HANDLE_LENGTH_H),
      hook(hx, 5.5, 90, true, ENTRY_HANDLE_GAP_H, ENTRY_HANDLE_LENGTH_H),
    )
  }
  return parts
}

/** 현관 디딤석·경사로 기호의 굵은 선(1.5)과 가는 선(1) */
const STEP_OUTLINE = 1.5
const STEP_THIN = 1

/**
 * 디딤석의 석재 점 무늬. 고정 시드로 흩뿌려서 열고 닫을 때마다 모양이 같다.
 * 점끼리 2.6 이상 떨어지고, 흐린 회색의 작은 점이다.
 */
function stoneDots(): SymbolPart[] {
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const points: [number, number][] = []
  for (let tries = 0; tries < 4000 && points.length < 55; tries++) {
    const x = 3 + rnd() * 84
    const y = 2.5 + rnd() * 7
    if (points.every(([px, py]) => Math.hypot(px - x, py - y) >= 2.6)) {
      points.push([x, y])
    }
  }
  return points.map(([x, y]) => ({
    shape: 'circle',
    x: +x.toFixed(2),
    y: +y.toFixed(2),
    radius: 0.3,
    strokeWidth: 0,
    fill: COLORS.subLine,
    role: 'trim',
  }))
}

/** 열린 선 화살표. 몸통 끝에 꺾쇠(>, <)가 붙는다. dir 1이면 →, -1이면 ←. */
const stepArrow = (x1: number, x2: number, y: number, dir: 1 | -1): SymbolPart => {
  const [tail, tip] = dir === 1 ? [x1, x2] : [x2, x1]
  const back = tip - dir * 2.5
  return {
    shape: 'path',
    d: `M ${tail} ${y} L ${tip} ${y} M ${back} ${y - 1.5} L ${tip} ${y} L ${back} ${y + 1.5}`,
    strokeWidth: STEP_THIN,
  }
}

/** 디딤석 90×12. 띠 안에 흩뿌린 작은 석재 점 */
const STEP_STONE: SymbolPart[] = [
  { shape: 'rect', x: 0, y: 0, width: 90, height: 12, strokeWidth: STEP_OUTLINE, fill: COLORS.background },
  ...stoneDots(),
]

/** 단차 표시 지름 8. 십자가 든 원에서 마주 보는 두 사분면을 검게 채운다. */
const STEP_LEVEL_MARK: SymbolPart[] = [
  hitCircle(4, 4, 4),
  // 왼쪽 위와 오른쪽 아래 사분면
  {
    shape: 'path',
    d: 'M 4 4 L 0 4 C 0 1.79 1.79 0 4 0 Z',
    strokeWidth: 0,
    fill: COLORS.line,
    role: 'trim',
  },
  {
    shape: 'path',
    d: 'M 4 4 L 8 4 C 8 6.21 6.21 8 4 8 Z',
    strokeWidth: 0,
    fill: COLORS.line,
    role: 'trim',
  },
  { shape: 'circle', x: 4, y: 4, radius: 4, strokeWidth: STEP_THIN },
  { shape: 'line', points: [0, 4, 8, 4], strokeWidth: 0.8 },
  { shape: 'line', points: [4, 0, 4, 8], strokeWidth: 0.8 },
]

/**
 * 경사로 90×30. 세로선 둘로 좌·중·우 세 칸을 나눈다. 양옆 칸에는 바깥 아래 꼭짓점에서
 * 위쪽 변으로 오르는 날개 대각선과, 가운데를 향하는 선 화살표 4개가 있다.
 * 가운데 칸에 SLOPE 1/12가 두 줄로 적힌다.
 */
const STEP_RAMP: SymbolPart[] = [
  { shape: 'rect', x: 0, y: 0, width: 90, height: 30, strokeWidth: STEP_OUTLINE, fill: COLORS.background },
  { shape: 'line', points: [20, 0, 20, 30], strokeWidth: STEP_OUTLINE },
  { shape: 'line', points: [70, 0, 70, 30], strokeWidth: STEP_OUTLINE },
  { shape: 'line', points: [0, 30, 9, 0], strokeWidth: STEP_THIN },
  { shape: 'line', points: [90, 30, 81, 0], strokeWidth: STEP_THIN },
  ...[6, 12, 18, 24].flatMap((y) => [
    stepArrow(10, 18, y, 1),
    stepArrow(72, 80, y, -1),
  ]),
  { shape: 'text', x: 45, y: 12, text: 'SLOPE', size: 5.5, strokeWidth: 0 },
  { shape: 'text', x: 45, y: 19.5, text: '1/12', size: 5.5, strokeWidth: 0 },
]

/**
 * 현관 중문 2차(슬라이딩·양개·폴딩) 공통 도구. (ox, oy)만큼 옮겨서 그린다.
 * 외곽선(문틀)은 1.5, 문짝·레일·호는 1 안팎이다.
 */
const mj = (ox: number, oy: number) => {
  const n = (v: number) => +v.toFixed(2)
  const rect = (
    x: number,
    y: number,
    w: number,
    h: number,
    strokeWidth: number,
    extra: Partial<SymbolPart> = {},
  ): SymbolPart =>
    ({
      shape: 'rect',
      x: n(x + ox),
      y: n(y + oy),
      width: w,
      height: h,
      strokeWidth,
      fill: COLORS.background,
      ...extra,
    }) as SymbolPart
  const line = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    strokeWidth: number,
    extra: Partial<SymbolPart> = {},
  ): SymbolPart =>
    ({
      shape: 'line',
      points: [n(x1 + ox), n(y1 + oy), n(x2 + ox), n(y2 + oy)],
      strokeWidth,
      ...extra,
    }) as SymbolPart
  /** 열린 선 화살표. x2 쪽이 머리 */
  const arrow = (x1: number, x2: number, y: number): SymbolPart => {
    const d = x2 > x1 ? 1 : -1
    const Y = y + oy
    return {
      shape: 'path',
      d: `M ${n(x1 + ox)} ${Y} L ${n(x2 + ox)} ${Y} M ${n(x2 - d * 3 + ox)} ${Y - 2} L ${n(x2 + ox)} ${Y} L ${n(x2 - d * 3 + ox)} ${Y + 2}`,
      strokeWidth: 1,
    }
  }
  /** 중심 (cx, cy), 반지름 r, a0도에서 a1도까지의 호(화면 좌표계 각도) */
  const arc = (
    cx: number,
    cy: number,
    r: number,
    a0: number,
    a1: number,
    strokeWidth = 1,
    extra: Partial<SymbolPart> = {},
  ): SymbolPart => {
    const rad = (a: number) => (a * Math.PI) / 180
    const dir = a1 > a0 ? 1 : -1
    const k = (4 / 3) * Math.tan(Math.abs(rad(a1 - a0)) / 4) * r
    const P = (a: number): [number, number] => [
      cx + r * Math.cos(rad(a)),
      cy + r * Math.sin(rad(a)),
    ]
    const [x0, y0] = P(a0)
    const [x1, y1] = P(a1)
    const c1: [number, number] = [
      x0 - dir * k * Math.sin(rad(a0)),
      y0 + dir * k * Math.cos(rad(a0)),
    ]
    const c2: [number, number] = [
      x1 + dir * k * Math.sin(rad(a1)),
      y1 - dir * k * Math.cos(rad(a1)),
    ]
    const f = ([x, y]: [number, number]) => `${n(x + ox)} ${n(y + oy)}`
    return {
      shape: 'path',
      d: `M ${f([x0, y0])} C ${f(c1)} ${f(c2)} ${f([x1, y1])}`,
      strokeWidth,
      ...extra,
    } as SymbolPart
  }
  /** (x, y)에서 deg 방향으로 length만큼 뻗는 두께 t의 판. 양끝을 trim씩 줄인다. */
  const slab = (
    x: number,
    y: number,
    deg: number,
    length: number,
    t: number,
    trim: number,
    extra: Partial<SymbolPart> = {},
  ): SymbolPart => {
    const a = (deg * Math.PI) / 180
    const [ux, uy] = [Math.cos(a), Math.sin(a)]
    const [vx, vy] = [-uy, ux]
    const pts = [
      [trim, -t / 2],
      [length - trim, -t / 2],
      [length - trim, t / 2],
      [trim, t / 2],
    ].flatMap(([lx, ly]) => [
      n(x + ox + ux * lx + vx * ly),
      n(y + oy + uy * lx + vy * ly),
    ])
    return {
      shape: 'polygon',
      points: pts,
      strokeWidth: 1,
      fill: COLORS.background,
      ...extra,
    } as SymbolPart
  }
  return { rect, line, arrow, arc, slab }
}

/** ① 3연동 슬라이딩 중문 135×30. 레일 트랙 셋에 패널 셋이 계단식으로 겹친다. */
const ENTRY_SLIDE3: SymbolPart[] = (() => {
  const m = mj(0, 7)
  const w = 123 / 2.66
  const step = w * 0.83
  return [
    hitRect(135, 30),
    m.rect(0, 0, 6, 16, 1.5),
    m.rect(129, 0, 6, 16, 1.5),
    m.line(6, 0, 129, 0, 1),
    m.line(6, 16, 129, 16, 1),
    m.line(6, 16 / 3, 129, 16 / 3, 0.6),
    m.line(6, 32 / 3, 129, 32 / 3, 0.6),
    ...[0, 1, 2].map((i) =>
      m.rect(6 + i * step, [8 / 3 - 1.5, 6.5, 40 / 3 - 1.5][i], w, 3, 1),
    ),
    m.arrow(40, 12, -5),
    m.arrow(95, 123, 21),
  ]
})()

/** ② 포켓 슬라이딩 중문 110×20. 오른쪽 ㄷ자 포켓 입구까지 문짝 바가 닫힌다. */
const ENTRY_POCKET: SymbolPart[] = (() => {
  const m = mj(0, 0)
  return [
    hitRect(110, 20),
    m.rect(0, 0, 14, 14, 1.5),
    {
      shape: 'path',
      d: 'M 14 4 L 11 4 L 11 10 L 14 10',
      strokeWidth: 1,
    },
    {
      shape: 'polygon',
      points: [86, 1, 110, 1, 110, 13, 86, 13, 86, 10, 106, 10, 106, 4, 86, 4],
      strokeWidth: 1.5,
      fill: COLORS.background,
    },
    m.rect(17.5, 5.5, 66.7, 3, 1),
    m.line(50.85, 4, 86, 4, 0.7),
    m.line(50.85, 10, 86, 10, 0.7),
    m.arrow(40, 62, 17),
  ]
})()

/** ③④ 양개 중문 120. 문틀 박스는 개구부 바깥, 경계 l에서 두 호가 갈라진다. */
function entryDouble(l: number, r: number): SymbolPart[] {
  const m = mj(6, 2)
  const B = 7
  return [
    hitPolygon([0, 0, 132, 0, 132, 14, 0, 14]),
    m.rect(-6, -2, 6, 14, 1.5),
    m.rect(120, -2, 6, 14, 1.5),
    m.line(0, 3, 120, 3, 1),
    m.line(0, B, 120, B, 1),
    m.line(l, 3, l, B, 1),
    m.rect(0, B, 4, l, 1.2),
    m.rect(116, B, 4, r, 1.2),
    m.arc(0, B, l, 0, 90),
    m.arc(120, B, r, 90, 180),
  ]
}

/** ⑤ 폴딩 중문 120×36. 왼쪽 W자 4판, 오른쪽 점선 보조 문. */
const ENTRY_FOLDING: SymbolPart[] = (() => {
  const m = mj(6, 2)
  const depth = 25.5
  const pts: [number, number][] = [
    [0, 7],
    [16.5, 7 + depth],
    [33, 7],
    [49.5, 7 + depth],
    [66, 7],
  ]
  const slabs = [0, 1, 2, 3].map((i) => {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[i + 1]
    return m.slab(
      x0,
      y0,
      (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI,
      Math.hypot(x1 - x0, y1 - y0),
      2.6,
      1.5,
    )
  })
  const Ld = depth / Math.sin((50 * Math.PI) / 180)
  return [
    hitPolygon([0, 0, 132, 0, 132, 14, 0, 14]),
    m.rect(-6, -2, 6, 14, 1.5),
    m.rect(120, -2, 6, 14, 1.5),
    m.line(0, 3, 84, 3, 0.8),
    m.line(0, 7, 84, 7, 0.8),
    m.line(84, 3, 120, 3, 0.8, { dash: [2, 2] }),
    m.line(84, 7, 120, 7, 0.8, { dash: [2, 2] }),
    ...slabs,
    m.slab(120, 7, 130, Ld, 2, 0, { dash: [2, 2] }),
    m.arc(120, 7, Ld, 180, 130, 1, { dash: [2, 2] }),
  ]
})()

const SYMBOLS: Record<CodeItemId, SymbolPart[]> = {
  // 1인용 소파 뒤로 등받이가 젖혀지고 앞으로 발판이 펼쳐진다.
  recliner: [
    reach(18, 1, 54, 44, 4),
    reach(18, 104, 54, 45, 4),
    piece(0, 25, 90, 80, 8),
    inner(18, 28, 54, 19, 4),
    inner(18, 47, 54, 55, 5),
    inner(3, 28, 15, 74, 6),
    inner(72, 28, 15, 74, 6),
  ],
  wardrobe_rail_1: swingWardrobe('1단', rail(30, 18)),
  // 상하단 봉, 구분선 아래에 선반 한 칸과 서랍 두 칸
  wardrobe_rail_2: swingWardrobe('2단', [
    ...rail(11, 7),
    ...rail(29, 7),
    { ...line(0, 40, 120, 40), strokeWidth: OUTLINE_WIDTH },
    line(40, 40, 40, 60),
    line(80, 40, 80, 60),
    line(0, 50, 40, 50),
    ...[40, 80].flatMap((x) => [
      inner(x + 3, 43, 34, 14),
      line(x + 15, 50, x + 25, 50),
    ]),
  ]),
  // 서랍 앞판이 아래, 점선은 당겨 나오는 길이
  drawer_chest: [
    reach(1, 40, 98, 34),
    outline(100, 40, 3),
    line(33.3, 0, 33.3, 40),
    line(66.7, 0, 66.7, 40),
    line(0, 34, 100, 34),
    ...[16.7, 50, 83.3].map((x) => line(x - 6, 37, x + 6, 37)),
  ],
  // 모니터, 키보드, 마우스와 오른쪽의 본체
  computer: [
    piece(72, 0, 20, 44, 3),
    ...[5, 9, 13].map((y) => line(76, y, 88, y)),
    line(76, 35, 88, 35),
    dot(82, 40, 1.8),
    inner(18, 0, 24, 9, 2),
    piece(0, 5, 60, 7, 2),
    piece(2, 26, 50, 20, 3),
    line(5, 32, 49, 32),
    line(5, 38, 49, 38),
    ...[11, 19, 27, 35, 43].map((x) => line(x, 29, x, 38)),
    line(14, 42, 40, 42),
    piece(56, 30, 10, 15, 5),
    line(61, 30, 61, 36),
  ],
  // 위가 화면, 아래가 자판
  laptop: [
    piece(0, 0, 44, 24, 3),
    inner(3, 3, 38, 18, 1),
    piece(0, 24, 44, 30, 3),
    inner(4, 28, 36, 13, 1),
    line(4, 32.3, 40, 32.3),
    line(4, 36.7, 40, 36.7),
    ...[10, 16, 22, 28, 34].map((x) => line(x, 28, x, 36.7)),
    inner(15, 44, 14, 7, 1.5),
  ],
  sofa_square: boxSofa(200, 3),
  sofa_single: boxSofa(90, 1),
  sofa_half: curvedSofa(halfMoonSofa()),
  sofa_u: curvedSofa(uSofa()),
  sofa_corner: curvedSofa(cornerSofa()),
  sofa_curl: curvedSofa(curlSofa()),
  // 크기마다 잎 모양이 다르다.
  pot_small: pot(40, SMALL_LEAVES, 1.8),
  pot_medium: pot(60, MEDIUM_LEAVES, 2),
  pot_large: pot(80, LARGE_LEAVES, 2.5),
  // 세면대 셋은 수도꼭지가 위
  washbasin_square: washbasin(inner(9, 11, 42, 24, 3)),
  washbasin_round: washbasin({
    shape: 'ellipse',
    x: 30,
    y: 23,
    radiusX: 22,
    radiusY: 13,
    ...detail,
  }),
  // 뒤는 직선, 앞만 둥글게 부푼 세면볼
  washbasin_half: washbasin({
    shape: 'path',
    d: 'M 9 11 L 51 11 C 51 25 42 35 30 35 C 18 35 9 25 9 11 Z',
    ...detail,
  }),
  // 머리쪽이 위
  bed_double: [
    { shape: 'rect', x: 0, y: 0, width: 160, height: 200, ...body },
    line(0, 16, 160, 16), // 머리판
    pillow(12),
    pillow(84),
    line(0, 144, 160, 144), // 이불
  ],
  tree_big: tree(80, 76, 4, [
    [80, 28],
    [35, 54],
    [35, 106],
    [80, 132],
    [125, 106],
    [125, 54],
  ]),
  tree_small: tree(40, 37, 3, [
    [40, 16],
    [19, 28],
    [24, 55],
    [56, 55],
    [61, 28],
  ]),
  shrub: [
    // 물결 윤곽
    {
      shape: 'polygon',
      points: [
        [6, 16],
        [13, 6],
        [25, 9],
        [33, 3],
        [45, 8],
        [53, 4],
        [65, 8],
        [74, 14],
        [72, 25],
        [63, 32],
        [51, 29],
        [42, 35],
        [30, 30],
        [19, 34],
        [9, 27],
      ].flat(),
      ...body,
    },
    // 안쪽 물결
    line(28, 20, 36, 15),
    line(36, 15, 46, 19),
    line(46, 19, 54, 16),
  ],
  flower_bed: [
    outline(160, 60),
    inner(6, 6, 148, 48), // 안쪽 테두리
    // 꽃
    dot(24, 30, 2.5),
    dot(53, 19, 2.5),
    dot(82, 37, 2.5),
    dot(111, 19, 2.5),
    dot(140, 30, 2.5),
  ],
  grass: [
    surface(200, 120),
    ...[
      [24, 36],
      [74, 28],
      [124, 40],
      [168, 30],
      [44, 88],
      [98, 96],
      [148, 84],
      [182, 92],
    ].flatMap(([x, y]) => tuft(x, y)),
  ],
  road: [
    surface(240, 80),
    // 양끝은 열어 두어 이어 붙이면 한 줄이 된다.
    edge(0, 0, 240, 0),
    edge(0, 80, 240, 80),
    // 가운데 점선
    ...[16, 64, 112, 160, 208].map((x) => line(x, 40, x + 24, 40)),
  ],
  sidewalk: [
    surface(200, 40),
    // 양끝은 열어 두어 이어 붙이면 한 줄이 된다. 선은 모두 세부선이다.
    line(0, 0, 200, 0),
    line(0, 40, 200, 40),
    line(0, 20, 200, 20),
    // 세로 줄눈은 행마다 엇갈린다.
    // 위쪽 행은 끝을 열어 두어 이음매에서도 50 간격이 이어진다.
    ...[25, 75, 125, 175].map((x) => line(x, 0, x, 20)),
    // 아래쪽 행은 양끝을 닫는다.
    ...[0, 50, 100, 150, 200].map((x) => line(x, 20, x, 40)),
  ],
  // 앞이 오른쪽
  car: [
    { shape: 'rect', x: 2, y: 8, width: 176, height: 64, radius: 12, ...body },
    inner(54, 15, 66, 50, 7), // 지붕
    wheel(24, 2),
    wheel(136, 2),
    wheel(24, 70),
    wheel(136, 70),
    line(48, 13, 48, 67), // 지붕 앞뒤의 유리 선
    line(126, 13, 126, 67),
  ],
  // 앞이 오른쪽
  bicycle: [
    // 위에서 본 납작한 바퀴
    { shape: 'ellipse', x: 14, y: 14, radiusX: 11, radiusY: 4, ...detail },
    { shape: 'ellipse', x: 62, y: 14, radiusX: 11, radiusY: 4, ...detail },
    edge(14, 14, 62, 14), // 프레임
    // 안장
    {
      shape: 'rect',
      x: 24,
      y: 10,
      width: 9,
      height: 8,
      radius: 2,
      ...body,
      fill: COLORS.line,
    },
    line(62, 5, 62, 23), // 핸들 바
  ],
  // 작은 원을 흩뿌린 바닥. 테두리가 없어 이어 붙여도 이음매가 보이지 않는다.
  // 잔디의 점 무늬와 달리 속이 빈 원이다.
  gravel_path: [
    surface(200, 120),
    ...[
      [14, 8, 3],
      [43, 16, 2],
      [81, 7, 3],
      [112, 7, 2.5],
      [143, 7, 2.5],
      [176, 13, 2],
      [19, 37, 2],
      [51, 35, 2],
      [76, 40, 2.5],
      [115, 36, 3],
      [147, 40, 2],
      [177, 37, 2],
      [15, 61, 2],
      [51, 61, 2.5],
      [86, 59, 2.5],
      [116, 65, 2.5],
      [147, 64, 3],
      [188, 55, 2.5],
      [17, 89, 3],
      [49, 85, 2],
      [77, 83, 2.5],
      [111, 84, 2],
      [157, 79, 3],
      [185, 89, 2.5],
      [14, 106, 2.5],
      [51, 107, 2],
      [90, 108, 3],
      [110, 111, 2.5],
      [152, 114, 2.5],
      [180, 107, 3],
    ].map(([x, y, r]) => ring(x, y, r)),
  ],
  // 레일 두 줄과 침목. 양끝을 열어 두면 이어 붙여도 20 간격이 이어진다.
  railway: [
    surface(200, 60),
    ...[10, 30, 50, 70, 90, 110, 130, 150, 170, 190].map((x) =>
      line(x, 3, x, 57),
    ),
    edge(0, 12, 200, 12),
    edge(0, 48, 200, 48),
  ],
  // 열린 쪽이 위
  parking: [
    edge(0, 0, 0, 200),
    edge(0, 200, 120, 200),
    edge(120, 200, 120, 0),
    inner(25, 182, 70, 10), // 바퀴 멈춤턱
  ],
  curb: [
    // 가로줄이 상자의 위아래 끝이라, 상자를 붙이면 선이 닿는다.
    line(0, 0, 200, 0),
    line(0, 20, 200, 20),
    ...[0, 50, 100, 150, 200].map((x) => line(x, 0, x, 20)), // 돌 나눔
  ],
  // 지주 원에서 팔이 오른쪽으로 뻗고 끝에 등기구가 붙는다.
  street_lamp: [edge(9, 15, 18, 15), pole(5, 15), luminaire(18)],
  // 등은 왼쪽부터 빨강·노랑·초록
  traffic_light: signal(
    signalLight(24, '#DC2626'),
    signalLight(33, '#EAB308'),
    signalLight(42, '#16A34A'),
  ),
  // 등은 왼쪽부터 빨강·초록
  pedestrian_light: signal(
    signalLight(28, '#DC2626'),
    signalLight(38, '#16A34A'),
  ),
  // 지주 원에서 팔이 양쪽으로 대칭으로 뻗는다.
  street_lamp_twin: [
    edge(12, 15, 20, 15),
    edge(28, 15, 36, 15),
    pole(24, 15),
    luminaire(0),
    luminaire(36),
  ],
  // 원 안의 X
  bollard_light: [
    disc(10, 10, 9),
    line(3.64, 3.64, 16.36, 16.36),
    line(16.36, 3.64, 3.64, 16.36),
  ],
  // 디딤판 줄이 20px 간격이고, 오름 방향 화살표가 아래에서 위로 간다.
  straight_stairs: [
    outline(100, 200),
    line(0, 20, 100, 20),
    line(0, 40, 100, 40),
    line(0, 60, 100, 60),
    line(0, 80, 100, 80),
    line(0, 100, 100, 100),
    line(0, 120, 100, 120),
    line(0, 140, 100, 140),
    line(0, 160, 100, 160),
    line(0, 180, 100, 180),
    edge(50, 180, 50, 30),
    edge(50, 30, 41, 46),
    edge(50, 30, 59, 46),
  ],
  // 중심 기둥에서 30도 간격으로 디딤판이 뻗는다.
  spiral_stairs: [
    { shape: 'circle', x: 80, y: 80, radius: 78, ...body },
    ...Array.from({ length: 12 }, (_, i) => {
      const angle = (i * Math.PI) / 6
      return line(
        80,
        80,
        80 + 78 * Math.cos(angle),
        80 + 78 * Math.sin(angle),
      )
    }),
    dot(80, 80, 6),
  ],
  // 대각선 X와 아래쪽 문 표시
  elevator: [
    outline(120, 120),
    line(0, 0, 120, 120),
    line(120, 0, 0, 120),
    edge(30, 108, 90, 108),
  ],
  pillar_square: [{ ...outline(40, 40), fill: COLORS.line }],
  pillar_round: [{ ...disc(20, 20, 20), fill: COLORS.line }],
  utility_pole: [
    edge(0, 10, 20, 10), // 가로대. 기둥이 위에 겹친다.
    disc(10, 10, 5.5),
    dot(10, 10, 1.5),
  ],
  bench: [
    outline(120, 40),
    { ...inner(0, 0, 120, 10), fill: COLORS.fill, role: 'body' }, // 등받이 띠
    line(0, 23, 120, 23), // 살 나눔
    line(0, 33, 120, 33),
  ],
  // 박스형 카메라. 렌즈가 향한 오른쪽이 촬영 방향이다.
  // 오른쪽을 보고 앉은 사람. 채우기 색은 머리 안에 들어간다.
  accessible_sign: [
    ...wheelArc(),
    stroke(15, 10, 17, 23), // 등
    stroke(16, 15, 26, 15), // 팔
    stroke(17, 23, 28, 23), // 허벅지
    stroke(28, 23, 33, 35), // 종아리
    stroke(33, 35, 37, 33), // 발
    disc(15, 5, 3.5),
  ],
  cctv: [
    { shape: 'rect', x: 0, y: 4, width: 26, height: 16, ...body },
    { shape: 'polygon', points: [26, 9, 36, 5, 36, 19, 26, 15], ...body },
  ],
  trash_can: [
    { shape: 'rect', x: 3, y: 3, width: 30, height: 30, radius: 4, ...body },
    inner(10, 10, 16, 16), // 안쪽 테두리
    dot(18, 18, 2),
  ],
  mailbox: [
    outline(40, 30, 6),
    { ...inner(8, 6, 24, 5), fill: COLORS.line, role: 'trim' }, // 투입구
    inner(8, 17, 24, 8), // 문 테두리
  ],
  // 머리쪽이 위
  bed_single: [
    outline(100, 200),
    line(0, 16, 100, 16), // 머리판
    pillow(18),
    line(0, 144, 100, 144), // 이불
  ],
  // 옷걸이 봉이 가로, 걸린 옷이 비스듬히
  hanger: [
    outline(100, 40),
    line(6, 20, 94, 20), // 봉
    ...[18, 32, 46, 60, 74].map((x) => line(x, 7, x + 8, 33)),
  ],
  // 거울면이 아래
  mirror: [
    outline(60, 10),
    line(6, 6, 54, 6), // 거울면
  ],
  shoe_cabinet_straight: SHOE_STRAIGHT,
  shoe_cabinet_raised: SHOE_RAISED,
  shoe_cabinet_bench: SHOE_BENCH,
  shoe_cabinet_corner: SHOE_CORNER,
  shoe_pantry_combo: SHOE_PANTRY,
  entry_door_basic: entryDoor(90, false, false),
  entry_door_fix_left: entryDoor(125, true, false),
  entry_door_fix_right: entryDoor(125, true, true),
  entry_door_transom: entryDoor(95, true, false),
  entry_slide3: ENTRY_SLIDE3,
  entry_pocket: ENTRY_POCKET,
  entry_double_asym: entryDouble(67.2, 52.8),
  entry_double_sym: entryDouble(60, 60),
  entry_folding: ENTRY_FOLDING,
  step_stone: STEP_STONE,
  step_level_mark: STEP_LEVEL_MARK,
  step_ramp: STEP_RAMP,
  // 문짝이 아래
  shoe_cabinet: [
    outline(100, 40),
    line(50, 0, 50, 40), // 문짝 나눔
    line(0, 32, 100, 32),
    dot(44, 36, 1.5),
    dot(56, 36, 1.5),
  ],
  // 개수대만 있는 한 칸, 수도꼭지가 위
  sink_single: [
    outline(60, 60),
    inner(8, 14, 44, 38, 6),
    tap(30, 6),
    ring(30, 33, 3), // 배수구
  ],
  // 싱크대 옆의 빈 조리 공간. 뒤턱이 위
  worktop: [
    outline(80, 60),
    line(0, 8, 80, 8), // 뒤턱
  ],
  // 스탠드형 평면 기호
  // 정수기: 위쪽 가운데에 물방울, 아래쪽에 출수 공간과 사다리꼴 컵, 컵 안에 물결선
  water_purifier: [
    outline(40, 40),
    { shape: 'path', d: 'M 20 4 C 22.2 7 25 9.5 25 12 C 25 14.8 22.8 16.5 20 16.5 C 17.2 16.5 15 14.8 15 12 C 15 9.5 17.8 7 20 4 Z', ...detail },
    inner(8, 21, 24, 15), // 출수 공간
    { shape: 'polygon', points: [13, 24, 27, 24, 25, 34, 15, 34], ...detail }, // 컵
    { shape: 'path', d: 'M 14.5 28 C 16.5 26.5 18.5 29.5 20.5 28 C 22.5 26.5 24.5 29.5 25.5 28', ...detail }, // 물결선
  ],
  // 스탠드형 정수기: 같은 결로 세로를 늘린다. 출수 공간과 컵은 가운데쯤, 아래쪽은 빈 몸통
  water_purifier_stand: [
    outline(40, 80),
    { shape: 'path', d: 'M 20 6 C 22.2 9 25 11.5 25 14 C 25 16.8 22.8 18.5 20 18.5 C 17.2 18.5 15 16.8 15 14 C 15 11.5 17.8 9 20 6 Z', ...detail },
    inner(8, 30, 24, 20), // 출수 공간
    { shape: 'polygon', points: [13, 34, 27, 34, 25, 46, 15, 46], ...detail }, // 컵
    { shape: 'path', d: 'M 14.2 39 C 16.2 37.5 18.2 40.5 20.2 39 C 22.2 37.5 24.2 40.5 25.8 39', ...detail }, // 물결선
  ],
  nightstand: [
    outline(40, 40),
    line(0, 13, 40, 13), // 서랍 앞면
    line(15, 26, 25, 26), // 손잡이
  ],
  bed_cad_single: [
    outline(100, 200),
    bedPillow(20, 13, 60, 22),
    bedLine(0, 58, 100, 58),
  ],
  bed_cad_super_single: [
    outline(110, 200, 6),
    ...diamondLattice(1, 59, 109, 199),
    bedPillow(4, 12, 50, 24),
    bedPillow(56, 12, 50, 24),
    bedPillow(27, 28, 56, 16),
    bedLine(0, 58, 110, 58),
  ],
  bed_cad_double: barBed(140, 4, bedPillows(4, 2, 140, 2, 13, 22, 10, 6), true),
  bed_cad_queen: barBed(150, 4, bedPillows(4, 2, 150, 2, 13, 22, 12, 12), true),
  bed_cad_king: barBed(160, 5, bedPillows(5, 2, 160, 2, 11, 26, 10, 6), false),
  bed_cad_family: [
    outline(180, 210),
    { shape: 'rect', x: 6, y: 6, width: 168, height: 198, strokeWidth: 1 },
    ...bedPillows(0, 0, 180, 2, 14, 26, 14, 6),
    bedLine(6, 56, 174, 56),
    bedLine(6, 66, 174, 66),
  ],
  nightstand_square: [outline(40, 40)],
  nightstand_drawer: [outline(50, 40), hair(0, 5, 50, 5, [3, 2])],
  nightstand_round_cross: [
    { shape: 'circle', x: 26, y: 26, radius: 22.5, strokeWidth: 2.5, fill: COLORS.background },
    hair(0, 26, 52, 26, [2, 2]),
    hair(26, 0, 26, 52, [2, 2]),
  ],
  nightstand_drawer_plan: [
    outline(60, 65),
    hairRect(5, 38, 50, 22, { dash: [4, 2] }),
  ],
  nightstand_drawer_elevation: [hitRect(65, 65), ...NIGHTSTAND_ELEVATION],
  nightstand_lamp: [
    outline(50, 40),
    hairRing(25, 20, 8),
    hairRing(25, 20, 4),
    hair(13, 20, 37, 20),
    hairRect(24, 24, 2, 7),
  ],
  nightstand_small: [outline(30, 30)],
  nightstand_wood: [outline(60, 35), ...hatch45(60, 35, 5.66)],
  nightstand_round: [
    { shape: 'circle', x: 22.5, y: 22.5, radius: 22.5, strokeWidth: 2.5, fill: COLORS.background },
  ],
  // 서랍이 오른쪽
  desk: [
    outline(120, 60),
    line(96, 0, 96, 60), // 서랍 구간
    line(96, 30, 120, 30), // 서랍 나눔
  ],
  // 등받이가 위
  chair: [outline(40, 40, 4), line(0, 6, 40, 6), line(0, 12, 40, 12)],
  // 거울이 위
  vanity: [
    outline(100, 40),
    line(0, 8, 100, 8), // 거울
    line(34, 8, 34, 40), // 서랍 나눔
    line(67, 8, 67, 40),
  ],
  // 수도꼭지가 왼쪽
  bathtub: [
    outline(160, 80, 22),
    inner(10, 10, 140, 60, 16), // 안쪽 테두리
    { shape: 'circle', x: 22, y: 40, radius: 4, ...detail }, // 수도꼭지
  ],
  // 물탱크가 위
  toilet: [
    outline(40, 14), // 물탱크
    { shape: 'ellipse', x: 20, y: 41, radiusX: 17, radiusY: 24, ...body },
    { shape: 'ellipse', x: 20, y: 43, radiusX: 10.5, radiusY: 16, ...detail },
  ],
  shower: [
    outline(80, 80),
    { ...ring(14, 14, 6), strokeWidth: OUTLINE_WIDTH }, // 모서리 샤워기
    // 가운데 배수구
    {
      shape: 'circle',
      x: 40,
      y: 40,
      radius: 5,
      ...detail,
      fill: COLORS.background,
    },
  ],
  table: [
    outline(120, 60, 6),
    inner(8, 8, 104, 44), // 안쪽 테두리
  ],
  tv_cabinet: [outline(180, 40)],
  // 벽 쪽이 위. 긴 막대만 늘고, 가운데 짧은 막대는 크기를 지킨다.
  tv_stand: [
    { ...inner(0, 4, 120, 4), scale: 'grow' },
    { ...inner(40, 0, 40, 4), scale: 'center' },
  ],
  // 벽 쪽이 위. 화면만 늘고, 가운데 고정 막대는 크기를 지킨다.
  tv_wall: [
    { ...inner(50, 0, 20, 4), scale: 'center' },
    { ...rect(0, 4, 120, 20), scale: 'grow' },
    { ...inner(3, 7, 114, 14), scale: 'grow' },
  ],
  tv_recessed: [
    { ...inner(0, 0, 136, 36), dashed: true, scale: 'grow' }, // 매립 박스
    { ...rect(8, 8, 120, 20), scale: 'grow' }, // 화면
    { ...inner(11, 11, 114, 14), scale: 'grow' }, // 이중선 안쪽 테두리
  ],
  sink_basin: [
    outline(80, 48),
    inner(8, 8, 64, 32),
    inner(35, 21, 10, 6), // 배수구
    // 수도꼭지: 본체, 출수구, 출수구 끝의 아래 꺾임, 손잡이
    ...[
      [38, 4, 4, 12],
      [38, 4, 13, 3],
      [48, 7, 3, 4],
      [32, 8, 6, 3],
    ].map(([x, y, w, h]) => ({ ...piece(x, y, w, h), role: 'trim' as const })),
  ],
  gas_range_3: [
    outline(75, 50),
    ...burners([
      [20, 16],
      [55, 16],
      [37, 36],
    ]),
  ],
  gas_range_4: [
    outline(75, 50),
    ...burners([
      [20, 16],
      [55, 16],
      [20, 36],
      [55, 36],
    ]),
  ],
  induction_3: [outline(75, 50), ...[15, 37, 59].map((x) => ink(x, 25))],
  induction_4: [
    outline(75, 50),
    ...[
      [20, 14],
      [55, 14],
      [20, 36],
      [55, 36],
    ].map(([x, y]) => ink(x, y)),
  ],
  // 점선 직사각형 안에 DW 글자. 점선뿐이라 클릭 영역을 함께 깐다.
  dishwasher: [hitRect(60, 55), reach(0, 0, 60, 55), label(30, 27.5, 'DW')],
  island_table: [outline(120, 60)],
  // 책등이 아래
  bookshelf: [
    outline(120, 30),
    line(0, 8, 120, 8), // 뒤쪽
    line(20, 8, 20, 30), // 책 나눔
    line(44, 8, 44, 30),
    line(78, 8, 78, 30),
    line(100, 8, 100, 30),
  ],
  // 책등이 아래. 촘촘한 수직선이 책꽂이다.
  bookcase_open: [
    outline(180, 35),
    ...Array.from({ length: 29 }, (_, i) => line(6 + i * 6, 0, 6 + i * 6, 35)),
  ],
  bookcase_builtin_3: builtinBookcase(3),
  bookcase_builtin_4: builtinBookcase(4),
  wardrobe_builtin_swing: SWING_WARDROBE,
  wardrobe_builtin_sliding: SLIDING_WARDROBE,
  wardrobe_builtin_corner: CORNER_WARDROBE,
  coat_hanger: [
    hitRect(36, 30),
    ...hangerShape((x, y) => [x, y], DETAIL_WIDTH),
  ],
  // 얇은 직사각형 가운데에 가로선 한 줄, 아래 가운데에 반사 빗금 셋
  mirror_wall: [
    outline(100, 6),
    line(0, 3, 100, 3),
    ...[45, 50, 55].map((x) => reflection(x, 12, 5)),
  ],
  mirror_vanity: [outline(100, 10), line(44, 8, 49, 2), line(52, 8, 57, 2)],
  mirror_stand: [outline(60, 30), line(20, 24, 32, 6), line(28, 24, 40, 6)],
  stool: [
    { shape: 'circle', x: 20, y: 20, radius: 19, ...body },
    ring(20, 20, 11),
  ],
  carpet_s: carpet(120, 80),
  carpet: carpet(160, 120),
  carpet_l: carpet(240, 160),
  // 냉장고는 문이 아래이고, 앞의 점선은 문 개폐 반경이다.
  fridge_basic: [
    swing(LEFT_SWING_70),
    outline(70, 70),
    line(0, 0, 70, 70),
    line(70, 0, 0, 70),
    { shape: 'rect', x: 19, y: 26.5, width: 32, height: 17, ...white },
    label(35, 35, 'REF'),
  ],
  // 가운데에서 갈라진 문짝마다 X
  fridge_side: [
    swing('M 0 70 L 0 120 C 27.6 120 50 97.6 50 70'),
    swing('M 100 70 L 100 120 C 72.4 120 50 97.6 50 70'),
    outline(100, 70),
    line(50, 0, 50, 70),
    ...[0, 50].flatMap((x) => [
      line(x, 0, x + 50, 70),
      line(x + 50, 0, x, 70),
    ]),
  ],
  fridge_builtin: [outline(70, 70), label(35, 35, 'REF')],
  fridge_kimchi: [
    swing(LEFT_SWING_70),
    outline(70, 70),
    label(35, 27, 'KIMCHI'),
    label(35, 44, 'REF'),
  ],
  // 개수대가 가운데, 수도꼭지가 위
  kitchen_sink: [
    outline(120, 60),
    inner(32, 13, 56, 34), // 개수대
    tap(60, 6),
  ],
  // 가장 큰 버너가 오른쪽 아래
  cooktop: [
    outline(120, 60),
    ring(30, 17, 8),
    ring(30, 17, 3.5),
    ring(30, 43, 6.5),
    ring(30, 43, 3),
    ring(88, 17, 6.5),
    ring(88, 17, 3),
    ring(88, 43, 10),
    ring(88, 43, 4.5),
  ],
  // 후드와 상부장은 모두 점선뿐이라 클릭 영역(hit)을 함께 깐다.
  // 벽부형 후드: 벽에 붙여 놓는다. 큰 점선 안에 작은 점선
  range_hood_wall: [hitRect(90, 40), reach(0, 0, 90, 40), reach(20, 10, 50, 18)],
  // 아일랜드형 후드: 지름 60인 점선 원과 지름 전체를 가로지르는 촘촘한 십자 점선
  range_hood_island: [
    hitCircle(30, 30, 30),
    dashedRing(30, 30, 30),
    dashedLine(0, 30, 60, 30, true),
    dashedLine(30, 0, 30, 60, true),
  ],
  // 상부장 안에 들어가는 점선 직사각형
  range_hood_builtin: [hitRect(70, 24), reach(0, 0, 70, 24)],
  // 매립형과 같은 점선 직사각형에 가운데 점
  range_hood_hidden: [hitRect(70, 24), reach(0, 0, 70, 24), dot(35, 12, 1.5)],
  // 세로 분할 점선이 있는 상부장. 깊이 30이고 문 열림 호는 없다.
  upper_cabinet: [hitRect(150, 30), reach(0, 0, 150, 30), dashedLine(60, 0, 60, 30)],
  // ㄱ자형 코너 상부장. 팔 두께 30
  upper_cabinet_corner: [
    hitPolygon([0, 0, 100, 0, 100, 30, 30, 30, 30, 100, 0, 100]),
    dashedPolygon([0, 0, 100, 0, 100, 30, 30, 30, 30, 100, 0, 100]),
  ],
  // 문 없는 선반장. 가로 선반 점선
  upper_cabinet_open: [hitRect(90, 30), reach(0, 0, 90, 30), dashedLine(0, 15, 90, 15)],
  // 조리대: 깊이 65의 실선 본체와, 본체 가운데를 따라 흐르는 점선 한 줄. 싱크와 쿡탑은 따로 얹는다.
  counter_i: [counter(0, 0, 360, 0, 360, 65, 0, 65), centerline(0, 32.5, 360, 32.5)],
  counter_l: [
    counter(0, 0, 360, 0, 360, 65, 65, 65, 65, 240, 0, 240),
    centerline(360, 32.5, 32.5, 32.5, 32.5, 240),
  ],
  // 안쪽 빈 폭은 360 - 65×2 = 230
  counter_u: [
    counter(0, 0, 360, 0, 360, 300, 295, 300, 295, 65, 65, 65, 65, 300, 0, 300),
    centerline(32.5, 300, 32.5, 32.5, 327.5, 32.5, 327.5, 300),
  ],
  counter_island: [counter(0, 0, 180, 0, 180, 90, 0, 90), centerline(0, 45, 180, 45)],
  counter_island_square: [
    counter(0, 0, 120, 0, 120, 120, 0, 120),
    centerline(0, 60, 120, 60),
  ],
  // 오른쪽 끝이 아래로 180 돌출한다.
  counter_peninsula: [
    counter(0, 0, 360, 0, 360, 245, 295, 245, 295, 65, 0, 65),
    centerline(0, 32.5, 327.5, 32.5, 327.5, 245),
  ],
  // 두 줄 사이의 통로는 120이다.
  counter_galley: [
    counter(0, 0, 360, 0, 360, 65, 0, 65),
    centerline(0, 32.5, 360, 32.5),
    counter(0, 185, 360, 185, 360, 250, 0, 250),
    centerline(0, 217.5, 360, 217.5),
  ],
  dining_4: [outline(120, 80, 4)],
  dining_6: [outline(180, 90, 4)],
  // 위아래로 의자가 붙은 식탁. 등받이는 식탁에서 먼 쪽 변 안쪽에 둔다.
  dining_set_4: [
    { ...inner(0, 30, 120, 80, 4), ...body },
    ...chairRow([12, 72], 0, true),
    ...chairRow([12, 72], 110, false),
  ],
  dining_set_6: [
    { ...inner(0, 30, 180, 90, 4), ...body },
    ...chairRow([12, 72, 132], 0, true),
    ...chairRow([12, 72, 132], 120, false),
  ],
  // 서랍통이 왼쪽
  office_desk: [
    outline(140, 70),
    line(38, 0, 38, 70), // 서랍통 구간
    line(12, 35, 26, 35), // 손잡이
    inner(52, 5, 36, 12), // 모니터 받침
  ],
  meeting_table: [
    outline(240, 120, 8),
    inner(10, 10, 220, 100), // 안쪽 테두리
  ],
  // 서랍 앞이 아래
  cabinet: [
    outline(120, 45),
    line(40, 0, 40, 45), // 서랍 나눔
    line(80, 0, 80, 45),
    line(15, 34, 25, 34), // 손잡이
    line(55, 34, 65, 34),
    line(95, 34, 105, 34),
  ],
  // 등받이가 위. 등받이와 좌석이 각각 바깥 윤곽이다.
  office_chair: [
    { shape: 'rect', x: 0, y: 0, width: 40, height: 10, radius: 3, ...body },
    { shape: 'rect', x: 3, y: 13, width: 34, height: 24, radius: 4, ...body },
    ring(20, 25, 2.5), // 중심 원
  ],
  house: roof(320, 240, 40),
  warehouse: [
    outline(240, 160),
    line(75, 140, 165, 140), // 양쪽으로 열리는 문
    line(120, 140, 120, 160), // 문짝 나눔
    line(75, 140, 75, 160), // 문 양옆
    line(165, 140, 165, 160),
  ],
  // 셔터가 위
  garage: [
    outline(240, 200),
    line(10, 12, 230, 12), // 셔터 줄
    line(10, 24, 230, 24),
    line(10, 36, 230, 36),
  ],
  // 주택과 구분되게 능선이 세로다.
  annex: [outline(200, 160), { ...line(100, 30, 100, 130), ridge: true }],
  gazebo: [
    { shape: 'polygon', points: GAZEBO_CORNERS.flat(), ...body },
    ...GAZEBO_CORNERS.map(([x, y]) => line(80, 80, x, y)),
    // 중심 원. 선이 만나는 곳을 덮는다.
    { ...ring(80, 80, 8), fill: COLORS.background },
  ],
  stone_wall: [
    { ...outline(200, 20), fill: COLORS.fill },
    ...[0, 93, 186].map((x) => post(x, 0, 14, 20)),
  ],
  wood_fence: [
    line(0, 8, 200, 8), // 가로줄
    line(0, 12, 200, 12),
    ...[2, 27, 52, 77, 102, 127, 152, 177, 198].map((x) => edge(x, 5, x, 15)),
  ],
  main_gate: [
    post(0, 4, 12, 12, COLORS.fill),
    post(148, 4, 12, 12, COLORS.fill),
    edge(12, 10, 148, 10), // 문짝
    line(80, 5, 80, 15), // 가운데 나눔
    dot(72, 10, 1.5), // 손잡이
    dot(88, 10, 1.5),
  ],
  iron_gate: [
    edge(0, 6, 120, 6), // 가로줄
    edge(0, 14, 120, 14),
    ...[12, 24, 36, 48, 60, 72, 84, 96, 108].map((x) => line(x, 6, x, 14)),
    post(0, 5, 4, 10, COLORS.line), // 양끝 기둥
    post(116, 5, 4, 10, COLORS.line),
  ],
  // 설비 기호. 검은 원 안의 흰 가로줄과 점 두 개
  outlet: [
    { shape: 'circle', x: 15, y: 15, radius: 15, ...body, fill: COLORS.line },
    { shape: 'rect', x: 2, y: 11, width: 26, height: 2.5, ...white },
    { shape: 'circle', x: 10, y: 20.5, radius: 2.5, ...white },
    { shape: 'circle', x: 20, y: 20.5, radius: 2.5, ...white },
  ],
  light_switch: [{ ...dot(15, 15, 8), role: 'body' }], // 단로 스위치
  ceiling_light: [{ shape: 'circle', x: 30, y: 30, radius: 30, ...body }],
  // 전등용 분전반. 대각선 아래 삼각형을 칠한다.
  panel_board: [
    outline(40, 30),
    {
      shape: 'polygon',
      points: [0, 30, 40, 30, 40, 0],
      ...white,
      fill: COLORS.line,
    },
    // 칠한 삼각형이 덮은 외곽선을 다시 긋는다.
    { shape: 'rect', x: 0, y: 0, width: 40, height: 30, strokeWidth: OUTLINE_WIDTH },
  ],
  floor_drain: [
    outline(30, 30),
    line(10, 0, 10, 30), // 격자
    line(20, 0, 20, 30),
    line(0, 10, 30, 10),
    line(0, 20, 30, 20),
    ring(15, 15, 13), // 동심원
    ring(15, 15, 3),
  ],
  // 게이트 밸브. 나비넥타이의 가운데가 상자의 가운데이고 위에 T자 손잡이가 있다.
  valve: [
    { shape: 'polygon', points: [0, 4, 18, 12, 0, 20], ...body },
    { shape: 'polygon', points: [36, 4, 18, 12, 36, 20], ...body },
    line(18, 12, 18, 1),
    edge(11, 1, 25, 1),
  ],
  // 배기 그릴. 45도 빗금
  vent: [
    outline(60, 30),
    ...[10, 20, 30, 40, 50, 60, 70, 80].map((sum) => {
      const from = Math.max(0, sum - 30)
      const to = Math.min(60, sum)
      return line(from, sum - from, to, sum - to)
    }),
  ],
}

/** 채우기 색을 먼저 받는, 처음부터 칠해진(검정·회색) 면인지 */
export const isPainted = (part: SymbolPart) =>
  part.fill !== undefined &&
  part.fill !== COLORS.background &&
  part.role !== 'trim' &&
  // 몸체인 회색 면은 흰 면과 같이 다룬다. 검은 몸체는 칠해진 면이다.
  !(part.role === 'body' && part.fill !== COLORS.line)

/**
 * 칠해진 면이 있는 기호는 채우기 색이 그 면에만 들어가고 흰 면은 그대로다.
 * 흰 면뿐인 기호는 흰 면에 들어간다.
 */
export const hasPaintedFace = (id: LibraryItemId) =>
  symbolParts(id).some(isPainted)

/** 물건의 설계도. SVG 기호는 파일에서 읽은 것이고, 나머지는 위의 코드 기호다. */
export function symbolParts(id: LibraryItemId): SymbolPart[] {
  return isSvgId(id) ? svgParts(id) : SYMBOLS[id]
}
