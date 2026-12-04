import {
  AppWindow,
  BrickWall,
  DoorOpen,
  Footprints,
  MousePointer2,
  Pentagon,
  Ruler,
  Shapes,
  Spline,
  Square,
  SquareText,
  TrendingUp,
  Type,
} from 'lucide-react'
import { useState, type ComponentType } from 'react'
import { MARKER_KINDS } from '../markers'
import { useEditorStore } from '../store'
import type { Tool } from '../types'
import { Button } from './Button'
import { DuctIcon, PipeIcon } from './ConduitIcons'
import { DimensionIcon } from './DimensionIcon'
import { Library } from './Library'
import { MARKER_ICONS } from './MarkerIcons'
import { SightIcon } from './SightIcon'
import { Panel } from './Panel'
import { SheetList } from './SheetList'

/** tooltip은 마우스를 올렸을 때만 보이는 단축키 안내다. */
const TOOLS: {
  id: Exclude<Tool, 'object'>
  label: string
  icon: ComponentType<{ 'aria-hidden'?: 'true' }>
  tooltip: string
}[] = [
  { id: 'select', label: '선택', icon: MousePointer2, tooltip: '선택 · Esc 선택 해제 · Delete 삭제' },
  { id: 'rect', label: '사각형 영역', icon: Square, tooltip: '사각형 영역 · Esc 취소' },
  { id: 'polygon', label: '다각형 영역', icon: Pentagon, tooltip: '다각형 영역 · Enter 완성 · Backspace 점 되돌리기 · Esc 취소' },
  { id: 'walkway', label: '곡선 보행로', icon: Spline, tooltip: '곡선 보행로 · Enter 완성 · Backspace 점 되돌리기 · Esc 취소' },
  { id: 'pipe', label: '배관', icon: PipeIcon, tooltip: '배관 · Enter 완성 · Backspace 점 되돌리기 · Esc 취소' },
  { id: 'duct', label: '덕트', icon: DuctIcon, tooltip: '덕트 · Enter 완성 · Backspace 점 되돌리기 · Esc 취소' },
  { id: 'wall', label: '벽', icon: BrickWall, tooltip: '벽 · Esc 취소' },
  { id: 'door', label: '문', icon: DoorOpen, tooltip: '문 · R 방향 전환 · F 반전' },
  { id: 'window', label: '창문', icon: AppWindow, tooltip: '창문 · R 방향 전환' },
  { id: 'text', label: '텍스트', icon: Type, tooltip: '텍스트 · Enter 완료 · Shift+Enter 줄바꿈 · Esc 취소' },
  { id: 'textbox', label: '텍스트 상자', icon: SquareText, tooltip: '텍스트 상자 · Enter 완료 · Shift+Enter 줄바꿈 · Esc 취소' },
  { id: 'dimension', label: '치수선', icon: DimensionIcon, tooltip: '치수선 · Esc 한 단계 뒤로' },
  { id: 'ruler', label: '거리 측정', icon: Ruler, tooltip: '거리 측정 · Enter 완료 · Backspace 점 되돌리기 · Esc 지우기' },
]

/** 사건 현장 묶음의 도구 */
const SCENE_TOOLS = [
  { id: 'marker', kind: 'body', tooltip: '시신 마커 · R 방향 전환' },
  // 사각 표지는 돌려도 모양이 같아 R 안내를 두지 않는다.
  { id: 'evidence', kind: 'evidence', tooltip: '증거 마커 · Esc 취소' },
  { id: 'blood', kind: 'blood', tooltip: '혈흔 마커 · R 방향 전환' },
  {
    id: 'footprint',
    kind: 'footprint',
    tooltip: '발자국 마커 · R 방향 전환 · F 반전',
  },
] as const

/** 점을 찍어 그리는 사건 현장 도구 */
const PATH_TOOLS = [
  { id: 'footpath', label: '발자국 경로', icon: Footprints },
  { id: 'route', label: '이동 경로', icon: TrendingUp },
] as const

export function ToolPanel() {
  const current = useEditorStore((s) => s.tool)
  const setTool = useEditorStore((s) => s.setTool)
  const [libraryOpen, setLibraryOpen] = useState(false)

  return (
    <Panel title="도구" className="w-(--panel-left-width) border-r">
      <SheetList />
      <div className="grid grid-cols-2 gap-2">
        {TOOLS.map(({ id, label, icon: Icon, tooltip }) => (
          <Button
            key={id}
            size="tool"
            title={tooltip}
            aria-pressed={current === id}
            onClick={() => setTool(id)}
          >
            <Icon aria-hidden="true" />
            {label}
          </Button>
        ))}
      </div>
      <div
        className="flex flex-col gap-2 border-t border-edge pt-2"
        role="group"
        aria-label="사건 현장"
      >
        <span className="text-secondary">사건 현장</span>
        <div className="grid grid-cols-2 gap-2">
          {SCENE_TOOLS.map(({ id, kind, tooltip }) => {
            const Icon = MARKER_ICONS[kind]
            return (
              <Button
                key={id}
                size="tool"
                title={tooltip}
                aria-pressed={current === id}
                onClick={() => setTool(id)}
              >
                <Icon />
                {MARKER_KINDS[kind].name}
              </Button>
            )
          })}
          {PATH_TOOLS.map(({ id, label, icon: Icon }) => (
            <Button
              key={id}
              size="tool"
              title={`${label} · Enter 완성 · Backspace 점 되돌리기 · Esc 취소`}
              aria-pressed={current === id}
              onClick={() => setTool(id)}
            >
              <Icon aria-hidden="true" />
              {label}
            </Button>
          ))}
          <Button
            size="tool"
            title="시야 범위 · R 방향 전환"
            aria-pressed={current === 'sight'}
            onClick={() => setTool('sight')}
          >
            <SightIcon />
            시야 범위
          </Button>
        </div>
      </div>
      <div className="flex flex-col gap-2 border-t border-edge pt-2">
        {/* 접어 두어도 물건을 놓는 중이면 눌린 상태로 보인다. */}
        <Button
          size="tool"
          aria-expanded={libraryOpen}
          aria-pressed={current === 'object'}
          onClick={() => setLibraryOpen((open) => !open)}
        >
          <Shapes aria-hidden="true" />
          오브젝트 라이브러리
        </Button>
        {libraryOpen && <Library />}
      </div>
    </Panel>
  )
}
