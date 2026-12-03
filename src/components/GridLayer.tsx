import type Konva from 'konva'
import { Layer, Rect, Shape } from 'react-konva'
import { useEditorStore } from '../store'
import { COLORS } from '../theme'

/** 이 칸 수마다 조금 진한 선을 긋는다. */
const MAJOR_EVERY = 5

/** 선 사이의 화면 간격(px)이 16보다 좁아지면 옅어지고 4에서 사라진다. */
const fade = (spacing: number) => Math.min(1, Math.max(0, (spacing - 4) / 12))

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

  /** 진한 선(major)이거나 나머지 선만 모아 긋는다. */
  const lines =
    (major: boolean) => (context: Konva.Context, shape: Konva.Shape) => {
      const wanted = (index: number) => (index % MAJOR_EVERY === 0) === major
      context.beginPath()
      for (let i = Math.floor(left / gridSize); i * gridSize <= right; i++) {
        if (!wanted(i)) continue
        context.moveTo(i * gridSize, top)
        context.lineTo(i * gridSize, bottom)
      }
      for (let i = Math.floor(top / gridSize); i * gridSize <= bottom; i++) {
        if (!wanted(i)) continue
        context.moveTo(left, i * gridSize)
        context.lineTo(right, i * gridSize)
      }
      context.strokeShape(shape)
    }

  const spacing = gridSize * view.scale
  const grids = [
    { major: false, stroke: COLORS.grid, opacity: fade(spacing) },
    {
      major: true,
      stroke: COLORS.gridMajor,
      opacity: fade(spacing * MAJOR_EVERY),
    },
  ]

  return (
    <Layer listening={false}>
      <Rect
        x={left}
        y={top}
        width={right - left}
        height={bottom - top}
        fill={COLORS.background}
      />
      {grids.map(({ major, stroke, opacity }) => (
        <Shape
          key={stroke}
          visible={gridVisible && opacity > 0}
          opacity={opacity}
          stroke={stroke}
          strokeWidth={hairline}
          perfectDrawEnabled={false}
          sceneFunc={lines(major)}
        />
      ))}
      <Rect
        width={canvas.width}
        height={canvas.height}
        stroke={COLORS.subLine}
        strokeWidth={hairline}
      />
    </Layer>
  )
}
