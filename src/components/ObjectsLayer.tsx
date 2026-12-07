import { inVersion, isDimmed } from '../versions'
import type Konva from 'konva'
import { memo, useLayoutEffect, useRef, type ComponentProps } from 'react'
import { Circle, Group, Layer, Line, Rect } from 'react-konva'
import { withPaint } from '../colors'
import type { MovePreview } from '../hooks/useCanvasInteraction'
import { bendsOf, leaderPoints, MAX_BENDS } from '../callout'
import { midpoint, type ResizeHandle } from '../geometry'
import {
  drawOrder,
  edgeCount,
  hasVertices,
  isPath,
  isResizable,
  isVertical,
  reach,
  type VertexObject,
  translateObject,
} from '../objects'
import { turnsFreely } from '../markers'
import { selectObjects, useEditorStore } from '../store'
import { sightDistance } from '../sight'
import { useFontVersion } from '../text'
import { COLORS } from '../theme'
import type {
  CalloutObject,
  DimensionObject,
  DoorObject,
  WindowObject,
  FurnitureObject,
  MarkerObject,
  NoteCalloutObject,
  PlanObject,
  Point,
  TextBoxObject,
  WalkwayObject,
  WallObject,
} from '../types'
import { findObject, linkOf, partnerOf } from '../links'
import { useLazyHitGraph } from '../hooks/useLazyHitGraph'
import { LinkBadge } from './LinkBadge'
import { ObjectShape, PathGuide } from './ObjectShape'

/** 선택 상자와 객체 사이의 화면 간격(px) */
const SELECTION_GAP = 4
const NO_OFFSET: Point = { x: 0, y: 0 }
const HIDDEN_OPACITY = 0.3

/** 마커의 돌리기 전 상자를 도면에 놓는 값. 안쪽 좌표는 왼쪽 위가 0이다. */
const turnedFrame = (marker: MarkerObject, offset: Point) => ({
  x: marker.x + marker.width / 2 + offset.x,
  y: marker.y + marker.height / 2 + offset.y,
  offsetX: marker.width / 2,
  offsetY: marker.height / 2,
  rotation: marker.rotation,
})

interface SelectionBoxProps {
  object: PlanObject
  offset: Point
  scale: number
}

/** 고른 객체의 파란 점선 상자. hover면 마우스를 올린 객체의 연한 실선이다. */
function SelectionBox({
  object,
  offset,
  scale,
  hover = false,
}: SelectionBoxProps & { hover?: boolean }) {
  const style = {
    name: hover ? 'hover-box' : 'selection-box',
    stroke: hover ? COLORS.hover : COLORS.selection,
    strokeWidth: (hover ? 2 : 1.5) / scale,
    dash: hover ? undefined : [4 / scale, 4 / scale],
    listening: false,
  }
  // 마커의 상자는 몸과 함께 돈다.
  if (object.type === 'marker') {
    const gap = SELECTION_GAP / scale
    return (
      <Group {...turnedFrame(object, offset)}>
        <Rect
          x={-gap}
          y={-gap}
          width={object.width + gap * 2}
          height={object.height + gap * 2}
          {...style}
        />
      </Group>
    )
  }
  // 벽은 두께만큼, 발자국 경로는 발자국까지 감싼다.
  const gap = SELECTION_GAP / scale
  const box = reach(object)

  return (
    <Rect
      x={box.x + offset.x - gap}
      y={box.y + offset.y - gap}
      width={box.width + gap * 2}
      height={box.height + gap * 2}
      {...style}
    />
  )
}

/** 손잡이의 화면 크기(px) */
const HANDLE_SIZE = 9

const HANDLES: ResizeHandle[] = [
  { dx: -1, dy: -1 },
  { dx: 0, dy: -1 },
  { dx: 1, dy: -1 },
  { dx: -1, dy: 0 },
  { dx: 1, dy: 0 },
  { dx: -1, dy: 1 },
  { dx: 0, dy: 1 },
  { dx: 1, dy: 1 },
]

/** 선택 상자의 모서리와 변에 두는 크기 손잡이. 물건과 글자 상자에만 둔다. */
function ResizeHandles({
  object,
  offset,
  scale,
}: Omit<SelectionBoxProps, 'object'> & {
  object:
    | FurnitureObject
    | TextBoxObject
    | NoteCalloutObject
    | WalkwayObject
    | WindowObject
    | DoorObject
}) {
  const gap = SELECTION_GAP / scale
  const size = HANDLE_SIZE / scale
  // 보행로는 점과 겹치지 않게 띠의 바깥에 두고, 길이가 없는 축은 뺀다.
  const box = object.type === 'walkway' ? reach(object) : object
  // 창문과 문은 긴 방향의 두 끝에만 둔다.
  const lengthAxis =
    object.type === 'window' || object.type === 'door'
      ? isVertical(object.rotation)
        ? 'y'
        : 'x'
      : null
  const handles = HANDLES.filter(({ dx, dy }) =>
    lengthAxis
      ? lengthAxis === 'x'
        ? dx && !dy
        : dy && !dx
      : (!dx || object.width > 0) && (!dy || object.height > 0),
  )
  const along = (start: number, length: number, dir: number) =>
    start + length / 2 + dir * (length / 2 + gap)

  return handles.map((handle) => (
    <Rect
      key={`${handle.dx},${handle.dy}`}
      name="resize-handle"
      resizeHandle={handle}
      x={along(box.x + offset.x, box.width, handle.dx) - size / 2}
      y={along(box.y + offset.y, box.height, handle.dy) - size / 2}
      width={size}
      height={size}
      fill={COLORS.selection}
      stroke={COLORS.background}
      strokeWidth={1 / scale}
    />
  ))
}

/** 회전 손잡이가 선택 상자 위로 떨어진 화면 거리(px) */
const ROTATE_STEM = 22

const CORNERS = HANDLES.filter((handle) => handle.dx && handle.dy)

/** 선택 상자 위의 회전 손잡이. x는 상자의 가운데, top은 객체의 위쪽 변이다. */
function RotateKnob({
  x,
  top,
  scale,
}: {
  x: number
  top: number
  scale: number
}) {
  const from = top - SELECTION_GAP / scale
  const knob = from - ROTATE_STEM / scale
  return (
    <>
      <Line
        points={[x, from, x, knob]}
        stroke={COLORS.selection}
        strokeWidth={1 / scale}
        listening={false}
      />
      <Circle
        name="rotate-handle"
        rotateHandle
        x={x}
        y={knob}
        radius={HANDLE_SIZE / scale / 2 + 1 / scale}
        fill={COLORS.background}
        stroke={COLORS.selection}
        strokeWidth={1.5 / scale}
        hitStrokeWidth={6 / scale}
      />
    </>
  )
}

/** 마커의 손잡이: 모서리 넷. 자유롭게 도는 마커는 회전 손잡이도 둔다. */
function MarkerHandles({
  object,
  offset,
  scale,
}: Omit<SelectionBoxProps, 'object'> & { object: MarkerObject }) {
  const gap = SELECTION_GAP / scale
  const size = HANDLE_SIZE / scale
  const along = (length: number, dir: number) =>
    length / 2 + dir * (length / 2 + gap)

  return (
    <Group {...turnedFrame(object, offset)}>
      {/* 회전 손잡이는 머리 쪽에 둔다. */}
      {turnsFreely(object) && (
        <RotateKnob x={object.width / 2} top={0} scale={scale} />
      )}
      {CORNERS.map((handle) => (
        <Rect
          key={`${handle.dx},${handle.dy}`}
          name="resize-handle"
          resizeHandle={handle}
          x={along(object.width, handle.dx) - size / 2}
          y={along(object.height, handle.dy) - size / 2}
          width={size}
          height={size}
          fill={COLORS.selection}
          stroke={COLORS.background}
          strokeWidth={1 / scale}
        />
      ))}
    </Group>
  )
}

/** 치수선이 잰 두 점의 손잡이. 점을 더하거나 뺄 수는 없다. */
function MeasureHandles({
  dimension,
  offset,
  scale,
}: {
  dimension: DimensionObject
  offset: Point
  scale: number
}) {
  const size = HANDLE_SIZE / scale
  return (
    <Group x={offset.x} y={offset.y}>
      {(['start', 'end'] as const).map((which) => (
        <Rect
          key={which}
          name="measure-handle"
          measurePoint={which}
          x={dimension[which].x - size / 2}
          y={dimension[which].y - size / 2}
          width={size}
          height={size}
          fill={COLORS.selection}
          stroke={COLORS.background}
          strokeWidth={1 / scale}
          hitStrokeWidth={6 / scale}
        />
      ))}
    </Group>
  )
}

/**
 * 콜아웃의 기준점과 경유점 손잡이. 꺾은선이면 middleEdge번째 구간의 가운데에
 * 누르면 경유점이 되는 작은 예비 점을 둔다. 라벨은 손잡이 없이 누른다.
 */
function CalloutHandles({
  callout,
  offset,
  scale,
  middleEdge,
}: Omit<SelectionBoxProps, 'object'> & {
  callout: CalloutObject
  middleEdge: number | null
}) {
  const size = HANDLE_SIZE / scale
  const bends = bendsOf(callout)
  const path = leaderPoints(callout)
  // 구간 번호는 마우스가 움직일 때 잰 값이라, 점이 줄었으면 버린다.
  const edge =
    callout.leader === 'bent' &&
    path &&
    middleEdge !== null &&
    middleEdge < path.length - 1 &&
    bends.length < MAX_BENDS
      ? middleEdge
      : null
  const middle =
    edge === null || !path ? null : midpoint(path[edge], path[edge + 1])
  const square = (point: { x: number; y: number }) => ({
    x: point.x - size / 2,
    y: point.y - size / 2,
    width: size,
    height: size,
    fill: COLORS.selection,
    stroke: COLORS.background,
    strokeWidth: 1 / scale,
    hitStrokeWidth: 6 / scale,
  })

  return (
    <Group x={offset.x} y={offset.y}>
      {middle && (
        <Circle
          name="middle-handle"
          calloutMiddle={edge}
          x={middle.x}
          y={middle.y}
          radius={size / 2 - 0.5 / scale}
          fill={COLORS.background}
          stroke={COLORS.selection}
          strokeWidth={1.5 / scale}
          hitStrokeWidth={6 / scale}
        />
      )}
      {bends.map((point, index) => (
        <Rect
          key={index}
          name="vertex-handle"
          calloutHandle={index}
          {...square(point)}
        />
      ))}
      <Rect
        name="vertex-handle"
        calloutHandle="anchor"
        {...square(callout.anchor)}
      />
    </Group>
  )
}

/**
 * 벽의 양 끝점, 다각형의 꼭짓점, 경로의 점에 얹는 손잡이. middleEdge가 있으면 그 변의
 * 가운데에 누르면 꼭짓점이 되는 작은 예비 점을 둔다.
 */
function VertexHandles({
  object,
  offset,
  scale,
  middleEdge,
}: Omit<SelectionBoxProps, 'object'> & {
  object: VertexObject
  middleEdge: number | null
}) {
  const size = HANDLE_SIZE / scale
  const { points } = object
  // 변 번호는 마우스가 움직일 때 잰 값이라, 점이 줄었으면 버린다.
  const edge =
    middleEdge !== null && middleEdge < edgeCount(object)
      ? middleEdge
      : null
  const middle =
    edge === null
      ? null
      : midpoint(points[edge], points[(edge + 1) % points.length])

  return (
    <Group x={offset.x} y={offset.y}>
      {middle && (
        <Circle
          name="middle-handle"
          middleHandle={edge}
          x={middle.x}
          y={middle.y}
          radius={size / 2 - 0.5 / scale}
          fill={COLORS.background}
          stroke={COLORS.selection}
          strokeWidth={1.5 / scale}
          hitStrokeWidth={6 / scale}
        />
      )}
      {points.map((point, index) => (
        <Rect
          key={index}
          name="vertex-handle"
          vertexHandle={index}
          x={point.x - size / 2}
          y={point.y - size / 2}
          width={size}
          height={size}
          fill={COLORS.selection}
          stroke={COLORS.background}
          strokeWidth={1 / scale}
        />
      ))}
    </Group>
  )
}

/** 객체 하나의 묶음. 속성이 같으면 다시 렌더하지 않는다. */
function PlanGroup({
  object,
  hidden,
  visible,
  x,
  y,
  doors,
  walls,
}: Omit<ComponentProps<typeof ObjectShape>, 'object'> & {
  object: PlanObject
  hidden: boolean
  visible: boolean
  x: number
  y: number
}) {
  return (
    <Group
      id={object.id}
      name={hidden ? 'plan-object export-hidden' : 'plan-object'}
      opacity={hidden ? HIDDEN_OPACITY : 1}
      visible={visible}
      x={x}
      y={y}
    >
      <ObjectShape object={object} doors={doors} walls={walls} />
    </Group>
  )
}

/** 문·벽 목록은 렌더마다 새 배열이라 담긴 객체끼리 견준다. */
const sameValue = (a: unknown, b: unknown) =>
  Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((item, i) => item === b[i])
    : Object.is(a, b)

// 끌거나 확대할 때 바뀌지 않은 객체는 그대로 둔다.
export const PlanNode = memo(PlanGroup, (before, after) =>
  (Object.keys(after) as (keyof typeof after)[]).every((key) =>
    sameValue(before[key], after[key]),
  ),
)

/** 그리기 순서대로 객체를 그리고 선택 상자를 맨 위에 둔다. */
export function ObjectsLayer({
  movePreview,
  resizePreview,
  hoveredId,
  middleEdge,
  editingId,
}: {
  movePreview: MovePreview | null
  resizePreview: PlanObject | null
  hoveredId: string | null
  /** 예비 점을 보일, 고른 다각형의 변 */
  middleEdge: number | null
  /** 입력 칸이 열려 있는 글자. 캔버스에는 그리지 않는다. */
  editingId: string | null
}) {
  // 글꼴이 늦게 실리면 글자의 선택 상자와 클릭 영역도 다시 잰다.
  const fontVersion = useFontVersion()
  const stored = useEditorStore(selectObjects)
  const tool = useEditorStore((s) => s.tool)
  const colorPreview = useEditorStore((s) => s.colorPreview)
  const objectPreview = useEditorStore((s) => s.objectPreview)
  // 크기를 바꾸거나 색·간격을 고르는 중에는 그 객체만 바뀐 모습으로 그린다.
  const preview = resizePreview ?? objectPreview
  let objects = preview
    ? stored.map((o) => (o.id === preview.id ? preview : o))
    : stored
  if (colorPreview) {
    const { id, slot, paint } = colorPreview
    objects = objects.map((o) => (o.id === id ? withPaint(o, slot, paint) : o))
  }
  const selectedIds = useEditorStore((s) => s.selectedIds)
  const sheets = useEditorStore((s) => s.sheets)
  const links = useEditorStore((s) => s.links)
  const version = useEditorStore((s) => s.version)
  const canvas = useEditorStore((s) => s.project.canvas)
  const scale = useEditorStore((s) => s.view.scale)
  const selected = objects.filter(
    (object) => selectedIds.includes(object.id) && object.id !== editingId,
  )
  const only = selected.length === 1 ? selected[0] : undefined
  const hovered = objects.find(
    (object) =>
      object.id === hoveredId &&
      object.id !== editingId &&
      !selectedIds.includes(object.id),
  )

  // Konva는 클릭 판정용 그림(히트 그래프)을 다음 프레임에 다시 그린다.
  // 물건을 놓고 곧바로 누르면 아직 옛 그림이라 눌러도 잡히지 않으므로,
  // 객체가 바뀌는 즉시 낡은 그림으로 표시해 읽기 전에 다시 그리게 한다.
  const layerRef = useRef<Konva.Layer>(null)
  useLazyHitGraph(layerRef)
  useLayoutEffect(() => {
    layerRef.current?.drawHit()
  }, [
    stored,
    sheets,
    links,
    scale,
    selectedIds,
    tool,
    fontVersion,
    editingId,
    middleEdge,
  ])

  const offsetOf = (id: string) =>
    movePreview?.ids.includes(id) ? movePreview.delta : NO_OFFSET

  // 끄는 중인 문은 보이는 자리에서 벽을 뚫는다.
  // 이 버전에 없는 문은 벽을 뚫지 않는다. 뚫린 자리로 문이 드러나지 않게 한다.
  const doors = objects.flatMap((o) =>
    o.type === 'door' && inVersion(o, version)
      ? [{ door: o, offset: offsetOf(o.id) }]
      : [],
  )
  /** 문들을 id인 객체의 좌표 기준으로 옮긴 목록 */
  const doorsFor = (id: string) => {
    const own = offsetOf(id)
    return doors.map(({ door, offset }) => {
      const x = offset.x - own.x
      const y = offset.y - own.y
      return x || y ? (translateObject(door, { x, y }) as DoorObject) : door
    })
  }

  // 시야를 가리는 벽도 끄는 중에는 보이는 자리에서 가린다.
  // 이 버전에 없는 벽은 시야를 가리지 않는다.
  const walls = objects.filter(
    (o) => o.type === 'wall' && inVersion(o, version),
  ) as WallObject[]
  const wallsFor = (id: string) => {
    const own = offsetOf(id)
    return walls.map((wall) => {
      const offset = offsetOf(wall.id)
      const x = offset.x - own.x
      const y = offset.y - own.y
      return x || y ? (translateObject(wall, { x, y }) as WallObject) : wall
    })
  }

  return (
    <Layer ref={layerRef}>
      {drawOrder(objects).map((object) => {
        // 숨겼거나 이 버전에 없는 객체는 흐리게 보이고 고를 수 있지만
        // 내보내지 않는다.
        const hidden = isDimmed(object, version)
        return (
          <PlanNode
            key={object.id}
            object={object}
            hidden={hidden}
            // 콜아웃은 연결선이 남도록 감추지 않고 라벨의 글만 비운다.
            visible={object.id !== editingId || object.type === 'callout'}
            editing={object.id === editingId}
            x={offsetOf(object.id).x}
            y={offsetOf(object.id).y}
            doors={object.type === 'wall' ? doorsFor(object.id) : undefined}
            walls={object.type === 'sight' ? wallsFor(object.id) : undefined}
          />
        )
      })}
      {/* 고른 경로의 안내선. 객체 묶음 밖이라 그림 내보내기에는 없다. */}
      {selected.map((object) =>
        object.type === 'footpath' ||
        object.type === 'walkway' ||
        (object.type === 'conduit' && object.kind === 'duct') ? (
          <Group
            key={object.id}
            x={offsetOf(object.id).x}
            y={offsetOf(object.id).y}
            listening={false}
          >
            <PathGuide points={object.points} scale={scale} />
          </Group>
        ) : null,
      )}
      {hovered && (
        <SelectionBox
          object={hovered}
          offset={offsetOf(hovered.id)}
          scale={scale}
          hover
        />
      )}
      {selected.map((object) => (
        <SelectionBox
          key={object.id}
          object={object}
          offset={offsetOf(object.id)}
          scale={scale}
        />
      ))}
      {tool === 'select' &&
        only &&
        isResizable(only) &&
        (only.type === 'marker' ? (
          <MarkerHandles
            object={only}
            offset={offsetOf(only.id)}
            scale={scale}
          />
        ) : (
          <ResizeHandles
            object={only}
            offset={offsetOf(only.id)}
            scale={scale}
          />
        ))}
      {/* 시야의 회전 손잡이는 보는 쪽 호 바깥에 둔다. */}
      {tool === 'select' && only?.type === 'sight' && (
        <Group
          x={only.x + offsetOf(only.id).x}
          y={only.y + offsetOf(only.id).y}
          rotation={only.rotation}
        >
          <RotateKnob x={0} top={-sightDistance(only)} scale={scale} />
        </Group>
      )}
      {tool === 'select' && only && isPath(only) && (
        <Group x={offsetOf(only.id).x} y={offsetOf(only.id).y}>
          <RotateKnob
            x={reach(only).x + reach(only).width / 2}
            top={reach(only).y}
            scale={scale}
          />
        </Group>
      )}
      {tool === 'select' && only?.type === 'dimension' && (
        <MeasureHandles
          dimension={only}
          offset={offsetOf(only.id)}
          scale={scale}
        />
      )}
      {tool === 'select' && only?.type === 'callout' && (
        <CalloutHandles
          callout={only}
          offset={offsetOf(only.id)}
          scale={scale}
          middleEdge={middleEdge}
        />
      )}
      {tool === 'select' && only && hasVertices(only) && (
        <VertexHandles
          object={only}
          offset={offsetOf(only.id)}
          scale={scale}
          middleEdge={middleEdge}
        />
      )}
      {/* 연결 표기는 지금 시간대에 있는 물건에만 붙는다. 손잡이에 가리지 않게 맨 위에 그린다. */}
      {objects.map((object) => {
        const link = linkOf(links, object.id)
        const partner =
          link && findObject(sheets, partnerOf(link, object.id))
        return partner ? (
          <LinkBadge
            key={object.id}
            object={object}
            sheetName={partner.sheet.name}
            // 이어진 상대가 이 버전에 없으면 표기도 내보내지 않는다.
            hidden={
              isDimmed(object, version) ||
              !inVersion(partner.object, version)
            }
            canvas={canvas}
            offset={offsetOf(object.id)}
            visible={object.id !== editingId}
          />
        ) : null
      })}
    </Layer>
  )
}
