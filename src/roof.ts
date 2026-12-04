/** 건물 윤곽에 얹는 지붕 평면 기호. 좌표는 크기를 바꾼 뒤의 로컬 도면 px이다. */
import type { LibraryItemId } from './library'
import type { RoofShape } from './types'

/** 속성 단에 보여 주는 지붕 형태. 값이 없는 첫째가 기본이다. */
export const ROOF_SHAPES: { shape: RoofShape | undefined; name: string }[] = [
  { shape: undefined, name: '없음' },
  { shape: 'gable', name: '맞배' },
  { shape: 'hip', name: '모임' },
  { shape: 'flat', name: '평지붕' },
  { shape: 'shed', name: '외쪽' },
]

/** 지붕을 얹을 수 있는 건물. 정자는 지붕이 본체 모양이라 뺀다. */
const ROOFED: LibraryItemId[] = ['house', 'warehouse', 'garage', 'annex']

export const canHaveRoof = (symbol: LibraryItemId) => ROOFED.includes(symbol)

/** 평지붕 글자 크기 */
export const ROOF_FONT_SIZE = 14

type Segment = [number, number, number, number]

/** 경사 방향 화살표. 끝점에 열린 V자 촉을 붙인다. */
function arrow(x1: number, y1: number, x2: number, y2: number): Segment[] {
  const length = Math.hypot(x2 - x1, y2 - y1) || 1
  const ux = (x2 - x1) / length
  const uy = (y2 - y1) / length
  const barb = (side: number): Segment => [
    x2,
    y2,
    x2 - ux * 8 - uy * 5 * side,
    y2 - uy * 8 + ux * 5 * side,
  ]
  return [[x1, y1, x2, y2], barb(1), barb(-1)]
}

/** 지붕 선. 맞배와 모임의 용마루는 긴 변과 평행하다. 평지붕은 선이 없다. */
export function roofLines(
  shape: RoofShape,
  width: number,
  height: number,
): Segment[] {
  const wide = width >= height
  const long = wide ? width : height
  const short = wide ? height : width
  // 긴 변을 가로로 놓고 계산한 좌표를, 세로가 긴 건물에서는 맞바꾼다.
  const turn = ([x1, y1, x2, y2]: Segment): Segment =>
    wide ? [x1, y1, x2, y2] : [y1, x1, y2, x2]
  const half = short / 2

  switch (shape) {
    case 'gable':
      return [
        [0, half, long, half] as Segment,
        ...[-1, 1].flatMap((side) =>
          arrow(
            long / 2,
            half + side * short * 0.1,
            long / 2,
            half + side * short * 0.28,
          ),
        ),
      ].map(turn)
    case 'hip': {
      const end = long - half
      return (
        [
          [half, half, end, half],
          [0, 0, half, half],
          [0, short, half, half],
          [long, 0, end, half],
          [long, short, end, half],
        ] as Segment[]
      ).map(turn)
    }
    // 외쪽은 건물의 아래쪽이 낮다.
    case 'shed':
      return [
        ...arrow(width / 2, height * 0.3, width / 2, height * 0.7),
        [0, height - 8, width, height - 8],
      ]
    case 'flat':
      return []
  }
}
