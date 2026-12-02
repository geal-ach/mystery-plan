import type Konva from 'konva'
import type { ReactNode } from 'react'
import { Circle, Ellipse, Group, Line, Rect, Shape } from 'react-konva'
import { libraryItem } from '../library'
import { isVertical } from '../objects'
import { SYMBOLS, type SymbolPart } from '../symbols'
import { COLORS, DETAIL_WIDTH, OUTLINE_WIDTH } from '../theme'
import type {
  DoorObject,
  FurnitureObject,
  PlanObject,
  Point,
  WallObject,
} from '../types'

/** 가는 객체를 클릭할 수 있게 보장하는 최소 화면 폭(px) */
const MIN_HIT_WIDTH = 10

const flatten = (points: Point[]) => points.flatMap((p) => [p.x, p.y])

const lineStyle = { stroke: COLORS.line, strokeWidth: OUTLINE_WIDTH }

/** 문 종류별 기호. 방향 0, 반전 없음 기준으로 0~width, 0~depth 상자 안에 그린다. */
function DoorSymbol({ door }: { door: DoorObject }) {
  const { doorWidth: w } = door
  const depth = door.rotation % 180 === 0 ? door.height : door.width

  switch (door.kind) {
    case 'double': {
      // 잎 하나는 문틀 길이의 절반이다. 양쪽 끝에서 열려 가운데에서 만난다.
      const leaf = w / 2
      const arc = (hingeX: number, from: number) => (context: Konva.Context) =>
        context.arc(hingeX, 0, leaf, from, from + Math.PI / 2)
      return (
        <Shape
          {...lineStyle}
          sceneFunc={(context, shape) => {
            for (const [hingeX, from] of [
              [0, 0],
              [w, Math.PI / 2],
            ]) {
              context.beginPath()
              context.moveTo(hingeX, 0)
              context.lineTo(hingeX, leaf)
              context.strokeShape(shape)
              context.beginPath()
              arc(hingeX, from)(context)
              context.strokeShape(shape)
            }
          }}
          // 두 부채꼴 사이가 비지 않도록 상자 전체를 클릭 영역으로 쓴다.
          hitFunc={(context, shape) => {
            context.beginPath()
            context.rect(0, 0, w, leaf)
            context.closePath()
            context.fillStrokeShape(shape)
          }}
        />
      )
    }
    case 'sliding':
      // 벽 띠를 두 줄로 나누고 판 두 개가 가운데에서 겹치게 어긋나 놓는다.
      return (
        <>
          <Rect
            width={w}
            height={depth}
            fill={COLORS.background}
            {...lineStyle}
          />
          <Rect
            x={0}
            y={0}
            width={w * 0.6}
            height={depth / 2}
            fill={COLORS.fill}
            {...lineStyle}
          />
          <Rect
            x={w * 0.4}
            y={depth / 2}
            width={w * 0.6}
            height={depth / 2}
            fill={COLORS.fill}
            {...lineStyle}
          />
        </>
      )
    case 'folding':
      return (
        <>
          <Rect width={w} height={depth} fill="transparent" />
          <Line
            points={[0, 0, w / 4, depth, w / 2, 0, (w * 3) / 4, depth, w, 0]}
            lineJoin="round"
            {...lineStyle}
          />
        </>
      )
    default: {
      // 여닫이: 문짝 선과 90도 호. 부채꼴 전체를 클릭 영역으로 쓴다.
      const arc = (context: Konva.Context) =>
        context.arc(0, 0, w, 0, Math.PI / 2)
      return (
        <Shape
          {...lineStyle}
          sceneFunc={(context, shape) => {
            context.beginPath()
            context.moveTo(0, 0)
            context.lineTo(0, w)
            context.strokeShape(shape)
            context.beginPath()
            arc(context)
            context.strokeShape(shape)
          }}
          hitFunc={(context, shape) => {
            context.beginPath()
            context.moveTo(0, 0)
            arc(context)
            context.closePath()
            context.fillStrokeShape(shape)
          }}
        />
      )
    }
  }
}

function DoorShape({ door }: { door: DoorObject }) {
  const depth = door.rotation % 180 === 0 ? door.height : door.width
  // 상자 중심을 축으로 돌리므로 기호와 클릭 영역이 같은 상자 안에 남는다.
  // 반전은 돌리기 전의 기호를 좌우로 뒤집는다.
  return (
    <Group
      x={door.x + door.width / 2}
      y={door.y + door.height / 2}
      offsetX={door.doorWidth / 2}
      offsetY={depth / 2}
      rotation={door.rotation}
      scaleX={door.openDirection === 'right' ? -1 : 1}
    >
      <DoorSymbol door={door} />
    </Group>
  )
}

/** 벽 띠 안쪽에 그리는 재료 해칭. 벽을 따라가는 좌표계에서 띠 영역으로 자른다. */
function WallHatch({ wall }: { wall: WallObject }) {
  const [a, b] = wall.points
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  const half = wall.thickness / 2
  const style = { stroke: COLORS.background, strokeWidth: DETAIL_WIDTH }
  const parts: ReactNode[] = []

  if (wall.material === 'brick') {
    // 45도 사선을 20px 간격으로
    for (let s = -2 * half; s < length; s += 20) {
      parts.push(
        <Line key={s} points={[s, -half, s + 2 * half, half]} {...style} />,
      )
    }
  } else if (wall.material === 'concrete') {
    // 20px 격자로 어긋나게 찍은 점. 띠 안에 완전히 들어오는 줄만 쓴다.
    const rows = Math.floor((half - 1) / 20)
    for (let row = -rows; row <= rows; row++) {
      const shift = Math.abs(row) % 2 ? 10 : 0
      for (let x = 10 + shift; x < length - 1; x += 20) {
        parts.push(
          <Circle
            key={`${row}:${x}`}
            x={x}
            y={row * 20}
            radius={1}
            fill={COLORS.background}
          />,
        )
      }
    }
  } else if (wall.material === 'block') {
    // 가운데 가로선과 40px 간격의 세로 줄눈
    parts.push(<Line key="c" points={[0, 0, length, 0]} {...style} />)
    for (let x = 40; x < length; x += 40) {
      parts.push(<Line key={x} points={[x, -half, x, half]} {...style} />)
    }
  }

  return (
    <Group
      x={a.x}
      y={a.y}
      rotation={(Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI}
      clipX={0}
      clipY={-half}
      clipWidth={length}
      clipHeight={wall.thickness}
      listening={false}
    >
      {parts}
    </Group>
  )
}

function WallShape({ wall, hitWidth }: { wall: WallObject; hitWidth: number }) {
  return (
    <>
      <Line
        points={flatten(wall.points)}
        stroke={COLORS.line}
        strokeWidth={wall.thickness}
        lineCap="round"
        hitStrokeWidth={Math.max(wall.thickness, hitWidth)}
      />
      {wall.material !== 'plain' && <WallHatch wall={wall} />}
    </>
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
        <WallShape wall={object} hitWidth={hitWidth} />
      )
    case 'door':
      return <DoorShape door={object} />
    case 'window': {
      const { x, y, width, height } = object
      const vertical = isVertical(object.rotation)
      const length = vertical ? height : width
      const depth = vertical ? width : height
      // 긴 방향을 따라가는 중심선
      const centerLine = vertical
        ? [x + width / 2, y, x + width / 2, y + height]
        : [x, y + height / 2, x + width, y + height / 2]
      if (object.kind === 'casement') {
        // 상자 중심을 축으로 돌린다. 가운데 기둥선과 열린 짝을 나타내는 사선 둘
        const half = length / 2
        return (
          <Group
            x={x + width / 2}
            y={y + height / 2}
            offsetX={half}
            offsetY={depth / 2}
            rotation={object.rotation}
          >
            <Rect
              width={length}
              height={depth}
              fill={COLORS.background}
              stroke={COLORS.line}
              strokeWidth={OUTLINE_WIDTH}
              hitStrokeWidth={Math.max(OUTLINE_WIDTH, hitWidth)}
            />
            <Line
              points={[half, 0, half, depth]}
              stroke={COLORS.line}
              strokeWidth={OUTLINE_WIDTH}
            />
            <Line
              points={[0, 0, half, depth / 2, length, 0]}
              stroke={COLORS.line}
              strokeWidth={OUTLINE_WIDTH}
            />
          </Group>
        )
      }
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
