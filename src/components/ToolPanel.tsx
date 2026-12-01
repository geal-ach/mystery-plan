import { useState } from 'react'
import { useEditorStore } from '../store'
import type { Tool } from '../types'
import { Button } from './Button'
import { Library } from './Library'
import { Panel } from './Panel'

/** tooltip은 마우스를 올렸을 때만 보이는 단축키 안내다. */
const TOOLS: {
  id: Exclude<Tool, 'object'>
  label: string
  tooltip: string
}[] = [
  { id: 'select', label: '선택', tooltip: '선택 · Esc 선택 해제 · Delete 삭제' },
  { id: 'rect', label: '사각형 영역', tooltip: '사각형 영역 · Esc 취소' },
  { id: 'polygon', label: '다각형 영역', tooltip: '다각형 영역 · Enter 완성 · Backspace 점 되돌리기 · Esc 취소' },
  { id: 'wall', label: '벽', tooltip: '벽 · Esc 취소' },
  { id: 'door', label: '문', tooltip: '문 · R 방향 전환 · F 반전' },
  { id: 'window', label: '창문', tooltip: '창문 · R 방향 전환' },
]

export function ToolPanel() {
  const current = useEditorStore((s) => s.tool)
  const setTool = useEditorStore((s) => s.setTool)
  const [libraryOpen, setLibraryOpen] = useState(false)

  return (
    <Panel title="도구" className="w-52 border-r">
      {TOOLS.map(({ id, label, tooltip }) => (
        <Button
          key={id}
          title={tooltip}
          className="text-left"
          aria-pressed={current === id}
          onClick={() => setTool(id)}
        >
          {label}
        </Button>
      ))}
      {/* 접어 두어도 물건을 놓는 중이면 눌린 상태로 보인다. */}
      <Button
        className="text-left"
        aria-expanded={libraryOpen}
        aria-pressed={current === 'object'}
        onClick={() => setLibraryOpen((open) => !open)}
      >
        오브젝트 라이브러리
      </Button>
      {libraryOpen && <Library />}
    </Panel>
  )
}
