import { numberFontSize } from '../markers'
import {
  borderPaint,
  borderStrokeWidth,
  calloutFont,
  dotRadius,
  endOf,
  isRoundLabel,
  leaderArrow,
  leaderStroke,
  leaderStrokeWidth,
  noteText,
} from '../callout'
import { conduitSides, conduitWidth } from '../conduit'
import { customDash } from '../dash'
import { useEditorStore } from '../store'
import type Konva from 'konva'
import { Fragment, useEffect, type ReactNode } from 'react'
import {
  Wedge,
  Circle,
  Ellipse,
  Group,
  Line,
  Path,
  Rect,
  Shape,
  Text,
} from 'react-konva'
import { paintColor, readableOn } from '../colors'
import { footSize, footsteps } from '../footpath'
import {
  canHaveFloor,
  type FloorArea,
  floorLines,
  GROUT_WIDTH,
  groutBase,
} from '../floor'
import {
  arrowHeads,
  ROUTE_DASH,
  routeLabel,
  routeLabelFont,
  routeLine,
  routeWidth,
  START_RADIUS,
} from '../route'
import {
  pointToward,
  sightAngle,
  sightDistance,
  sightLabel,
  SIGHT_CENTER_RADIUS,
  SIGHT_OPACITY,
  SIGHT_TICK,
} from '../sight'
import {
  dimensionArrows,
  dimensionEnds,
  dimensionFont,
  dimensionLabel,
  extensionLines,
} from '../dimension'
import { libraryItem } from '../library'
import {
  BODY_SHAPES,
  BODY_SIZE,
  HEAD_RADIUS,
  scalePath,
} from '../markerShapes'
import { DEFAULT_ARROW_LENGTH, footprintStyle } from '../markers'
import { boundsOf, isVertical, wallGaps } from '../objects'
import { ROOF_FONT_SIZE, roofLines } from '../roof'
import {
  hasPaintedFace,
  isPainted,
  symbolParts,
  type SymbolPart,
} from '../symbols'
import {
  fontFamily,
  LINE_HEIGHT,
  loadTextFont,
  textBoxLayout,
  textSize,
  useFontVersion,
} from '../text'
import {
  COLORS,
  DETAIL_WIDTH,
  EVIDENCE_COLOR,
  OUTLINE_WIDTH,
} from '../theme'
import {
  walkwayEnds,
  walkwayLine,
  walkwayOutline,
  walkwayWidth,
} from '../walkway'
import { visibleArea } from '../occlusion'
import { BLOOD_COLOR, BLOOD_PATTERNS, BLOOD_SIZE } from '../traceShapes'
import type {
  BloodMarkerObject,
  BodyMarkerObject,
  DoorObject,
  EvidenceMarkerObject,
  FootpathObject,
  RouteObject,
  WalkwayObject,
  ConduitObject,
  CalloutObject,
  DimensionObject,
  SightObject,
  FootprintMarkerObject,
  FurnitureObject,
  MarkerObject,
  PlanObject,
  Point,
  Size,
  TextBoxObject,
  TextObject,
  WallObject,
  WindowObject,
} from '../types'

/** 가는 객체를 클릭할 수 있게 보장하는 최소 화면 폭(px) */
const MIN_HIT_WIDTH = 10
/** 이동 경로와 치수선의 선이 눌리는 폭(화면 px). 선에서 양쪽 6px이다. */
const PATH_HIT_WIDTH = 12

/**
 * 화면 px를 도면 길이로 바꾼다. 배율은 그릴 때 읽으므로, 확대·축소해도 객체를
 * 다시 렌더하지 않는다.
 */
const fromScreen = (node: Konva.Node, px: number) =>
  px / (node.getStage()?.scaleX() ?? 1)

/**
 * 선이 눌리는 폭을 화면에서 px, 도면에서 min 이상으로 둔다. ref로 건다.
 * hitStrokeWidth는 판정 그림을 그릴 때마다 불린다.
 */
const screenHit =
  (px: number, min = 0) =>
  (shape: Konva.Shape | null) => {
    if (!shape) return
    shape.hitStrokeWidth = (() =>
      Math.max(min, fromScreen(shape, px))) as typeof shape.hitStrokeWidth
  }

const flatten = (points: Point[]) => points.flatMap((p) => [p.x, p.y])

/** 객체에 고른 선 색. 없으면 기본색이다. 선 투명도를 입힌다. */
const lineColor = (object: PlanObject) =>
  paintColor(object.strokeColor ?? COLORS.line, object.strokeOpacity)

/** 객체의 외곽선 두께 */
const lineWidth = (object: PlanObject) => object.strokeWidth ?? OUTLINE_WIDTH

/** 면의 색. 고른 채우기 색이 없으면 base이고, 채우기 투명도를 입힌다. */
const faceColor = (object: PlanObject, base: string) =>
  paintColor(object.fillColor ?? base, object.fillOpacity)

/** 문 종류별 기호. 방향 0, 반전 없음 기준으로 0~width, 0~depth 상자 안에 그린다. */
function DoorSymbol({ door }: { door: DoorObject }) {
  const { doorWidth: w } = door
  const depth = door.rotation % 180 === 0 ? door.height : door.width
  const lineStyle = { stroke: lineColor(door), strokeWidth: lineWidth(door) }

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
            fill={faceColor(door, COLORS.background)}
            {...lineStyle}
          />
          <Rect
            x={0}
            y={0}
            width={w * 0.6}
            height={depth / 2}
            fill={faceColor(door, COLORS.fill)}
            {...lineStyle}
          />
          <Rect
            x={w * 0.4}
            y={depth / 2}
            width={w * 0.6}
            height={depth / 2}
            fill={faceColor(door, COLORS.fill)}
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

/** 벽 하나에 그리는 해칭 무늬의 상한. 넘는 부분은 무늬 없이 둔다. */
const MAX_HATCH = 500

/** 벽 띠 안쪽에 그리는 재료 해칭. 벽을 따라가는 좌표계에서 띠 영역으로 자른다. */
function WallHatch({ wall }: { wall: WallObject }) {
  const [a, b] = wall.points
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  const half = wall.thickness / 2
  const style = { stroke: COLORS.background, strokeWidth: DETAIL_WIDTH }
  const parts: ReactNode[] = []

  if (wall.material === 'brick') {
    // 45도 사선을 20px 간격으로
    for (let s = -2 * half; s < length && parts.length < MAX_HATCH; s += 20) {
      parts.push(
        <Line key={s} points={[s, -half, s + 2 * half, half]} {...style} />,
      )
    }
  } else if (wall.material === 'concrete') {
    // 20px 격자로 어긋나게 찍은 점. 띠 안에 완전히 들어오는 줄만 쓴다.
    const rows = Math.floor((half - 1) / 20)
    for (let row = -rows; row <= rows && parts.length < MAX_HATCH; row++) {
      const shift = Math.abs(row) % 2 ? 10 : 0
      for (
        let x = 10 + shift;
        x < length - 1 && parts.length < MAX_HATCH;
        x += 20
      ) {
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
    for (let x = 40; x < length && parts.length < MAX_HATCH; x += 40) {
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
      // 무늬도 벽선과 함께 옅어진다.
      opacity={(wall.strokeOpacity ?? 100) / 100}
      listening={false}
    >
      {parts}
    </Group>
  )
}

/** 문 구간을 뺀 나머지만 남기는 자르기 영역. 문은 가로·세로 벽에만 걸린다. */
function openingClip(wall: WallObject, gaps: [number, number][]) {
  const [a, b] = wall.points
  const horizontal = a.y === b.y
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  const sign = Math.sign(horizontal ? b.x - a.x : b.y - a.y)
  return (context: Konva.Context, group: Konva.Node) => {
    // 선과 클릭 영역이 잘리지 않게 넉넉히 남긴다.
    const reach = Math.max(wall.thickness, fromScreen(group, MIN_HIT_WIDTH))
    // 남는 구간의 시작과 끝. 둥근 끝이 잘리지 않게 양 끝은 reach만큼 넓힌다.
    const edges = [-reach, ...gaps.flat(), length + reach]
    for (let i = 0; i < edges.length; i += 2) {
      const size = edges[i + 1] - edges[i]
      if (size <= 0) continue
      const start = sign > 0 ? edges[i] : -edges[i + 1]
      if (horizontal) context.rect(a.x + start, a.y - reach, size, reach * 2)
      else context.rect(a.x - reach, a.y + start, reach * 2, size)
    }
  }
}

function WallShape({
  wall,
  doors,
}: {
  wall: WallObject
  doors: DoorObject[]
}) {
  const gaps = wallGaps(wall, doors)

  return (
    <Group
      // 속성을 undefined로 두면 앞서 준 자르기가 지워져 벽선이 돌아온다.
      clipFunc={gaps.length ? openingClip(wall, gaps) : undefined}
    >
      <Line
        points={flatten(wall.points)}
        stroke={lineColor(wall)}
        strokeWidth={wall.thickness}
        lineCap={wall.cap ?? 'round'}
        ref={screenHit(MIN_HIT_WIDTH, wall.thickness)}
      />
      {wall.material !== 'plain' && <WallHatch wall={wall} />}
    </Group>
  )
}

/**
 * 부품을 칠할 색. 칠해진 면(검정·회색)은 채우기 색을 따르고, 고르지 않으면
 * 검은 면은 선 색이다. 칠해진 면이 있는 기호의 흰 면은 늘 희다.
 * 외곽선은 채우기 색과 상관없이 선 색이다.
 */
function partFill(part: SymbolPart, furniture: FurnitureObject) {
  if (!part.fill) return undefined
  // 작은 부품은 제 색을 지키고, 검으면 선 색을 따른다.
  if (part.role === 'trim') {
    return part.fill === COLORS.line ? lineColor(furniture) : part.fill
  }
  if (isPainted(part)) {
    return part.fill === COLORS.line && !furniture.fillColor
      ? lineColor(furniture)
      : faceColor(furniture, part.fill)
  }
  return hasPaintedFace(furniture.symbol)
    ? part.fill
    : faceColor(furniture, part.fill)
}

const SYMBOL_DASH = [5, 4]
/** 짧은 선용 촘촘한 점선 */
const FINE_DASH = [2.5, 2]

/** 기호 안의 글자. 반전과 회전을 되돌려 늘 바로 읽히게 한다. */
function SymbolText({
  part,
  furniture,
}: {
  part: Extract<SymbolPart, { shape: 'text' }>
  furniture: FurnitureObject
}) {
  const fontVersion = useFontVersion()
  const flip = furniture.flipped ? -1 : 1
  const width = part.size * part.text.length * 2
  return (
    <Group
      x={part.x}
      y={part.y}
      scaleX={flip}
      rotation={-furniture.rotation * flip}
    >
      <Text
        key={fontVersion}
        x={-width / 2}
        y={-part.size / 2}
        width={width}
        text={part.text}
        fontFamily={fontFamily('suit')}
        fontSize={part.size}
        align="center"
        wrap="none"
        fill={lineColor(furniture)}
      />
    </Group>
  )
}

function SymbolShape({
  part,
  furniture,
}: {
  part: SymbolPart
  furniture: FurnitureObject
}) {
  const style = part.hit
    ? // 보이지 않는 클릭 영역: 그려지지 않지만 눌러서 고를 수 있다.
      { fill: 'transparent', strokeEnabled: false }
    : {
        stroke: lineColor(furniture),
        // 세부선을 포함한 모든 선이 외곽선 두께에 비례한다.
        strokeWidth: (part.strokeWidth * lineWidth(furniture)) / OUTLINE_WIDTH,
        fill: partFill(part, furniture),
        dash: part.dashed
          ? (customDash(part) ?? (part.fine ? FINE_DASH : SYMBOL_DASH))
          : undefined,
        fillRule: part.evenOdd ? ('evenodd' as const) : undefined,
      }
  switch (part.shape) {
    case 'text':
      return <SymbolText part={part} furniture={furniture} />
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
      return <Line points={part.points} lineCap={part.cap} {...style} />
    case 'polygon':
      return <Line points={part.points} closed {...style} />
    case 'path':
      return <Path data={part.d} lineJoin="round" {...style} />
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

/**
 * 설계도 부품을 가로·세로 배율로 늘린다. 좌표만 바꾸므로 선 굵기는 그대로다.
 * 배율이 다르면 원은 타원이 된다.
 */
function scalePart(
  part: SymbolPart,
  sx: number,
  sy: number,
  baseWidth: number,
): SymbolPart {
  if (sx === 1 && sy === 1) return part
  if (part.shape === 'rect' && part.scale) {
    // 늘어난 가로 길이. 세로는 그대로 둔다.
    const extra = (sx - 1) * baseWidth
    return part.scale === 'grow'
      ? { ...part, width: part.width + extra }
      : { ...part, x: part.x + extra / 2 }
  }
  const small = Math.min(sx, sy)
  switch (part.shape) {
    case 'text':
      return {
        ...part,
        x: part.x * sx,
        y: part.y * sy,
        size: part.size * small,
      }
    case 'rect':
      return {
        ...part,
        x: part.x * sx,
        y: part.y * sy,
        width: part.width * sx,
        height: part.height * sy,
        radius: part.radius && part.radius * small,
      }
    case 'line': {
      const [x1, y1, x2, y2] = part.points
      return { ...part, points: [x1 * sx, y1 * sy, x2 * sx, y2 * sy] }
    }
    case 'polygon':
      return {
        ...part,
        points: part.points.map((v, i) => v * (i % 2 ? sy : sx)),
      }
    case 'path': {
      // 숫자는 모두 x, y 차례의 좌표다.
      let index = 0
      return {
        ...part,
        d: part.d.replace(/-?\d+(\.\d+)?/g, (v) =>
          String(Number(v) * (index++ % 2 ? sy : sx)),
        ),
      }
    }
    case 'circle': {
      const { radius, ...rest } = part
      return {
        ...rest,
        shape: 'ellipse',
        x: part.x * sx,
        y: part.y * sy,
        radiusX: radius * sx,
        radiusY: radius * sy,
      }
    }
    case 'ellipse':
      return {
        ...part,
        x: part.x * sx,
        y: part.y * sy,
        radiusX: part.radiusX * sx,
        radiusY: part.radiusY * sy,
      }
  }
}

/** 건물의 지붕 선. 채우기 색과 상관없이 선 색의 세부선이다. */
function Roof({
  furniture,
  width,
  height,
}: {
  furniture: FurnitureObject
  width: number
  height: number
}) {
  const { roof, rotation } = furniture
  const fontVersion = useFontVersion()
  if (!roof) return null
  const color = lineColor(furniture)
  const strokeWidth = (DETAIL_WIDTH * lineWidth(furniture)) / OUTLINE_WIDTH
  return (
    <>
      {roofLines(roof, width, height).map((points, index) => (
        <Line
          key={index}
          points={points}
          stroke={color}
          strokeWidth={strokeWidth}
        />
      ))}
      {roof === 'flat' && (
        // 건물을 돌려도 글자는 바로 선다.
        <Group x={width / 2} y={height / 2} rotation={-rotation}>
          <Text
            key={fontVersion}
            x={-width / 2}
            y={-ROOF_FONT_SIZE / 2}
            width={width}
            text="평지붕"
            fontFamily={fontFamily('suit')}
            fontSize={ROOF_FONT_SIZE}
            align="center"
            wrap="none"
            fill={color}
          />
        </Group>
      )}
    </>
  )
}

/**
 * 도면 좌표를 물건 안쪽 좌표로 옮긴다. 물건은 중심을 축으로 돌리고
 * 반전은 돌리기 전 설계도를 좌우로 뒤집는다.
 */
function worldToLocal(
  furniture: FurnitureObject,
  width: number,
  height: number,
): Matrix {
  const angle = (furniture.rotation * Math.PI) / 180
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const flip = furniture.flipped ? -1 : 1
  const cx = furniture.x + furniture.width / 2
  const cy = furniture.y + furniture.height / 2
  return [
    flip * cos,
    -sin,
    flip * sin,
    cos,
    width / 2 - flip * (cos * cx + sin * cy),
    height / 2 + sin * cx - cos * cy,
  ]
}

function FurnitureShape({ furniture }: { furniture: FurnitureObject }) {
  const item = libraryItem(furniture.symbol)
  // 크기를 바꾼 물건은 돌리기 전 기준의 가로·세로 배율로 설계도를 늘린다.
  const turned = isVertical(furniture.rotation)
  const width = turned ? furniture.height : furniture.width
  const height = turned ? furniture.width : furniture.height
  const sx = width / item.width
  const sy = height / item.height
  const hitHeight = item.hitHeight && item.hitHeight * sy

  // 설계도의 중심을 객체 영역의 중심에 맞추고 그 점을 축으로 돌린다.
  // 반전은 돌리기 전의 설계도를 좌우로 뒤집으므로 앞뒤 방향은 바뀌지 않는다.
  return (
    <Group
      x={furniture.x + furniture.width / 2}
      y={furniture.y + furniture.height / 2}
      offsetX={width / 2}
      offsetY={height / 2}
      rotation={furniture.rotation}
      scaleX={furniture.flipped ? -1 : 1}
    >
      {hitHeight && (
        // 화면에는 그리지 않고 클릭 영역만 넓힌다.
        <Shape
          sceneFunc={() => {}}
          hitFunc={(context, shape) => {
            context.beginPath()
            context.rect(0, (height - hitHeight) / 2, width, hitHeight)
            context.closePath()
            context.fillStrokeShape(shape)
          }}
        />
      )}
      {symbolParts(item.id)
        .filter((part) => !(furniture.roof && part.ridge))
        .map((part, index) => (
          <Fragment key={index}>
            <SymbolShape
              part={scalePart(part, sx, sy, item.width)}
              furniture={furniture}
            />
            {/* 무늬는 바닥 면 바로 위, 다른 세부선 아래에 깐다. */}
            {index === 0 && canHaveFloor(furniture) && (
              <FloorShape
                object={furniture}
                base={part.fill}
                area={{
                  x0: furniture.x,
                  y0: furniture.y,
                  x1: furniture.x + furniture.width,
                  y1: furniture.y + furniture.height,
                }}
                toLocal={worldToLocal(furniture, width, height)}
                clip={(context) => {
                  context.beginPath()
                  context.rect(0, 0, width, height)
                }}
              />
            )}
          </Fragment>
        ))}
      <Roof furniture={furniture} width={width} height={height} />
    </Group>
  )
}

/** 여닫이창의 열린 짝. 경첩에서 띠 바깥으로 뻗는 선이다. */
const openLeaf = (hinge: number, toward: number, degree: number) => {
  const angle = (degree * Math.PI) / 180
  const leaf = Math.abs(toward - hinge)
  const x = hinge + Math.sign(toward - hinge) * leaf * Math.cos(angle)
  return [hinge, 0, x, -leaf * Math.sin(angle)]
}

/**
 * 창문. 방향 0 기준으로 그리고 상자 중심을 축으로 돌린다.
 * 닫힘은 미닫이가 가운데 줄, 여닫이가 기둥선과 사선 둘이다. 열리면
 * 미닫이는 겹친 판의 위치가, 여닫이는 띠 밖으로 뻗은 짝이 달라진다.
 */
function WindowShape({ window: pane }: { window: WindowObject }) {
  const vertical = isVertical(pane.rotation)
  const length = vertical ? pane.height : pane.width
  const depth = vertical ? pane.width : pane.height
  const half = length / 2
  const lineStyle = { stroke: lineColor(pane), strokeWidth: lineWidth(pane) }
  const { openState } = pane

  let inside
  if (pane.kind === 'small') {
    // 유리 두 줄, 열리면 한 짝이 띠 밖으로 뻗는다.
    const angle = { closed: 0, ajar: 25, one: 65 }[openState]
    inside = (
      <>
        <Line points={[0, depth / 3, length, depth / 3]} {...lineStyle} />
        <Line
          points={[0, (depth * 2) / 3, length, (depth * 2) / 3]}
          {...lineStyle}
        />
        {angle > 0 && (
          <Line points={openLeaf(0, length, angle)} {...lineStyle} />
        )}
      </>
    )
  } else if (pane.kind === 'full') {
    // 두 줄에 번갈아 놓인 유리 네 짝. 열리면 둘째 짝이 첫째 짝 쪽으로 밀린다.
    const w = length / 4
    const slid = { closed: 0, ajar: w / 2, one: w }[openState]
    inside = [0, 1, 2, 3].map((i) => (
      <Rect
        key={i}
        x={i * w - (i === 1 ? slid : 0)}
        y={(i % 2) * (depth / 2)}
        width={w}
        height={depth / 2}
        fill={faceColor(pane, COLORS.fill)}
        {...lineStyle}
      />
    ))
  } else if (pane.kind === 'casement') {
    const leaves =
      openState === 'ajar'
        ? [openLeaf(0, half, 25), openLeaf(length, half, 25)]
        : openState === 'one'
          ? [openLeaf(0, half, 65)]
          : []
    inside = (
      <>
        <Line points={[half, 0, half, depth]} {...lineStyle} />
        <Line points={[0, 0, half, depth / 2, length, 0]} {...lineStyle} />
        {leaves.map((points, index) => (
          <Line key={index} points={points} {...lineStyle} />
        ))}
      </>
    )
  } else if (openState === 'closed') {
    inside = <Line points={[0, depth / 2, length, depth / 2]} {...lineStyle} />
  } else {
    // 두 줄에 판 하나씩. 아래 판이 위 판 밑으로 들어간 만큼 열린다.
    const slid = openState === 'ajar' ? (length * 3) / 8 : 0
    const panel = {
      width: half,
      height: depth / 2,
      fill: faceColor(pane, COLORS.fill),
      ...lineStyle,
    }
    inside = (
      <>
        <Rect x={0} y={0} {...panel} />
        <Rect x={slid} y={depth / 2} {...panel} />
      </>
    )
  }

  return (
    <Group
      x={pane.x + pane.width / 2}
      y={pane.y + pane.height / 2}
      offsetX={half}
      offsetY={depth / 2}
      rotation={pane.rotation}
    >
      <Rect
        width={length}
        height={depth}
        fill={faceColor(pane, COLORS.background)}
        {...lineStyle}
        ref={screenHit(MIN_HIT_WIDTH, lineWidth(pane))}
      />
      {inside}
    </Group>
  )
}

/** 글자 상자의 배경과 테두리. 테두리는 상자 안쪽에 긋는다. */
function TextFrame({
  box,
  width,
  height,
}: {
  box: TextBoxObject
  width: number
  height: number
}) {
  const { background, backgroundOpacity, borderColor, borderWidth } = box
  const border = borderColor && paintColor(borderColor, box.borderOpacity)
  return (
    <>
      {/* 배경이 없어도 상자 어디든 눌러 고를 수 있게 한다. */}
      <Rect width={width} height={height} fill="transparent" />
      {background && (
        <Rect
          name="text-background"
          width={width}
          height={height}
          fill={background}
          opacity={backgroundOpacity / 100}
        />
      )}
      {border && (
        <Rect
          name="text-border"
          x={borderWidth / 2}
          y={borderWidth / 2}
          width={width - borderWidth}
          height={height - borderWidth}
          stroke={border}
          strokeWidth={borderWidth}
        />
      )}
    </>
  )
}

/** 글자. 영역의 중심을 축으로 돌린다. 영역 전체를 눌러 고를 수 있다. */
function TextShape({ text }: { text: TextObject }) {
  const fontVersion = useFontVersion()
  const layout = text.form === 'box' ? textBoxLayout(text) : null
  // 자유 글자는 영역이 곧 글이고, 상자는 줄바꿈과 자리를 계산해 놓는다.
  const { width, height } = layout ?? textSize(text)
  const box = boundsOf(text)

  // 이 글에 필요한 글꼴 조각을 부른다. 실리면 fontVersion이 바뀐다.
  useEffect(() => {
    void loadTextFont(text)
  }, [text])

  return (
    <Group
      x={text.x + box.width / 2}
      y={text.y + box.height / 2}
      offsetX={width / 2}
      offsetY={height / 2}
      rotation={text.rotation}
    >
      {text.form === 'box' && (
        <TextFrame box={text} width={width} height={height} />
      )}
      {/* Konva는 속성이 바뀔 때만 글자 폭을 다시 재므로 새로 만든다.
          폭과 높이를 주지 않아 넘치는 글이 잘리지 않는다. */}
      <Text
        key={fontVersion}
        x={layout?.textX ?? 0}
        y={layout?.textY ?? 0}
        text={layout?.content ?? text.content}
        fontFamily={fontFamily(text.font)}
        fontSize={text.fontSize}
        fontStyle={
          `${text.italic ? 'italic ' : ''}${text.bold ? 'bold' : ''}`.trim() ||
          'normal'
        }
        textDecoration={text.underline ? 'underline' : ''}
        align={text.align}
        lineHeight={LINE_HEIGHT}
        fill={paintColor(text.color ?? COLORS.line, text.colorOpacity)}
      />
    </Group>
  )
}

/** 번호 배지의 반지름(도면 px). 마커 크기와 상관없이 읽히게 둔다. */
const BADGE_RADIUS = 10

/** 마커를 상자 중심을 축으로 돌려 놓는 값. 안쪽 좌표는 왼쪽 위가 0이다. */
const markerFrame = ({ x, y, width, height, rotation }: MarkerObject) => ({
  x: x + width / 2,
  y: y + height / 2,
  offsetX: width / 2,
  offsetY: height / 2,
  rotation,
})

/** 시신 마커. 번호 배지의 글자는 돌려도 바로 선다. */
function BodyMarkerShape({ marker }: { marker: BodyMarkerObject }) {
  const { width, height, rotation, style } = marker
  const sx = width / BODY_SIZE.width
  const sy = height / BODY_SIZE.height
  const shape = BODY_SHAPES[marker.pose]
  const solid = style === 'solid'
  const { strokeColor, strokeOpacity, fillColor, fillOpacity } = marker
  // 실루엣은 면이, 외곽선은 선이 기본이며 고른 색은 어느 쪽에나 입힌다.
  const face = fillColor ?? (solid ? COLORS.line : undefined)
  const edge = strokeColor ?? (solid ? undefined : COLORS.line)
  const fill = face && paintColor(face, fillOpacity)
  const stroke = edge && paintColor(edge, strokeOpacity)

  return (
    <Group {...markerFrame(marker)}>
      <Path
        name="marker-body"
        data={scalePath(shape.path, sx, sy)}
        // 면이 없어도 몸 안쪽을 눌러 고를 수 있게 투명하게 채운다.
        fill={fill ?? 'transparent'}
        stroke={stroke}
        strokeWidth={stroke ? OUTLINE_WIDTH : 0}
        ref={screenHit(MIN_HIT_WIDTH)}
      />
      {shape.details && (
        <Path
          data={scalePath(shape.details, sx, sy)}
          stroke={
            stroke ??
            (fillColor ? readableOn(face!, fillOpacity) : COLORS.background)
          }
          strokeWidth={DETAIL_WIDTH}
          listening={false}
        />
      )}
      {!marker.hideNumber && (
      <Group
        name="marker-badge"
        x={(shape.head.x + HEAD_RADIUS) * sx + BADGE_RADIUS + 2}
        y={shape.head.y * sy}
        rotation={-rotation}
      >
        <Circle
          radius={BADGE_RADIUS}
          fill={COLORS.background}
          stroke={COLORS.line}
          strokeWidth={DETAIL_WIDTH}
        />
        <Text
          name="marker-number"
          x={-BADGE_RADIUS}
          y={-BADGE_RADIUS}
          width={BADGE_RADIUS * 2}
          height={BADGE_RADIUS * 2}
          text={String(marker.number)}
          fontFamily={fontFamily('suit')}
          fontSize={numberFontSize(marker, marker.number)}
          fontStyle="bold"
          align="center"
          verticalAlign="middle"
          fill={COLORS.line}
        />
      </Group>
      )}
    </Group>
  )
}

/** 증거 마커. 번호를 적은 사각 표지이며, 번호는 돌려도 바로 선다. */
function EvidenceShape({ marker }: { marker: EvidenceMarkerObject }) {
  const { width, height, rotation } = marker
  const color = marker.color ?? EVIDENCE_COLOR
  const fontSize = numberFontSize(marker, marker.number)

  return (
    <Group {...markerFrame(marker)}>
      <Rect
        name="marker-body"
        width={width}
        height={height}
        fill={paintColor(color, marker.colorOpacity)}
        stroke={COLORS.line}
        strokeWidth={DETAIL_WIDTH}
        ref={screenHit(MIN_HIT_WIDTH)}
      />
      <Group x={width / 2} y={height / 2} rotation={-rotation}>
        <Text
          name="marker-number"
          x={-width / 2}
          y={-height / 2}
          width={width}
          height={height}
          text={String(marker.number)}
          fontFamily={fontFamily('suit')}
          fontSize={fontSize}
          fontStyle="bold"
          align="center"
          verticalAlign="middle"
          fill={readableOn(color, marker.colorOpacity)}
        />
      </Group>
    </Group>
  )
}

/** 혈흔과 발자국의 몸. 무늬 사이를 눌러도 고를 수 있게 상자 전체가 눌린다. */
function TraceBody({
  marker,
  path,
  base,
  color,
  mirrored = false,
}: {
  marker: BloodMarkerObject | FootprintMarkerObject
  path: string
  /** path가 그려진 좌표의 크기 */
  base: Size
  color: string
  mirrored?: boolean
}) {
  const { width, height } = marker
  return (
    <>
      <Rect width={width} height={height} fill="transparent" />
      <Path
        name="marker-body"
        data={scalePath(path, width / base.width, height / base.height)}
        fill={color}
        x={mirrored ? width : 0}
        scaleX={mirrored ? -1 : 1}
        listening={false}
      />
    </>
  )
}

/**
 * 중심에서 도면의 angle 방향(위가 0)으로 긋는 화살표. 혈흔 위에서도 보이게
 * 흰 테두리를 두른다. 아래의 물건을 가리지 않도록 눌리지 않는다.
 */
function DirectionArrow({
  angle,
  length,
  color,
  edge,
}: {
  angle: number
  length: number
  color: string
  edge: string
}) {
  const shaft = [0, 0, 0, -(length - 8)]
  const head = [0, -length, 6, -(length - 11), -6, -(length - 11)]
  return (
    <Group name="direction-arrow" rotation={angle} listening={false}>
      <Line points={shaft} stroke={edge} strokeWidth={6} />
      <Line points={head} closed fill={edge} stroke={edge} strokeWidth={3} />
      <Line points={shaft} stroke={color} strokeWidth={3} />
      <Line points={head} closed fill={color} />
    </Group>
  )
}

function BloodShape({ marker }: { marker: BloodMarkerObject }) {
  const { width, height, rotation, colorOpacity } = marker
  const color = paintColor(marker.color ?? BLOOD_COLOR, colorOpacity)
  const { path } =
    BLOOD_PATTERNS.find((p) => p.pattern === marker.pattern) ??
    BLOOD_PATTERNS[0]

  return (
    <Group {...markerFrame(marker)}>
      <TraceBody marker={marker} path={path} base={BLOOD_SIZE} color={color} />
      {marker.showDirection && (
        // 패턴의 회전을 되돌려 화살표 각도를 도면 기준으로 둔다.
        <Group x={width / 2} y={height / 2} rotation={-rotation}>
          <DirectionArrow
            angle={marker.directionAngle ?? 0}
            length={marker.arrowLength ?? DEFAULT_ARROW_LENGTH}
            color={color}
            edge={paintColor(COLORS.background, colorOpacity)}
          />
        </Group>
      )}
    </Group>
  )
}

function FootprintShape({ marker }: { marker: FootprintMarkerObject }) {
  const { path, size } = footprintStyle(marker.style)
  return (
    <Group {...markerFrame(marker)}>
      <TraceBody
        marker={marker}
        path={path}
        base={size}
        color={paintColor(marker.color ?? COLORS.line, marker.colorOpacity)}
        mirrored={marker.flipped}
      />
    </Group>
  )
}

function MarkerShape({ marker }: { marker: MarkerObject }) {
  switch (marker.kind) {
    case 'body':
      return <BodyMarkerShape marker={marker} />
    case 'evidence':
      return <EvidenceShape marker={marker} />
    case 'blood':
      return <BloodShape marker={marker} />
    case 'footprint':
      return <FootprintShape marker={marker} />
  }
}

/**
 * 발자국 경로의 발들. 발 상자가 눌리므로 어느 발을 눌러도 경로가 골라지고,
 * 발 사이는 눌리지 않는다.
 */
function FootpathShape({ path }: { path: FootpathObject }) {
  const { path: data } = footprintStyle(path.style)
  const { width, height, scale } = footSize(path)
  const color = paintColor(path.color ?? COLORS.line, path.colorOpacity)

  return footsteps(path).map(({ x, y, angle, mirrored }, index) => (
    <Group
      key={index}
      name="footstep"
      x={x}
      y={y}
      offsetX={width / 2}
      offsetY={height / 2}
      rotation={angle}
    >
      <Rect width={width} height={height} fill="transparent" />
      <Path
        data={data}
        fill={color}
        x={mirrored ? width : 0}
        scaleX={mirrored ? -scale : scale}
        scaleY={scale}
        listening={false}
      />
    </Group>
  ))
}

/**
 * 곡선 보행로: 채우기 색의 띠와 둘레의 세부선. 꺾임은 둥글고 끝은 각지거나
 * 둥글다.
 */
function WalkwayShape({ walkway }: { walkway: WalkwayObject }) {
  const width = walkwayWidth(walkway)
  return (
    <>
      <Line
        name="walkway-band"
        points={flatten(walkwayLine(walkway.points))}
        stroke={faceColor(walkway, COLORS.fill)}
        strokeWidth={width}
        lineCap="butt"
        lineJoin="round"
        ref={screenHit(MIN_HIT_WIDTH, width)}
      />
      {/* 둥근 끝은 끝마다 반원을 덧댄다. */}
      {walkwayEnds(walkway).map(
        ({ at, out, shape }, index) =>
          shape === 'round' && (
            <Wedge
              key={index}
              x={at.x}
              y={at.y}
              radius={width / 2}
              angle={180}
              rotation={(out * 180) / Math.PI - 90}
              fill={faceColor(walkway, COLORS.fill)}
            />
          ),
      )}
      {walkwayOutline(walkway).map((edge, index) => (
        <Line
          key={index}
          name="walkway-edge"
          points={flatten(edge)}
          stroke={lineColor(walkway)}
          strokeWidth={(DETAIL_WIDTH * lineWidth(walkway)) / OUTLINE_WIDTH}
          listening={false}
        />
      ))}
    </>
  )
}

/** 배관 중심의 일점쇄선(도면 px) */
const CENTER_DASH = [10, 3, 2, 3]

/**
 * 배관은 양옆 선과 중심 일점쇄선, 덕트는 외곽선을 두른 띠다. 양옆 선과 직각
 * 마감 두 변을 한 번에 두른다.
 */
function ConduitShape({ conduit }: { conduit: ConduitObject }) {
  const [left, right] = conduitSides(conduit)
  const pipe = conduit.kind === 'pipe'
  const scaled = (width: number) => (width * lineWidth(conduit)) / OUTLINE_WIDTH
  return (
    <>
      <Line
        name="conduit-band"
        points={flatten([...left, ...right.toReversed()])}
        closed
        fill={faceColor(conduit, COLORS.fill)}
        stroke={lineColor(conduit)}
        strokeWidth={scaled(pipe ? DETAIL_WIDTH : OUTLINE_WIDTH)}
      />
      {/* 가는 배관도 누르기 쉽게 중심선을 넓게 받는다. */}
      <Line
        points={flatten(conduit.points)}
        stroke="transparent"
        strokeWidth={1}
        ref={screenHit(MIN_HIT_WIDTH, conduitWidth(conduit))}
      />
      {pipe && (
        <Line
          name="conduit-center"
          points={flatten(conduit.points)}
          stroke={lineColor(conduit)}
          strokeWidth={scaled(1)}
          dash={CENTER_DASH}
          listening={false}
        />
      )}
    </>
  )
}

/** 경로의 점을 잇는 가는 안내선. 편집 화면에만 긋는다. */
export function PathGuide({
  points,
  scale,
}: {
  points: Point[]
  scale: number
}) {
  return (
    <Line
      name="path-guide"
      points={flatten(points)}
      stroke={COLORS.selection}
      strokeWidth={1 / scale}
      listening={false}
    />
  )
}

/**
 * 이동 경로: 선, 화살표, 시작점 원, 이름표. 선에서 화면상 6px 안이 눌리며
 * 원과 이름표도 눌린다.
 */
function RouteShape({ route }: { route: RouteObject }) {
  // 늦게 실린 글꼴은 이름표의 폭이 다르다.
  useFontVersion()
  const color = paintColor(route.color ?? COLORS.line, route.colorOpacity)
  const width = routeWidth(route)
  const label = routeLabel(route)
  const start = route.points[0]

  return (
    <>
      <Line
        points={flatten(route.points)}
        stroke="transparent"
        strokeWidth={width}
        ref={screenHit(PATH_HIT_WIDTH, width)}
        lineCap="round"
        lineJoin="round"
      />
      <Line
        name="route-line"
        points={flatten(routeLine(route))}
        stroke={color}
        strokeWidth={width}
        dash={route.lineStyle === 'dashed' ? ROUTE_DASH : undefined}
        listening={false}
      />
      {arrowHeads(route).map((head, index) => (
        <Line
          key={index}
          name="route-arrow"
          points={flatten(head)}
          closed
          fill={color}
          listening={false}
        />
      ))}
      <Circle
        name="route-start"
        x={start.x}
        y={start.y}
        radius={START_RADIUS}
        fill={color}
      />
      {label && (
        <Text
          name="route-label"
          x={label.x}
          y={label.y}
          text={label.text}
          fontFamily={fontFamily('suit')}
          fontSize={routeLabelFont(label.text).fontSize}
          fontStyle="bold"
          lineHeight={LINE_HEIGHT}
          wrap="none"
          fill={color}
        />
      )}
    </>
  )
}

/**
 * 시야 범위: 부채꼴, 방향 눈금, 중심 원, 이름표. 투명도는 채움에만 입힌다.
 * 중심 원은 부채꼴 밖으로 반쯤 나와 있어 화면에서 눌리는 폭을 넓힌다.
 */
function SightShape({
  sight,
  walls,
}: {
  sight: SightObject
  walls: WallObject[]
}) {
  // 늦게 실린 글꼴은 이름표의 폭이 다르다.
  useFontVersion()
  const base = sight.color ?? COLORS.line
  const color = paintColor(base, 100)
  const angle = sightAngle(sight)
  const label = sight.name
    ? sightLabel(sight, routeLabelFont(sight.name))
    : null
  const tip = pointToward(sight, sight.rotation, SIGHT_TICK)
  const seen = sight.occlusion === false ? null : visibleArea(sight, walls)
  const fan = {
    name: 'sight-fan',
    fill: paintColor(base, sight.colorOpacity ?? SIGHT_OPACITY),
    stroke: color,
    strokeWidth: DETAIL_WIDTH,
  }

  return (
    <>
      {seen ? (
        <Line points={seen.flatMap((p) => [p.x, p.y])} closed {...fan} />
      ) : (
        <Wedge
          x={sight.x}
          y={sight.y}
          radius={sightDistance(sight)}
          angle={angle}
          rotation={sight.rotation - 90 - angle / 2}
          {...fan}
        />
      )}
      <Line
        name="sight-tick"
        points={[sight.x, sight.y, tip.x, tip.y]}
        stroke={color}
        strokeWidth={OUTLINE_WIDTH}
        listening={false}
      />
      <Circle
        name="sight-center"
        x={sight.x}
        y={sight.y}
        radius={SIGHT_CENTER_RADIUS}
        fill={color}
        ref={screenHit(MIN_HIT_WIDTH)}
      />
      {label && (
        <Text
          name="sight-label"
          x={label.x}
          y={label.y}
          text={label.text}
          fontFamily={fontFamily('suit')}
          fontSize={routeLabelFont(label.text).fontSize}
          fontStyle="bold"
          lineHeight={LINE_HEIGHT}
          wrap="none"
          fill={color}
        />
      )}
    </>
  )
}

/**
 * 치수선: 보조선, 치수선, 화살촉, 종이 색으로 끊은 자리의 숫자. 선에서 화면상
 * 6px 안과 숫자, 잰 점이 눌린다. 이름으로 어느 부분을 눌렀는지 가린다.
 */
function DimensionShape({ dimension }: { dimension: DimensionObject }) {
  // 늦게 실린 글꼴은 숫자의 폭이 다르다.
  useFontVersion()
  const color = paintColor(
    dimension.color ?? COLORS.line,
    dimension.colorOpacity,
  )
  const line = dimensionEnds(dimension)
  const extensions = extensionLines(dimension)
  const unit = useEditorStore((s) => s.project)
  const { text, paper } = dimensionLabel(dimension, unit)
  const font = dimensionFont(dimension, unit)
  const hit = {
    stroke: 'transparent',
    strokeWidth: 1,
    ref: screenHit(PATH_HIT_WIDTH),
    lineCap: 'round' as const,
  }

  return (
    <>
      {extensions.map((points, index) => (
        <Fragment key={index}>
          <Line name="dimension-extension" points={flatten(points)} {...hit} />
          <Line
            name="dimension-extension-line"
            points={flatten(points)}
            stroke={color}
            strokeWidth={1}
            listening={false}
          />
        </Fragment>
      ))}
      <Line name="dimension-body" points={flatten(line)} {...hit} />
      <Line
        name="dimension-line"
        points={flatten(line)}
        stroke={color}
        strokeWidth={DETAIL_WIDTH}
        listening={false}
      />
      {dimensionArrows(dimension).map((head, index) => (
        <Line
          key={index}
          name="dimension-arrow"
          points={flatten(head)}
          closed
          fill={color}
          listening={false}
        />
      ))}
      <Rect name="dimension-body" {...paper} fill={COLORS.background} />
      <Text
        name="dimension-value"
        x={text.x}
        y={text.y}
        text={font.content}
        fontFamily={fontFamily(font.font)}
        fontSize={font.fontSize}
        lineHeight={LINE_HEIGHT}
        wrap="none"
        fill={color}
        listening={false}
      />
      {(['start', 'end'] as const).map((which) => (
        <Circle
          key={which}
          name="dimension-point"
          measurePoint={which}
          x={dimension[which].x}
          y={dimension[which].y}
          fill="transparent"
          // 화면에는 그리지 않고, 눌리는 원만 화면 크기로 둔다.
          sceneFunc={() => {}}
          hitFunc={(context, shape) => {
            context.beginPath()
            context.arc(
              0,
              0,
              fromScreen(shape, PATH_HIT_WIDTH / 2),
              0,
              Math.PI * 2,
            )
            context.closePath()
            context.fillStrokeShape(shape)
          }}
        />
      ))}
    </>
  )
}

/**
 * 콜아웃: 연결선, 기준점의 끝 모양, 라벨. 선에서 화면상 6px 안과 끝 모양, 라벨이
 * 눌린다. editing이면 입력 칸이 글을 보여 주므로 라벨의 글만 비운다.
 */
function CalloutShape({
  callout,
  editing,
}: {
  callout: CalloutObject
  editing: boolean
}) {
  const fontVersion = useFontVersion()
  const stroke = leaderStroke(callout)
  const arrow = leaderArrow(callout)
  const end = endOf(callout)
  const { anchor } = callout
  const font = calloutFont(callout)

  useEffect(() => {
    void loadTextFont(calloutFont(callout))
  }, [callout])

  const line = paintColor(callout.strokeColor ?? COLORS.line, callout.strokeOpacity)
  const hit = {
    stroke: 'transparent',
    strokeWidth: 1,
    ref: screenHit(PATH_HIT_WIDTH),
  }
  const border = borderPaint(callout)
  const borderWidth = borderStrokeWidth(callout)
  const label = {
    fill: paintColor(
      callout.background ?? COLORS.background,
      callout.backgroundOpacity,
    ),
    stroke: paintColor(border.color, border.opacity),
    strokeWidth: borderWidth,
    strokeEnabled: borderWidth > 0,
  }
  const radius = callout.width / 2

  return (
    <>
      {stroke && (
        <>
          <Line
            name="callout-leader"
            points={flatten(stroke)}
            lineCap="round"
            lineJoin="round"
            {...hit}
          />
          <Line
            points={flatten(stroke)}
            stroke={line}
            strokeWidth={leaderStrokeWidth(callout)}
            lineCap="round"
            lineJoin="round"
            listening={false}
          />
        </>
      )}
      {end === 'dot' && (
        <Circle
          name="callout-dot"
          x={anchor.x}
          y={anchor.y}
          radius={dotRadius(callout)}
          fill={line}
          {...hit}
        />
      )}
      {arrow && (
        <Line
          name="callout-arrow"
          points={flatten(arrow)}
          closed
          fill={line}
          {...hit}
        />
      )}
      <Group name="callout-label">
        {callout.form === 'number' ? (
          <Group x={callout.x} y={callout.y}>
            {isRoundLabel(callout) ? (
              <Circle x={radius} y={radius} radius={radius} {...label} />
            ) : (
              <Rect width={callout.width} height={callout.height} {...label} />
            )}
            {/* Konva는 속성이 바뀔 때만 글자 폭을 다시 재므로 새로 만든다. */}
            <Text
              key={fontVersion}
              width={callout.width}
              height={callout.height}
              text={font.content}
              fontFamily={fontFamily(font.font)}
              fontSize={font.fontSize}
              fontStyle="bold"
              align="center"
              verticalAlign="middle"
              fill={paintColor(callout.color ?? COLORS.line, callout.colorOpacity)}
              listening={false}
            />
          </Group>
        ) : (
          <TextShape text={noteText(callout, editing ? '' : callout.content)} />
        )}
      </Group>
    </>
  )
}

/** 도면 좌표를 그리는 칸의 좌표로 옮기는 변환(canvas transform의 a~f) */
type Matrix = [number, number, number, number, number, number]

/**
 * 영역 안에 줄눈 무늬를 그린다. 줄눈은 도면 원점에서 이어져 이웃한 영역과 맞고,
 * 영역 모양으로 잘리며 눌러도 잡히지 않는다. clip은 그리는 칸 안에서 영역
 * 모양을 그리는 경로다. 그리는 칸이 도면 좌표와 다르면(물건) toLocal을 준다.
 */
function FloorShape({
  object,
  base,
  area,
  clip,
  toLocal,
}: {
  object: PlanObject
  /** 채우기 색을 고르지 않았을 때의 면 색 */
  base: string | undefined
  /** 줄눈이 덮을 영역(도면 좌표) */
  area: FloorArea
  clip: (context: Konva.Context) => void
  toLocal?: Matrix
}) {
  const gridSize = useEditorStore((s) => s.project.gridSize)
  if (!object.floor) return null
  const unit = gridSize * (object.floorScale ?? 1)
  const lines = floorLines(object.floor, unit, area)
  const stroke = paintColor(groutBase(object, base), object.fillOpacity)
  return (
    <Shape
      listening={false}
      stroke={stroke}
      strokeWidth={GROUT_WIDTH}
      sceneFunc={(context, shape) => {
        context.save()
        clip(context)
        context.clip()
        if (toLocal) context.transform(...toLocal)
        context.beginPath()
        for (const [x1, y1, x2, y2] of lines) {
          context.moveTo(x1, y1)
          context.lineTo(x2, y2)
        }
        context.strokeShape(shape)
        context.restore()
      }}
    />
  )
}

interface ObjectShapeProps {
  object: PlanObject
  /** 입력 칸이 열려 있는 콜아웃. 라벨의 글을 그리지 않는다. */
  editing?: boolean
  /** 벽을 뚫는 문. 벽에만 쓰며, 좌표는 이 벽과 같은 기준이다. */
  doors?: DoorObject[]
  /** 시야를 가리는 벽. 시야에만 준다. */
  walls?: WallObject[]
}

export function ObjectShape({
  object,
  doors = [],
  walls = [],
  editing = false,
}: ObjectShapeProps) {
  switch (object.type) {
    case 'rect':
      return (
        <>
          <Rect
            x={object.x}
            y={object.y}
            width={object.width}
            height={object.height}
            fill={faceColor(object, COLORS.fill)}
            stroke={lineColor(object)}
            strokeWidth={lineWidth(object)}
          />
          <FloorShape
            object={object}
            base={COLORS.fill}
            area={{
              x0: object.x,
              y0: object.y,
              x1: object.x + object.width,
              y1: object.y + object.height,
            }}
            clip={(context) => {
              context.beginPath()
              context.rect(object.x, object.y, object.width, object.height)
            }}
          />
        </>
      )
    case 'polygon':
      return (
        <>
          <Line
            points={flatten(object.points)}
            closed
            fill={faceColor(object, COLORS.fill)}
            stroke={lineColor(object)}
            strokeWidth={lineWidth(object)}
          />
          <FloorShape
            object={object}
            base={COLORS.fill}
            area={{
              x0: object.x,
              y0: object.y,
              x1: object.x + object.width,
              y1: object.y + object.height,
            }}
            clip={(context) => {
              context.beginPath()
              object.points.forEach((p, i) => {
                if (i === 0) context.moveTo(p.x, p.y)
                else context.lineTo(p.x, p.y)
              })
              context.closePath()
            }}
          />
        </>
      )
    case 'wall':
      return <WallShape wall={object} doors={doors} />
    case 'door':
      return <DoorShape door={object} />
    case 'window':
      return <WindowShape window={object} />
    case 'furniture':
      return <FurnitureShape furniture={object} />
    case 'text':
      return <TextShape text={object} />
    case 'marker':
      return <MarkerShape marker={object} />
    case 'footpath':
      return <FootpathShape path={object} />
    case 'route':
      return <RouteShape route={object} />
    case 'walkway':
      return <WalkwayShape walkway={object} />
    case 'conduit':
      return <ConduitShape conduit={object} />
    case 'sight':
      return <SightShape sight={object} walls={walls} />
    case 'dimension':
      return <DimensionShape dimension={object} />
    case 'callout':
      return <CalloutShape callout={object} editing={editing} />
  }
}
