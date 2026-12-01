import type Konva from 'konva'
import { Circle, Ellipse, Group, Line, Rect, Shape } from 'react-konva'
import { libraryItem } from '../library'
import { isVertical } from '../objects'
import { SYMBOLS, type SymbolPart } from '../symbols'
import { COLORS, OUTLINE_WIDTH } from '../theme'
import type { DoorObject, FurnitureObject, PlanObject, Point } from '../types'

/** 가는 객체를 클릭할 수 있게 보장하는 최소 화면 폭(px) */
const MIN_HIT_WIDTH = 10

const flatten = (points: Point[]) => points.flatMap((p) => [p.x, p.y])

function DoorShape({ door }: { door: DoorObject }) {
  const radius = door.doorWidth
  const left = door.openDirection === 'left'
  const hingeX = door.x + (left ? 0 : radius)
  const startAngle = left ? 0 : Math.PI / 2

  const arc = (context: Konva.Context) =>
    context.arc(hingeX, door.y, radius, startAngle, startAngle + Math.PI / 2)

  const centerX = door.x + radius / 2
  const centerY = door.y + radius / 2

  const symbol = (
    <Shape
      stroke={COLORS.line}
      strokeWidth={OUTLINE_WIDTH}
      // 문짝 선과 90도 호
      sceneFunc={(context, shape) => {
        context.beginPath()
        context.moveTo(hingeX, door.y)
        context.lineTo(hingeX, door.y + radius)
        context.strokeShape(shape)
        context.beginPath()
        arc(context)
        context.strokeShape(shape)
      }}
      // 부채꼴 전체를 클릭 영역으로 쓴다.
      hitFunc={(context, shape) => {
        context.beginPath()
        context.moveTo(hingeX, door.y)
        arc(context)
        context.closePath()
        context.fillStrokeShape(shape)
      }}
    />
  )

  // 상자 중심을 축으로 돌리므로 기호와 클릭 영역이 같은 상자 안에 남는다.
  return (
    <Group
      x={centerX}
      y={centerY}
      offsetX={centerX}
      offsetY={centerY}
      rotation={door.rotation}
    >
      {symbol}
    </Group>
  )
}

function SymbolShape({ part }: { part: SymbolPart }) {
  const style = {
    stroke: COLORS.line,
    strokeWidth: part.strokeWidth,
    fill: part.fill,
  }
  switch (part.shape) {
    case 'rect':
      return (
        <Rect
          x={part.x}
          y={part.y}
          width={part.width}
          height={part.height}
          cornerRadius={part.radius}
          {...style}
        />
      )
    case 'line':
      return <Line points={part.points} {...style} />
    case 'polygon':
      return <Line points={part.points} closed {...style} />
    case 'circle':
      return <Circle x={part.x} y={part.y} radius={part.radius} {...style} />
    case 'ellipse':
      return (
        <Ellipse
          x={part.x}
          y={part.y}
          radiusX={part.radiusX}
          radiusY={part.radiusY}
          {...style}
        />
      )
  }
}

function FurnitureShape({ furniture }: { furniture: FurnitureObject }) {
  const item = libraryItem(furniture.symbol)
  const { hitHeight } = item

  // 설계도의 중심을 객체 영역의 중심에 맞추고 그 점을 축으로 돌린다.
  // 반전은 돌리기 전의 설계도를 좌우로 뒤집으므로 앞뒤 방향은 바뀌지 않는다.
  return (
    <Group
      x={furniture.x + furniture.width / 2}
      y={furniture.y + furniture.height / 2}
      offsetX={item.width / 2}
      offsetY={item.height / 2}
      rotation={furniture.rotation}
      scaleX={furniture.flipped ? -1 : 1}
    >
      {hitHeight && (
        // 화면에는 그리지 않고 클릭 영역만 넓힌다.
        <Shape
          sceneFunc={() => {}}
          hitFunc={(context, shape) => {
            context.beginPath()
            context.rect(0, (item.height - hitHeight) / 2, item.width, hitHeight)
            context.closePath()
            context.fillStrokeShape(shape)
          }}
        />
      )}
      {SYMBOLS[item.id].map((part, index) => (
        <SymbolShape key={index} part={part} />
      ))}
    </Group>
  )
}

interface ObjectShapeProps {
  object: PlanObject
  scale: number
}

export function ObjectShape({ object, scale }: ObjectShapeProps) {
  const hitWidth = MIN_HIT_WIDTH / scale

  switch (object.type) {
    case 'rect':
      return (
        <Rect
          x={object.x}
          y={object.y}
          width={object.width}
          height={object.height}
          fill={COLORS.fill}
          stroke={COLORS.line}
          strokeWidth={OUTLINE_WIDTH}
        />
      )
    case 'polygon':
      return (
        <Line
          points={flatten(object.points)}
          closed
          fill={COLORS.fill}
          stroke={COLORS.line}
          strokeWidth={OUTLINE_WIDTH}
        />
      )
    case 'wall':
      return (
        <Line
          points={flatten(object.points)}
          stroke={COLORS.line}
          strokeWidth={object.thickness}
          lineCap="round"
          hitStrokeWidth={Math.max(object.thickness, hitWidth)}
        />
      )
    case 'door':
      return <DoorShape door={object} />
    case 'window': {
      const { x, y, width, height } = object
      // 긴 방향을 따라가는 중심선
      const centerLine = isVertical(object.rotation)
        ? [x + width / 2, y, x + width / 2, y + height]
        : [x, y + height / 2, x + width, y + height / 2]
      return (
        <Group>
          <Rect
            x={object.x}
            y={object.y}
            width={object.width}
            height={object.height}
            fill={COLORS.background}
            stroke={COLORS.line}
            strokeWidth={OUTLINE_WIDTH}
            hitStrokeWidth={Math.max(OUTLINE_WIDTH, hitWidth)}
          />
          <Line
            points={centerLine}
            stroke={COLORS.line}
            strokeWidth={OUTLINE_WIDTH}
          />
        </Group>
      )
    }
    case 'furniture':
      return <FurnitureShape furniture={object} />
  }
}
