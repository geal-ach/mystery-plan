/** 부품이 정한 점선(tight·long·even)의 간격 계산. 선의 양 끝이 모두 대시로 끝나게 간격을 고른다. */
import type { SymbolPart } from './symbols'

const TIGHT_DASH = 2
const TIGHT_GAP = 1.3
const LONG_DASH = 6
const LONG_GAP = 3.5
/** 곡선 길이를 어림할 때 한 마디를 나누는 수 */
const CURVE_STEPS = 24

/** 부품의 선 길이. 선과 곡선만 구한다. */
function partLength(part: SymbolPart): number | null {
  if (part.shape === 'line') {
    const [x1, y1, x2, y2] = part.points
    return Math.hypot(x2 - x1, y2 - y1)
  }
  if (part.shape === 'path') return pathLength(part.d)
  return null
}

/** 절대 좌표의 M, L, Q, C, Z만 쓰는 경로의 길이 */
function pathLength(d: string): number {
  const tokens = d.match(/[MLQCZ]|-?\d*\.?\d+/g) ?? []
  let total = 0
  let x = 0
  let y = 0
  let startX = 0
  let startY = 0
  let i = 0
  const num = () => Number(tokens[i++])
  const walk = (point: (t: number) => [number, number]) => {
    let [px, py] = [x, y]
    for (let step = 1; step <= CURVE_STEPS; step++) {
      const [qx, qy] = point(step / CURVE_STEPS)
      total += Math.hypot(qx - px, qy - py)
      ;[px, py] = [qx, qy]
    }
  }
  while (i < tokens.length) {
    const command = tokens[i++]
    if (command === 'M') {
      x = startX = num()
      y = startY = num()
    } else if (command === 'L') {
      const nx = num()
      const ny = num()
      total += Math.hypot(nx - x, ny - y)
      ;[x, y] = [nx, ny]
    } else if (command === 'Q') {
      const [cx, cy, nx, ny] = [num(), num(), num(), num()]
      const [x0, y0] = [x, y]
      walk((t) => [
        (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t ** 2 * nx,
        (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t ** 2 * ny,
      ])
      ;[x, y] = [nx, ny]
    } else if (command === 'C') {
      const [c1x, c1y, c2x, c2y, nx, ny] = [
        num(),
        num(),
        num(),
        num(),
        num(),
        num(),
      ]
      const [x0, y0] = [x, y]
      walk((t) => {
        const u = 1 - t
        return [
          u ** 3 * x0 + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t ** 3 * nx,
          u ** 3 * y0 + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t ** 3 * ny,
        ]
      })
      ;[x, y] = [nx, ny]
    } else if (command === 'Z') {
      total += Math.hypot(startX - x, startY - y)
      ;[x, y] = [startX, startY]
    }
  }
  return total
}

/** 길이에 꼭 맞는 [대시, 간격]. 선이 너무 짧아 맞출 수 없으면 기본 간격을 쓴다. */
function fitDash(
  part: SymbolPart,
  dash: number,
  gap: number,
): [number, number] {
  const length = partLength(part)
  if (!length) return [dash, gap]
  const dashes = Math.max(2, Math.round((length + gap) / (dash + gap)))
  const fitted = (length - dashes * dash) / (dashes - 1)
  return fitted > 0 ? [dash, fitted] : [dash, gap]
}

/**
 * 부품이 정한 점선. tight는 짧고 촘촘하게, long은 길게(둘 다 선 길이에 맞춰 간격을 고름),
 * even은 길게 하되 간격을 그대로 둔다. 어느 것도 아니면 undefined.
 */
export function customDash(part: SymbolPart): [number, number] | undefined {
  if (part.dash) return part.dash
  if (part.tight) return fitDash(part, TIGHT_DASH, TIGHT_GAP)
  if (part.long) return fitDash(part, LONG_DASH, LONG_GAP)
  if (part.even) return [LONG_DASH, LONG_GAP]
  return undefined
}
