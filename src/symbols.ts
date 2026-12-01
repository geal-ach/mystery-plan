/**
 * 라이브러리 기호의 탑뷰 설계도. 좌표는 방향 0일 때의 로컬 도면 px이다.
 * 캔버스와 라이브러리 썸네일이 같은 설계도를 그린다.
 */
import type { LibraryItemId } from './library'
import { COLORS, DETAIL_WIDTH, OUTLINE_WIDTH } from './theme'

/** 선 색은 모두 같다. fill이 없으면 안쪽을 채우지 않는다. */
export type SymbolPart = { strokeWidth: number; fill?: string } & (
  | {
      shape: 'rect'
      x: number
      y: number
      width: number
      height: number
      radius?: number
    }
  | { shape: 'line'; points: [number, number, number, number] }
  /** 점을 차례로 이어 닫은 다각형. x, y를 번갈아 적는다. */
  | { shape: 'polygon'; points: number[] }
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
})

/** 선 색으로 채운 작은 수도꼭지 */
const tap = (x: number, y: number): SymbolPart => dot(x, y, 2.5)

/** 바깥 윤곽 굵기의 선 */
const edge = (x1: number, y1: number, x2: number, y2: number): SymbolPart => ({
  ...line(x1, y1, x2, y2),
  strokeWidth: OUTLINE_WIDTH,
})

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

/** 위에서 본 지붕. 가운데 능선의 양 끝에서 모서리로 사선을 긋는다. */
const roof = (width: number, height: number, inset: number): SymbolPart[] => {
  const middle = height / 2
  const right = width - inset
  return [
    outline(width, height),
    line(inset, middle, right, middle), // 능선
    line(inset, middle, 0, 0),
    line(inset, middle, 0, height),
    line(right, middle, width, 0),
    line(right, middle, width, height),
  ]
}

/** 정자의 육각 꼭짓점. 위에서부터 시계 방향이다. */
const GAZEBO_CORNERS: [number, number][] = [
  [80, 4],
  [146, 42],
  [146, 118],
  [80, 156],
  [14, 118],
  [14, 42],
]

/** 부품은 적힌 순서대로 겹쳐 그린다. */
export const SYMBOLS: Record<LibraryItemId, SymbolPart[]> = {
  // 머리쪽이 위
  bed_double: [
    { shape: 'rect', x: 0, y: 0, width: 160, height: 200, ...body },
    line(0, 16, 160, 16), // 머리판
    pillow(12),
    pillow(84),
    line(0, 144, 160, 144), // 이불
  ],
  // 등받이가 위
  sofa_3: [
    { shape: 'rect', x: 0, y: 0, width: 200, height: 80, radius: 10, ...body },
    line(0, 20, 200, 20), // 등받이
    line(25, 20, 25, 80), // 팔걸이
    line(175, 20, 175, 80),
    line(75, 20, 75, 80), // 좌석 구분
    line(125, 20, 125, 80),
  ],
  tree_big: [
    { shape: 'circle', x: 80, y: 80, radius: 76, ...body }, // 수관
    { shape: 'circle', x: 80, y: 80, radius: 50, ...detail },
    // 줄기
    { shape: 'circle', x: 80, y: 80, radius: 9, ...detail, fill: COLORS.fill },
  ],
  // 머리쪽이 위
  bed_single: [
    outline(100, 200),
    line(0, 16, 100, 16), // 머리판
    pillow(18),
    line(0, 144, 100, 144), // 이불
  ],
  // 문짝이 아래
  wardrobe: [
    outline(120, 60),
    line(60, 0, 60, 60), // 문짝 나눔
  ],
  nightstand: [
    outline(40, 40),
    line(0, 13, 40, 13), // 서랍 앞면
    line(15, 26, 25, 26), // 손잡이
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
  // 수도꼭지가 위
  sink: [
    outline(60, 40),
    { shape: 'ellipse', x: 30, y: 22, radiusX: 19, radiusY: 12, ...detail },
    tap(30, 6),
  ],
  shower: [
    outline(80, 80),
    line(0, 0, 80, 80),
    line(80, 0, 0, 80),
    // 배수구. 대각선이 만나는 곳을 덮는다.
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
  // 화면이 아래
  tv: [
    outline(120, 20),
    inner(6, 5, 108, 10), // 화면
  ],
  // 책등이 아래
  bookshelf: [
    outline(120, 30),
    line(0, 8, 120, 8), // 뒤쪽
    line(20, 8, 20, 30), // 책 나눔
    line(44, 8, 44, 30),
    line(78, 8, 78, 30),
    line(100, 8, 100, 30),
  ],
  stool: [
    { shape: 'circle', x: 20, y: 20, radius: 19, ...body },
    ring(20, 20, 11),
  ],
  carpet_s: carpet(120, 80),
  carpet: carpet(160, 120),
  carpet_l: carpet(240, 160),
  fridge: [outline(70, 70), line(0, 70, 70, 0)],
  // 개수대가 가운데, 수도꼭지가 위
  kitchen_sink: [
    outline(120, 60),
    inner(32, 13, 56, 34), // 개수대
    tap(60, 6),
  ],
  // 큰 버너가 왼쪽
  cooktop: [
    outline(120, 60),
    ring(36, 30, 13),
    ring(36, 30, 6),
    ring(86, 30, 10),
    ring(86, 30, 4),
  ],
  dining_4: [outline(120, 80, 4)],
  dining_6: [outline(180, 90, 4)],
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
    inner(105, 10, 30, 20), // 환기창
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
  annex: roof(200, 160, 30),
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
}
