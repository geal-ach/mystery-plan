import {
  AppWindow,
  BrickWall,
  DoorOpen,
  Footprints,
  MousePointer2,
  Pentagon,
  Ruler,
  Spline,
  Star,
  Square,
  SquareText,
  TrendingUp,
  Type,
} from 'lucide-react'
import { libraryItem } from '../library'
import { MARKER_KINDS } from '../markers'
import { useEditorStore } from '../store'
import { Button } from './Button'
import { DuctIcon, PipeIcon } from './ConduitIcons'
import { CalloutNoteIcon, CalloutNumberIcon } from './CalloutIcons'
import { DimensionIcon } from './DimensionIcon'
import { MARKER_ICONS } from './MarkerIcons'
import { SightIcon } from './SightIcon'
import { ToolGroup, type GroupTool } from './ToolGroup'
import { Panel } from './Panel'
import { SheetList } from './SheetList'

/** tooltip은 마우스를 올렸을 때만 보이는 단축키 안내다. */
const SINGLE_TOOLS: GroupTool[] = [
  { id: 'select', label: '선택', icon: MousePointer2, tooltip: '선택 · Esc 선택 해제 · Delete 삭제' },
  { id: 'wall', label: '벽', icon: BrickWall, tooltip: '벽 · Esc 취소' },
  { id: 'door', label: '문', icon: DoorOpen, tooltip: '문 · R 방향 전환 · F 반전' },
  { id: 'window', label: '창문', icon: AppWindow, tooltip: '창문 · R 방향 전환' },
  { id: 'text', label: '텍스트', icon: Type, tooltip: '텍스트 · Enter 완료 · Shift+Enter 줄바꿈 · Esc 취소' },
  { id: 'textbox', label: '텍스트 상자', icon: SquareText, tooltip: '텍스트 상자 · Enter 완료 · Shift+Enter 줄바꿈 · Esc 취소' },
]

const DRAW_HINT = ' · Enter 완성 · Backspace 점 되돌리기 · Esc 취소'

const GROUPS: { name: string; tools: GroupTool[] }[] = [
  {
    name: '영역',
    tools: [
      { id: 'rect', label: '사각형 영역', icon: Square, tooltip: '사각형 영역 · Esc 취소' },
      { id: 'polygon', label: '다각형 영역', icon: Pentagon, tooltip: `다각형 영역${DRAW_HINT}` },
      { id: 'walkway', label: '곡선 보행로', icon: Spline, tooltip: `곡선 보행로${DRAW_HINT}` },
    ],
  },
  {
    name: '설비',
    tools: [
      { id: 'pipe', label: '배관', icon: PipeIcon, tooltip: `배관${DRAW_HINT}` },
      { id: 'duct', label: '덕트', icon: DuctIcon, tooltip: `덕트${DRAW_HINT}` },
    ],
  },
  {
    name: '측정',
    tools: [
      { id: 'dimension', label: '치수선', icon: DimensionIcon, tooltip: '치수선 · Esc 한 단계 뒤로' },
      { id: 'ruler', label: '거리 측정', icon: Ruler, tooltip: '거리 측정 · Enter 완료 · Backspace 점 되돌리기 · Esc 지우기' },
    ],
  },
  {
    name: '콜아웃',
    tools: [
      { id: 'callout', label: '번호 콜아웃', icon: CalloutNumberIcon, tooltip: '번호 콜아웃' },
      { id: 'calloutNote', label: '설명 콜아웃', icon: CalloutNoteIcon, tooltip: '설명 콜아웃' },
    ],
  },
]

/** 사건 현장 아래 묶음 */
const SCENE_GROUPS: { name: string; tools: GroupTool[] }[] = [
  {
    name: '마커',
    tools: [
      { id: 'marker', label: MARKER_KINDS.body.name, icon: MARKER_ICONS.body, tooltip: '시신 마커 · R 방향 전환' },
      // 사각 표지는 돌려도 모양이 같아 R 안내를 두지 않는다.
      { id: 'evidence', label: MARKER_KINDS.evidence.name, icon: MARKER_ICONS.evidence, tooltip: '증거 마커 · Esc 취소' },
      { id: 'blood', label: MARKER_KINDS.blood.name, icon: MARKER_ICONS.blood, tooltip: '혈흔 마커 · R 방향 전환' },
      { id: 'footprint', label: MARKER_KINDS.footprint.name, icon: MARKER_ICONS.footprint, tooltip: '발자국 마커 · R 방향 전환 · F 반전' },
    ],
  },
  {
    name: '경로',
    tools: [
      { id: 'footpath', label: '발자국 경로', icon: Footprints, tooltip: `발자국 경로${DRAW_HINT}` },
      { id: 'route', label: '이동 경로', icon: TrendingUp, tooltip: `이동 경로${DRAW_HINT}` },
    ],
  },
]

const SIGHT_TOOL: GroupTool = {
  id: 'sight',
  label: '시야 범위',
  icon: SightIcon,
  tooltip: '시야 범위 · R 방향 전환',
}

export function ToolPanel() {
  const current = useEditorStore((s) => s.tool)
  const setTool = useEditorStore((s) => s.setTool)
  const favorites = useEditorStore((s) => s.favorites)
  const selectedId = useEditorStore((s) => s.libraryItemId)
  const selectLibraryItem = useEditorStore((s) => s.selectLibraryItem)
  const toggleFavorite = useEditorStore((s) => s.toggleFavorite)

  const renderSingle = ({ id, label, icon: Icon, tooltip }: GroupTool) => (
    <Button
      key={id}
      variant="quiet"
      size="tool"
      title={tooltip}
      aria-pressed={current === id}
      onClick={() => setTool(id)}
    >
      <Icon aria-hidden="true" />
      {label}
    </Button>
  )

  return (
    <Panel title="도구" className="w-(--panel-left-width) border-r">
      <SheetList />
      {favorites.length > 0 && (
        <ul
          className="flex flex-col gap-1 border-b border-edge pb-2"
          aria-label="즐겨찾기"
        >
          {favorites.map((id) => {
            const item = libraryItem(id)
            return (
              <li key={id} className="flex items-center gap-1">
                <Button
                  variant="quiet"
                  size="tool"
                  title={item.name}
                  className="min-w-0 flex-1"
                  aria-pressed={selectedId === id}
                  onClick={() => selectLibraryItem(id)}
                >
                  <span className="truncate">{item.name}</span>
                </Button>
                <button
                  type="button"
                  title="즐겨찾기 해제"
                  aria-label={`${item.name} 즐겨찾기 해제`}
                  className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-(--radius) text-accent hover:bg-hover"
                  onClick={() => toggleFavorite(id)}
                >
                  <Star size={14} className="fill-current" aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <div className="grid grid-cols-2 gap-1">
        {SINGLE_TOOLS.map(renderSingle)}
        {GROUPS.map((g) => (
          <ToolGroup key={g.name} {...g} current={current} onSelect={setTool} />
        ))}
      </div>
      <div
        className="flex flex-col gap-1 border-t border-edge pt-2"
        role="group"
        aria-label="사건 현장"
      >
        <span className="text-secondary">사건 현장</span>
        <div className="grid grid-cols-2 gap-1">
          {SCENE_GROUPS.map((g) => (
            <ToolGroup key={g.name} {...g} current={current} onSelect={setTool} />
          ))}
          {renderSingle(SIGHT_TOOL)}
        </div>
      </div>
    </Panel>
  )
}
