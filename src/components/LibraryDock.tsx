import { ChevronDown, ChevronUp } from 'lucide-react'
import { useState } from 'react'
import { useEditorStore } from '../store'
import { Library } from './Library'

/** 라이브러리 띠를 접었는지. 이 브라우저에 남긴다. 기록이 없으면 펼친다. */
const OPEN_KEY = 'mystery-plan:library-open'

/**
 * 라이브러리 띠와 그 윗선의 접기 탭. 접어도 탭은 남는다. 띠는 속성 단 아래까지
 * 가지만 탭은 도면 폭의 가운데에 둔다.
 */
export function LibraryDock() {
  const [open, setOpen] = useState(
    () => localStorage.getItem(OPEN_KEY) !== 'false',
  )
  const placing = useEditorStore((s) => s.tool === 'object')
  const Icon = open ? ChevronDown : ChevronUp

  const toggle = () => {
    localStorage.setItem(OPEN_KEY, String(!open))
    setOpen(!open)
  }

  return (
    <div className="relative shrink-0">
      {/* 접어 두어도 물건을 놓는 중이면 눌린 상태로 보인다. */}
      <button
        type="button"
        // 펼쳤을 때는 1px 겹쳐 띠의 윗선을 끊고 띠와 이어 보이게 한다.
        className={`absolute left-[calc((100%-var(--panel-right-width))/2)] z-10 flex h-5 w-14 -translate-x-1/2 cursor-pointer items-center justify-center rounded-t-(--radius-lg) border border-b-0 border-edge bg-panel hover:bg-hover aria-pressed:border-accent ${
          open ? 'bottom-[calc(100%-1px)]' : 'bottom-full'
        }`}
        title="오브젝트 라이브러리"
        aria-label="오브젝트 라이브러리"
        aria-expanded={open}
        aria-pressed={placing}
        // 클릭 후 포커스가 남으면 스페이스·Enter가 버튼을 누르게 된다.
        onMouseDown={(e) => e.preventDefault()}
        onClick={toggle}
      >
        <Icon aria-hidden="true" />
      </button>
      {open && <Library />}
    </div>
  )
}
