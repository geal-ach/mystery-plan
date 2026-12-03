import { Circle, Group, Layer, Line, Rect } from 'react-konva'
import type { Box, SnapLines } from '../geometry'
import type { PolygonDraft } from '../hooks/useCanvasInteraction'
import { useEditorStore } from '../store'
import { COLORS } from '../theme'
import type { PlanObject } from '../types'
import { ObjectShape } from './ObjectShape'

interface PreviewLayerProps {
  draft: PlanObject | null
  polygon: PolygonDraft | null
  /** 커서 위치에 놓일 객체 */
  ghost: PlanObject | null
  /** 끌고 있는 범위 선택 상자 */
  selectionBox: Box | null
  /** 붙임 안내선을 그을 자리 */
  guides: SnapLines | null
}

/** 아직 확정하지 않은 도형 */
export function PreviewLayer({
  draft,
  polygon,
  ghost,
  selectionBox,
  guides,
}: PreviewLayerProps) {
  const scale = useEditorStore((s) => s.view.scale)
  const canvas = useEditorStore((s) => s.project.canvas)
  const guideStyle = {
    name: 'snap-guide',
    stroke: COLORS.selection,
    strokeWidth: 1 / scale,
  }

  let polygonShapes = null
  if (polygon) {
    const { points, cursor } = polygon
    const path = cursor ? [...points, cursor] : points
    const first = points[0]
    const last = path[path.length - 1]

    polygonShapes = (
      <>
        {/* 찍은 점들과 커서까지의 선 */}
        <Line
          points={path.flatMap((p) => [p.x, p.y])}
          stroke={COLORS.line}
          strokeWidth={2}
        />
        {/* 첫 점까지의 닫는 선 */}
        <Line
          points={[last.x, last.y, first.x, first.y]}
          stroke={COLORS.subLine}
          strokeWidth={1 / scale}
          dash={[4 / scale, 4 / scale]}
        />
        <Circle
          x={first.x}
          y={first.y}
          radius={4 / scale}
          fill={COLORS.background}
          stroke={COLORS.line}
          strokeWidth={1 / scale}
        />
      </>
    )
  }

  return (
    <Layer listening={false}>
      {draft && (
        <Group opacity={0.6}>
          <ObjectShape object={draft} scale={scale} />
        </Group>
      )}
      {polygonShapes}
      {ghost && (
        <Group name="placement-ghost" opacity={0.45}>
          <ObjectShape object={ghost} scale={scale} />
        </Group>
      )}
      {selectionBox && (
        <Rect
          name="range-box"
          {...selectionBox}
          stroke={COLORS.selection}
          strokeWidth={1 / scale}
          dash={[4 / scale, 4 / scale]}
        />
      )}
      {/* 도면 끝에서 끝까지 긋는다. */}
      {guides?.x.map((x) => (
        <Line key={`x${x}`} points={[x, 0, x, canvas.height]} {...guideStyle} />
      ))}
      {guides?.y.map((y) => (
        <Line key={`y${y}`} points={[0, y, canvas.width, y]} {...guideStyle} />
      ))}
    </Layer>
  )
}
