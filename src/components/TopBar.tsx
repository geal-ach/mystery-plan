import { useEditorStore } from '../store'
import { Button } from './Button'

const ACTION_GROUPS = [
  ['새 프로젝트', '열기', '저장'],
  ['실행 취소', '다시 실행'],
  ['내보내기'],
]

export function TopBar() {
  const projectName = useEditorStore((s) => s.project.name)

  return (
    <header className="flex h-12 shrink-0 items-center gap-4 overflow-x-auto border-b border-edge bg-deep px-3">
      <h1 className="whitespace-nowrap font-bold tracking-wide">
        MYSTERY PLAN
      </h1>
      <span className="min-w-0 truncate border-l border-edge pl-4">
        {projectName}
      </span>
      <div className="ml-auto flex gap-3">
        {ACTION_GROUPS.map((group) => (
          <div key={group[0]} className="flex gap-1">
            {group.map((label) => (
              <Button key={label} disabled>
                {label}
              </Button>
            ))}
          </div>
        ))}
      </div>
    </header>
  )
}
