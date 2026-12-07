import { lengthText } from '../units'
import { Crosshair, Grid3x3, Magnet, Maximize } from 'lucide-react'
import { useEffect, useState } from 'react'
import { screenToDrawing } from '../geometry'
import { objectLabel, placerFor, SNAP_NAMES, toolKinds } from '../objects'
import { selectObjects, useEditorStore } from '../store'
import type { Point } from '../types'
import { Button } from './Button'

/**
 * 캔버스 위 포인터의 도면 좌표. 화면 위치를 기억해 두고 그릴 때 환산하므로
 * 포인터를 멈춘 채 확대·이동해도 맞는 값이 보인다.
 */
function CursorPosition() {
  const view = useEditorStore((s) => s.view)
  const [screen, setScreen] = useState<Point | null>(null)

  useEffect(() => {
    const track = (e: PointerEvent) => {
      const canvas =
        e.target instanceof Element ? e.target.closest('main') : null
      if (!canvas) return setScreen(null)
      const rect = canvas.getBoundingClientRect()
      setScreen({ x: e.clientX - rect.left, y: e.clientY - rect.top })
    }
    const leave = () => setScreen(null)
    window.addEventListener('pointermove', track)
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      window.removeEventListener('pointermove', track)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [])

  if (!screen) return null
  const { x, y } = screenToDrawing(screen, view)
  return (
    <span className="tabular-nums">
      X {Math.round(x)}&emsp;Y {Math.round(y)}
    </span>
  )
}

export function StatusBar() {
  const scale = useEditorStore((s) => s.view.scale)
  const project = useEditorStore((s) => s.project)
  const gridSize = project.gridSize
  const count = useEditorStore((s) => s.selectedIds.length)
  const selected = useEditorStore((s) =>
    s.selectedIds.length === 1
      ? selectObjects(s).find((object) => object.id === s.selectedIds[0])
      : undefined,
  )
  const fitToView = useEditorStore((s) => s.fitToView)
  const gridVisible = useEditorStore((s) => s.gridVisible)
  const toggleGrid = useEditorStore((s) => s.toggleGrid)
  const snapMode = useEditorStore((s) => s.snapMode)
  const cycleSnap = useEditorStore((s) => s.cycleSnap)
  const attachSnap = useEditorStore((s) => s.attachSnap)
  const toggleAttachSnap = useEditorStore((s) => s.toggleAttachSnap)
  const tool = useEditorStore((s) => s.tool)
  const placer = useEditorStore(placerFor)
  const placementDirection = useEditorStore((s) => s.placementDirection)
  const placementFlipped = useEditorStore((s) => s.placementFlipped)
  const placementKind = useEditorStore((s) => s.placementKind)

  return (
    <footer className="flex h-(--statusbar-height) shrink-0 items-center gap-4 overflow-x-auto overflow-y-hidden whitespace-nowrap border-t border-edge bg-app px-3">
      <div className="flex items-center gap-2">
        <span className="w-20 tabular-nums">
          확대 {Math.round(scale * 100)}%
        </span>
        <Button variant="toggle" size="sm" onClick={fitToView}>
          <Maximize aria-hidden="true" />
          전체 도면 맞춤
        </Button>
        <span className="px-1.5">
          격자 {gridSize}px
          {project.cellCm !== undefined
            ? ' · ' + lengthText(gridSize, project)
            : null}
        </span>
        <Button
          variant="toggle"
          size="sm"
          aria-pressed={gridVisible}
          onClick={toggleGrid}
        >
          <Grid3x3 aria-hidden="true" />
          {gridVisible ? '격자 켜짐' : '격자 꺼짐'}
        </Button>
        <Button variant="toggle" size="sm" onClick={cycleSnap}>
          <Crosshair aria-hidden="true" />
          스냅 {SNAP_NAMES[snapMode]}
        </Button>
        <Button
          variant="toggle"
          size="sm"
          aria-pressed={attachSnap}
          onClick={toggleAttachSnap}
        >
          <Magnet aria-hidden="true" />
          붙임 스냅
        </Button>
      </div>
      {toolKinds(tool).length > 1 && (
        <span>
          {tool === 'wall' ? '재료' : '종류'} {toolKinds(tool)[placementKind]}
        </span>
      )}
      {placer && <span>배치 방향 {placementDirection}°</span>}
      {placer?.flippable && placementFlipped && <span>반전 켜짐</span>}
      <div className="ml-auto flex items-center gap-4">
        <CursorPosition />
        <span>
          {selected
            ? objectLabel(selected)
            : count > 1
              ? `${count}개 선택`
              : '선택 없음'}
        </span>
      </div>
    </footer>
  )
}
