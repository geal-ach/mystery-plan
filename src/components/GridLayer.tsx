import { Layer, Rect, Shape } from 'react-konva'
import { useEditorStore } from '../store'
import { COLORS } from '../theme'

/** 배경, 보이는 영역 전체의 격자, 도면 경계를 그린다. */
export function GridLayer() {
  const view = useEditorStore((s) => s.view)
  const viewport = useEditorStore((s) => s.viewport)
  const { canvas, gridSize } = useEditorStore((s) => s.project)
  const gridVisible = useEditorStore((s) => s.gridVisible)

  // 화면에 보이는 도면 좌표 범위
  const left = -view.x / view.scale
  const top = -view.y / view.scale
  const right = left + viewport.width / view.scale
  const bottom = top + viewport.height / view.scale
  const hairline = 1 / view.scale

  return (
    <Layer listening={false}>
      <Rect
        x={left}
        y={top}
        width={right - left}
        height={bottom - top}
        fill={COLORS.background}
      />
      <Shape
        visible={gridVisible}
        stroke={COLORS.grid}
        strokeWidth={hairline}
        perfectDrawEnabled={false}
        sceneFunc={(context, shape) => {
          context.beginPath()
          for (
            let x = Math.floor(left / gridSize) * gridSize;
            x <= right;
            x += gridSize
          ) {
            context.moveTo(x, top)
            context.lineTo(x, bottom)
          }
          for (
            let y = Math.floor(top / gridSize) * gridSize;
            y <= bottom;
            y += gridSize
          ) {
            context.moveTo(left, y)
            context.lineTo(right, y)
          }
          context.strokeShape(shape)
        }}
      />
      <Rect
        width={canvas.width}
        height={canvas.height}
        stroke={COLORS.subLine}
        strokeWidth={hairline}
      />
    </Layer>
  )
}
