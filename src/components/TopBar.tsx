import { useEffect, useRef, useState } from 'react'
import { downloadDocument, parseDocument } from '../files'
import { ExportDialog } from './ExportDialog'
import { useEditorStore } from '../store'
import { Button } from './Button'

const OPEN_ERROR = '열 수 없는 파일입니다. 지금 도면은 그대로 둡니다.'
const NEW_CONFIRM = '지금 도면을 비우고 새로 시작할까요?'

/** 도면 이름. Enter나 칸을 벗어나면 확정하고 Esc는 원래 이름으로 돌린다. */
function ProjectName() {
  const name = useEditorStore((s) => s.project.name)
  const renameProject = useEditorStore((s) => s.renameProject)
  const [draft, setDraft] = useState<string | null>(null)
  const [seen, setSeen] = useState(name)
  const cancelled = useRef(false)
  // 실행 취소나 파일 열기로 이름이 바뀌면 입력하던 내용은 버린다.
  if (seen !== name) {
    setSeen(name)
    setDraft(null)
  }

  return (
    <input
      aria-label="도면 이름"
      maxLength={100}
      className="w-56 min-w-0 rounded border border-transparent bg-transparent px-2 py-1 text-ink hover:border-edge focus:border-edge"
      value={draft ?? name}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null && !cancelled.current) renameProject(draft)
        cancelled.current = false
        setDraft(null)
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return
        if (e.key !== 'Enter' && e.key !== 'Escape') return
        e.preventDefault()
        cancelled.current = e.key === 'Escape'
        e.currentTarget.blur()
      }}
    />
  )
}

/** 입력 중이던 값을 확정한 뒤 지금 도면을 파일로 내려받는다. */
function save() {
  if (document.activeElement instanceof HTMLInputElement) {
    document.activeElement.blur()
  }
  downloadDocument(useEditorStore.getState())
}

export function TopBar() {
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
  const newDocument = useEditorStore((s) => s.newDocument)
  const openDocument = useEditorStore((s) => s.openDocument)
  const interacting = useEditorStore((s) => s.interacting)
  const fileRef = useRef<HTMLInputElement>(null)
  const [exporting, setExporting] = useState(false)

  // Ctrl+S는 입력 칸에서도 브라우저의 페이지 저장 대신 도면을 저장한다.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'KeyS' || !(e.ctrlKey || e.metaKey) || e.altKey) return
      e.preventDefault()
      if (!e.repeat) save()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const open = async (input: HTMLInputElement) => {
    const file = input.files?.[0]
    // 같은 파일을 다시 골라도 열리도록 비운다.
    input.value = ''
    if (!file) return
    const doc = await file
      .text()
      .then(parseDocument)
      .catch(() => null)
    if (doc) openDocument(doc)
    else window.alert(OPEN_ERROR)
  }

  return (
    <header className="flex h-12 shrink-0 items-center gap-4 overflow-x-auto border-b border-edge bg-deep px-3">
      <h1 className="whitespace-nowrap font-bold tracking-wide">
        MYSTERY PLAN
      </h1>
      <div className="border-l border-edge pl-2">
        <ProjectName />
      </div>
      <div className="ml-auto flex gap-3">
        <Button aria-pressed={attachSnap} onClick={toggleAttachSnap}>
          붙임 스냅
        </Button>
        <div className="flex gap-1">
          <Button
            disabled={interacting}
            onClick={() => {
              if (window.confirm(NEW_CONFIRM)) newDocument()
            }}
          >
            새 도면
          </Button>
          <Button disabled={interacting} onClick={() => fileRef.current?.click()}>
            열기
          </Button>
          <Button title="저장 · Ctrl+S" onClick={save}>
            저장
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => void open(e.target)}
          />
        </div>
        <div className="flex gap-1">
          <Button title="실행 취소 · Ctrl+Z" disabled={!canUndo} onClick={undo}>
            실행 취소
          </Button>
          <Button
            title="다시 실행 · Ctrl+Y, Ctrl+Shift+Z"
            disabled={!canRedo}
            onClick={redo}
          >
            다시 실행
          </Button>
        </div>
        <Button disabled={interacting} onClick={() => setExporting(true)}>
          PNG
        </Button>
        {exporting && <ExportDialog onClose={() => setExporting(false)} />}
      </div>
    </header>
  )
}
