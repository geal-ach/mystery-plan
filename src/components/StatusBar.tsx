import { objectLabel, placerFor, toolKinds } from '../objects'
import { useEditorStore } from '../store'
import type { SnapMode } from '../types'
import { Button } from './Button'

const SNAP_LABELS: Record<SnapMode, string> = {
  full: '스냅 1격자',
  half: '스냅 0.5격자',
  quarter: '스냅 0.25격자',
  off: '스냅 꺼짐',
}

export function StatusBar() {
  const scale = useEditorStore((s) => s.view.scale)
  const gridSize = useEditorStore((s) => s.project.gridSize)
  const count = useEditorStore((s) => s.selectedIds.length)
  const selected = useEditorStore((s) =>
    s.selectedIds.length === 1
      ? s.objects.find((object) => object.id === s.selectedIds[0])
      : undefined,
  )
  const fitToView = useEditorStore((s) => s.fitToView)
  const gridVisible = useEditorStore((s) => s.gridVisible)
  const toggleGrid = useEditorStore((s) => s.toggleGrid)
  const snapMode = useEditorStore((s) => s.snapMode)
  const cycleSnap = useEditorStore((s) => s.cycleSnap)
  const tool = useEditorStore((s) => s.tool)
  const placer = useEditorStore(placerFor)
  const placementDirection = useEditorStore((s) => s.placementDirection)
  const placementFlipped = useEditorStore((s) => s.placementFlipped)
  const placementKind = useEditorStore((s) => s.placementKind)

  return (
    <footer className="flex h-9 shrink-0 items-center gap-4 overflow-x-auto whitespace-nowrap border-t border-edge bg-panel px-3">
      <span className="w-20 tabular-nums">확대 {Math.round(scale * 100)}%</span>
      <Button className="py-0.5" onClick={fitToView}>
        전체 도면 맞춤
      </Button>
      <span>격자 {gridSize}px</span>
      <Button className="py-0.5" onClick={toggleGrid}>
        {gridVisible ? '격자 켜짐' : '격자 꺼짐'}
      </Button>
      <Button className="py-0.5" onClick={cycleSnap}>
        {SNAP_LABELS[snapMode]}
      </Button>
      {toolKinds(tool).length > 1 && (
        <span>
          {tool === 'wall' ? '재료' : '종류'} {toolKinds(tool)[placementKind]}
        </span>
      )}
      {placer && <span>배치 방향 {placementDirection}°</span>}
      {placer?.flippable && placementFlipped && <span>반전 켜짐</span>}
      <span className="ml-auto">
        {selected
          ? objectLabel(selected)
          : count > 1
            ? `${count}개 선택`
            : '선택 없음'}
      </span>
    </footer>
  )
}
