import { Circle, Group, Layer, Line, Rect } from 'react-konva'
import type { Box, SnapLines } from '../geometry'
import type {
  CalloutDraft,
  DimensionDraft,
  PathDraft,
  RulerDraft,
} from '../hooks/useCanvasInteraction'
import {
  createConduit,
  createFootpath,
  createRoute,
  createWalkway,
} from '../objects'
import { PRESET_ID, pickPreset, withPreset } from '../preset'
import { selectObjects, useEditorStore } from '../store'
import { COLORS } from '../theme'
import type { CalloutObject, PlanObject } from '../types'
import { ObjectShape, PathGuide } from './ObjectShape'
import { RulerShape } from './RulerShape'

interface PreviewLayerProps {
  draft: PlanObject | null
  /** 점을 찍어 그리는 중인 다각형이나 경로 */
  path: PathDraft | null
  /** 그리는 중인 치수선 */
  dimension: DimensionDraft | null
  /** 기준점을 찍고 라벨을 놓을 자리를 고르는 콜아웃 */
  callout: CalloutDraft | null
  /** 입력 칸에서 글을 쓰는 중인, 아직 도면에 없는 설명 콜아웃 */
  pending: CalloutObject | null
  /** 임시 거리 측정 */
  ruler: RulerDraft | null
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
  path: pathDraft,
  dimension,
  callout,
  pending,
  ruler,
  ghost,
  selectionBox,
  guides,
}: PreviewLayerProps) {
  const scale = useEditorStore((s) => s.view.scale)
  const canvas = useEditorStore((s) => s.project.canvas)
  const presets = useEditorStore((s) => s.presets)
  const objectPreview = useEditorStore((s) => s.objectPreview)
  const objects = useEditorStore(selectObjects)
  const guideStyle = {
    name: 'snap-guide',
    stroke: COLORS.selection,
    strokeWidth: 1 / scale,
  }

  let pathShapes = null
  if (pathDraft && pathDraft.tool !== 'polygon') {
    const { tool, points, cursor } = pathDraft
    const line = cursor ? [...points, cursor] : points
    // 커서까지 점으로 쳤을 때의 경로 전체를 보여 준다.
    const made =
      tool === 'pipe' || tool === 'duct'
        ? createConduit(line, tool, 'draft')
        : (tool === 'route'
            ? createRoute
            : tool === 'walkway'
              ? createWalkway
              : createFootpath)(line, 'draft')
    // 속성 단의 슬라이더를 끄는 중이면 놓기 전의 값으로도 그린다.
    const live =
      objectPreview?.id === PRESET_ID
        ? { ...presets, [tool]: pickPreset(objectPreview) }
        : presets
    const draftPath =
      made && withPreset(made, { tool, libraryItemId: null, presets: live })

    pathShapes = (
      <>
        {draftPath && (
          <Group name={`${tool}-draft`} opacity={0.6}>
            <ObjectShape object={draftPath} />
          </Group>
        )}
        {/* 이동 경로는 선이 본체라 안내선을 겹치지 않는다. */}
        {tool !== 'route' && <PathGuide points={line} scale={scale} />}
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
      </>
    )
  } else if (pathDraft) {
    const { points, cursor } = pathDraft
    const path = cursor ? [...points, cursor] : points
    const first = points[0]
    const last = path[path.length - 1]

    pathShapes = (
      <>
        {/* 찍은 점들과 커서까지의 선 */}
        <Line
          points={path.flatMap((p) => [p.x, p.y])}
          stroke={(presets.polygon?.strokeColor as string) ?? COLORS.line}
          strokeWidth={(presets.polygon?.strokeWidth as number) ?? 2}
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
          <ObjectShape object={draft} />
        </Group>
      )}
      {pathShapes}
      {dimension && (
        <>
          {dimension.preview && (
            <Group name="dimension-draft">
              <ObjectShape object={dimension.preview} />
            </Group>
          )}
          {dimension.points.map((p, i) => (
            <Circle
              key={i}
              name="dimension-draft-point"
              x={p.x}
              y={p.y}
              radius={3 / scale}
              fill={COLORS.background}
              stroke={COLORS.selection}
              strokeWidth={1 / scale}
            />
          ))}
        </>
      )}
      {callout && (
        <>
          {callout.preview && (
            <Group name="callout-draft" opacity={0.6}>
              <ObjectShape object={callout.preview} />
            </Group>
          )}
          <Circle
            name="callout-draft-point"
            x={callout.anchor.x}
            y={callout.anchor.y}
            radius={3 / scale}
            fill={COLORS.background}
            stroke={COLORS.selection}
            strokeWidth={1 / scale}
          />
        </>
      )}
      {pending && (
        <Group name="callout-pending">
          <ObjectShape object={pending} editing />
        </Group>
      )}
      {ruler && <RulerShape ruler={ruler} scale={scale} />}
      {ghost && (
        <Group name="placement-ghost" opacity={0.45}>
          <ObjectShape
            object={ghost}
            walls={objects.filter((o) => o.type === 'wall')}
          />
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
