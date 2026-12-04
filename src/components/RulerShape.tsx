import { useEditorStore } from '../store'
import { lengthText } from '../units'
import { Circle, Group, Label, Line, Tag, Text } from 'react-konva'
import type { RulerDraft } from '../hooks/useCanvasInteraction'
import { COLORS } from '../theme'
import type { Point } from '../types'

const length = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)

/** 화면에서 늘 같은 크기인 수치 표. total은 총 길이라 색을 뒤집는다. */
function Value({
  at,
  value,
  scale,
  total,
}: {
  at: Point
  value: number
  scale: number
  total?: boolean
}) {
  const unit = useEditorStore((s) => s.project)
  return (
    <Label
      name={total ? 'ruler-total' : 'ruler-segment'}
      x={at.x}
      y={at.y}
      scaleX={1 / scale}
      scaleY={1 / scale}
      // 총 길이는 커서 오른쪽 아래, 구간 거리는 구간의 가운데에 둔다.
      offsetX={total ? -14 : 0}
      offsetY={total ? -14 : 0}
      ref={(label) => {
        if (!label || total) return
        label.offset({ x: label.width() / 2, y: label.height() / 2 })
      }}
    >
      <Tag
        fill={total ? COLORS.selection : COLORS.background}
        stroke={COLORS.selection}
        strokeWidth={1}
        cornerRadius={3}
      />
      <Text
        text={lengthText(value, unit)}
        fontSize={total ? 14 : 12}
        fontStyle={total ? 'bold' : 'normal'}
        padding={total ? 5 : 3}
        fill={total ? COLORS.background : COLORS.line}
      />
    </Label>
  )
}

/** 임시 거리 측정. 미리보기 층에만 그려 저장과 내보내기에 남지 않는다. */
export function RulerShape({
  ruler: { points, cursor },
  scale,
}: {
  ruler: RulerDraft
  scale: number
}) {
  const line = cursor ? [...points, cursor] : points
  const segments = line
    .slice(1)
    .map((end, i) => ({ start: line[i], end, value: length(line[i], end) }))
    // 커서가 마지막 점에 있으면 잴 것이 없다.
    .filter((segment) => segment.value > 0)
  const total = segments.reduce((sum, segment) => sum + segment.value, 0)

  return (
    <Group name="ruler">
      <Line
        points={line.flatMap((p) => [p.x, p.y])}
        stroke={COLORS.selection}
        strokeWidth={1.5 / scale}
        dash={[6 / scale, 4 / scale]}
      />
      {points.map((p, i) => (
        <Circle
          key={i}
          x={p.x}
          y={p.y}
          radius={3 / scale}
          fill={COLORS.background}
          stroke={COLORS.selection}
          strokeWidth={1 / scale}
        />
      ))}
      {segments.map(({ start, end, value }, i) => (
        <Value
          key={i}
          at={{ x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }}
          value={value}
          scale={scale}
        />
      ))}
      {segments.length > 0 && (
        <Value at={line[line.length - 1]} value={total} scale={scale} total />
      )}
    </Group>
  )
}
