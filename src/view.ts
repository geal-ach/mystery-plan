import type { Point, Size, View } from './types'

export const MIN_SCALE = 0.1
export const MAX_SCALE = 4
const FIT_PADDING = 40

const clampScale = (scale: number) =>
  Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale))

/** anchor(화면 좌표) 아래의 도면 지점을 고정한 채 배율을 바꾼다. */
export function zoomAt(view: View, anchor: Point, factor: number): View {
  const scale = clampScale(view.scale * factor)
  const ratio = scale / view.scale
  return {
    scale,
    x: anchor.x - (anchor.x - view.x) * ratio,
    y: anchor.y - (anchor.y - view.y) * ratio,
  }
}

/** 도면 전체가 화면 가운데에 들어오는 변환을 구한다. */
export function fitView(canvas: Size, viewport: Size): View {
  const scale = clampScale(
    Math.min(
      (viewport.width - FIT_PADDING * 2) / canvas.width,
      (viewport.height - FIT_PADDING * 2) / canvas.height,
    ),
  )
  return {
    scale,
    x: (viewport.width - canvas.width * scale) / 2,
    y: (viewport.height - canvas.height * scale) / 2,
  }
}
