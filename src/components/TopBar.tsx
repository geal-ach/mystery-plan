import { useEditorStore } from '../store'
import { Button } from './Button'

const ACTION_GROUPS = [
  ['새 프로젝트', '열기', '저장'],
  ['실행 취소', '다시 실행'],
  ['내보내기'],
]

export function TopBar() {
  const projectName = useEditorStore((s) => s.project.name)
  const canUndo = useEditorStore(
    (s) => s.history.past.length > 0 && !s.interacting,
  )
  const undo = useEditorStore((s) => s.undo)
  const canRedo = useEditorStore(
    (s) => s.history.future.length > 0 && !s.interacting,
  )
  const redo = useEditorStore((s) => s.redo)
  const attachSnap = useEditorStore((s) => s.attachSnap)
  const toggleAttachSnap = useEditorStore((s) => s.toggleAttachSnap)

  return (
    <header className="flex h-12 shrink-0 items-center gap-4 overflow-x-auto border-b border-edge bg-deep px-3">
      <h1 className="whitespace-nowrap font-bold tracking-wide">
        MYSTERY PLAN
      </h1>
      <span className="min-w-0 truncate border-l border-edge pl-4">
        {projectName}
      </span>
      <div className="ml-auto flex gap-3">
        <Button aria-pressed={attachSnap} onClick={toggleAttachSnap}>
          붙임 스냅
        </Button>
        {ACTION_GROUPS.map((group) => (
          <div key={group[0]} className="flex gap-1">
            {group.map((label) =>
              label === '실행 취소' ? (
                <Button
                  key={label}
                  title="실행 취소 · Ctrl+Z"
                  disabled={!canUndo}
                  onClick={undo}
                >
                  {label}
                </Button>
              ) : label === '다시 실행' ? (
                <Button
                  key={label}
                  title="다시 실행 · Ctrl+Y, Ctrl+Shift+Z"
                  disabled={!canRedo}
                  onClick={redo}
                >
                  {label}
                </Button>
              ) : (
                <Button key={label} disabled>
                  {label}
                </Button>
              ),
            )}
          </div>
        ))}
      </div>
    </header>
  )
}
