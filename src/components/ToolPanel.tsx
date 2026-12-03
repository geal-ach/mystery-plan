import {
  AppWindow,
  BrickWall,
  DoorOpen,
  MousePointer2,
  Pentagon,
  Shapes,
  Square,
  SquareText,
  Type,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { BODY_SHAPES, BODY_SIZE, DEFAULT_BODY_POSE } from '../markerShapes'
import { useEditorStore } from '../store'
import type { Tool } from '../types'
import { Button } from './Button'
import { Library } from './Library'
import { Panel } from './Panel'

/** tooltip은 마우스를 올렸을 때만 보이는 단축키 안내다. */
const TOOLS: {
  id: Exclude<Tool, 'object'>
  label: string
  icon: LucideIcon
  tooltip: string
}[] = [
  { id: 'select', label: '선택', icon: MousePointer2, tooltip: '선택 · Esc 선택 해제 · Delete 삭제' },
  { id: 'rect', label: '사각형 영역', icon: Square, tooltip: '사각형 영역 · Esc 취소' },
  { id: 'polygon', label: '다각형 영역', icon: Pentagon, tooltip: '다각형 영역 · Enter 완성 · Backspace 점 되돌리기 · Esc 취소' },
  { id: 'wall', label: '벽', icon: BrickWall, tooltip: '벽 · Esc 취소' },
  { id: 'door', label: '문', icon: DoorOpen, tooltip: '문 · R 방향 전환 · F 반전' },
  { id: 'window', label: '창문', icon: AppWindow, tooltip: '창문 · R 방향 전환' },
  { id: 'text', label: '텍스트', icon: Type, tooltip: '텍스트 · Enter 완료 · Shift+Enter 줄바꿈 · Esc 취소' },
  { id: 'textbox', label: '텍스트 상자', icon: SquareText, tooltip: '텍스트 상자 · Enter 완료 · Shift+Enter 줄바꿈 · Esc 취소' },
]

/** 시신 마커의 기본 자세를 줄인 아이콘 */
function BodyIcon() {
  return (
    <svg
      className="lucide"
      viewBox={`0 0 ${BODY_SIZE.width} ${BODY_SIZE.height}`}
      fill="currentColor"
      aria-hidden="true"
    >
      <path d={BODY_SHAPES[DEFAULT_BODY_POSE].path} />
    </svg>
  )
}

export function ToolPanel() {
  const current = useEditorStore((s) => s.tool)
  const setTool = useEditorStore((s) => s.setTool)
  const [libraryOpen, setLibraryOpen] = useState(false)

  return (
    <Panel title="도구" className="w-(--panel-left-width) border-r">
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
        <Button
          size="tool"
          title="시신 마커 · R 방향 전환"
          aria-pressed={current === 'marker'}
          onClick={() => setTool('marker')}
        >
          <BodyIcon />
          시신 마커
        </Button>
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
