import { Group, Layer, Rect } from 'react-konva'
import type { MovePreview } from '../hooks/useCanvasInteraction'
import { drawOrder } from '../objects'
import { useEditorStore } from '../store'
import { COLORS } from '../theme'
import type { PlanObject, Point } from '../types'
import { ObjectShape } from './ObjectShape'

/** 선택 상자와 객체 사이의 화면 간격(px) */
const SELECTION_GAP = 4
const NO_OFFSET: Point = { x: 0, y: 0 }

interface SelectionBoxProps {
  object: PlanObject
  offset: Point
  scale: number
}

function SelectionBox({ object, offset, scale }: SelectionBoxProps) {
  // 벽은 경계 상자의 높이나 너비가 0일 수 있어 두께만큼 넓힌다.
  const half = object.type === 'wall' ? object.thickness / 2 : 0
  const gap = half + SELECTION_GAP / scale

  return (
    <Rect
      name="selection-box"
      x={object.x + offset.x - gap}
      y={object.y + offset.y - gap}
      width={object.width + gap * 2}
      height={object.height + gap * 2}
      stroke={COLORS.subLine}
      strokeWidth={1 / scale}
      dash={[4 / scale, 4 / scale]}
      listening={false}
    />
  )
}

/** 그리기 순서대로 객체를 그리고 선택 상자를 맨 위에 둔다. */
export function ObjectsLayer({
  movePreview,
}: {
  movePreview: MovePreview | null
}) {
  const objects = useEditorStore((s) => s.objects)
  const selectedId = useEditorStore((s) => s.selectedId)
  const scale = useEditorStore((s) => s.view.scale)
  const selected = objects.find((object) => object.id === selectedId)

  const offsetOf = (id: string) =>
    movePreview?.id === id ? movePreview.delta : NO_OFFSET

  return (
    <Layer>
      {drawOrder(objects).map((object) => (
        <Group
          key={object.id}
          id={object.id}
          name="plan-object"
          x={offsetOf(object.id).x}
          y={offsetOf(object.id).y}
        >
          <ObjectShape object={object} scale={scale} />
        </Group>
      ))}
      {selected && (
        <SelectionBox
          object={selected}
          offset={offsetOf(selected.id)}
          scale={scale}
        />
      )}
    </Layer>
  )
}
