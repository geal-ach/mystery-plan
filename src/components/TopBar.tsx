import type { Version } from '../types'
import { VERSIONS } from '../versions'
import {
  FilePlus,
  FolderOpen,
  House,
  ImageDown,
  Redo2,
  Save,
  Undo2,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { downloadDocument } from '../files'
import { openFromInput } from '../openFile'
import { showHome } from '../screen'
import { AccountButton } from '../auth/AccountButton'
import { SettingsButton } from '../auth/SettingsButton'
import { CloudButtons } from './CloudButtons'
import { ManualButton } from './ManualButton'
import { settle } from '../focus'
import { ExportDialog } from './ExportDialog'
import { NewDocumentDialog } from './NewDocumentDialog'
import { selectSheet, useEditorStore } from '../store'
import { Button } from './Button'
import logo from '../assets/logo-horizontal.svg'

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
      className="h-(--input-height) w-56 max-w-full min-w-0 rounded-(--radius) border border-transparent bg-transparent px-2 text-ink hover:border-edge focus:border-edge focus:bg-input"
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

/** 지금 보는 시트를 고른다. */
function SheetSelect() {
  const sheets = useEditorStore((s) => s.sheets)
  const current = useEditorStore((s) => selectSheet(s).id)
  const interacting = useEditorStore((s) => s.interacting)
  const showSheet = useEditorStore((s) => s.showSheet)

  return (
    <select
      aria-label="현재 시트"
      className="h-(--input-height) w-40 min-w-28 shrink truncate rounded-(--radius) border border-edge bg-input px-2 text-ink disabled:text-muted"
      value={current}
      disabled={interacting}
      onChange={(e) => {
        const { value } = e.target
        // 입력 중이던 값은 지금 시트에 먼저 넣는다. 이 칸의 포커스도 풀어
        // 방향키와 단축키가 여기에 걸리지 않게 한다.
        settle()
        e.target.blur()
        showSheet(value)
      }}
    >
      {sheets.map(({ id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </select>
  )
}

/** 편집 버전 고르기. 화면의 흐림과 PNG 내보내기가 이 버전을 따른다. */
function VersionSelect() {
  const version = useEditorStore((s) => s.version)
  const interacting = useEditorStore((s) => s.interacting)
  const showVersion = useEditorStore((s) => s.showVersion)

  return (
    <select
      aria-label="편집 버전"
      className="h-(--input-height) w-24 min-w-20 shrink rounded-(--radius) border border-edge bg-input px-2 text-ink disabled:text-muted"
      value={version}
      disabled={interacting}
      onChange={(e) => {
        const { value } = e.target
        settle()
        e.target.blur()
        showVersion(value as Version)
      }}
    >
      {VERSIONS.map(({ version: id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </select>
  )
}

/** 입력 중이던 값을 확정한 뒤 지금 도면을 파일로 내려받는다. */
function save() {
  const focused = document.activeElement
  if (
    focused instanceof HTMLInputElement ||
    focused instanceof HTMLTextAreaElement
  ) {
    focused.blur()
  }
  const state = useEditorStore.getState()
  downloadDocument(state)
  // 파일로 받아 둔 도면은 저장한 것으로 본다.
  state.markSaved({
    project: state.project,
    sheets: state.sheets,
    links: state.links,
  })
}

/** 버튼 묶음 사이의 옅은 구분선 */
const Divider = () => <div className="h-5 w-px shrink-0 bg-edge" />

export function TopBar() {
  const canUndo = useEditorStore(
    (s) => s.history.past.length > 0 && !s.interacting,
  )
  const undo = useEditorStore((s) => s.undo)
  const canRedo = useEditorStore(
    (s) => s.history.future.length > 0 && !s.interacting,
  )
  const redo = useEditorStore((s) => s.redo)
  const newDocument = useEditorStore((s) => s.newDocument)
  const interacting = useEditorStore((s) => s.interacting)
  const fileRef = useRef<HTMLInputElement>(null)
  const [exporting, setExporting] = useState(false)
  const [creating, setCreating] = useState(false)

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

  return (
    <header className="flex h-(--toolbar-height) shrink-0 items-center gap-3 overflow-x-hidden border-b border-edge bg-app px-3">
      <Button
        variant="ghost"
        title="홈"
        disabled={interacting}
        onClick={() => {
          // 입력 중이던 값은 도면에 넣어 자동 보관본에 남긴다.
          settle()
          showHome()
        }}
      >
        <House aria-hidden="true" />
        <span className="max-[1850px]:sr-only">홈</span>
      </Button>
      <h1 className="shrink-0">
        <img src={logo} alt="MYSTERY PLAN" className="h-6" />
      </h1>
      {/* 창이 좁으면 단추가 잘리지 않게 이름 칸부터 줄인다. */}
      <div className="min-w-12 border-l border-edge pl-2">
        <ProjectName />
      </div>
      <SheetSelect />
      <VersionSelect />
      <div className="ml-auto flex items-center gap-2">
        <div className="flex gap-1">
          <Button
            variant="ghost"
            title="새 도면"
            disabled={interacting}
            onClick={() => {
              setCreating(true)
            }}
          >
            <FilePlus aria-hidden="true" />
            <span className="max-[1850px]:sr-only">새 도면</span>
          </Button>
          <Button
            variant="ghost"
            title="열기"
            disabled={interacting}
            onClick={() => fileRef.current?.click()}
          >
            <FolderOpen aria-hidden="true" />
            <span className="max-[1850px]:sr-only">열기</span>
          </Button>
          <Button
            variant="ghost"
            title="저장 · Ctrl+S"
            className="max-[1470px]:hidden"
            onClick={save}
          >
            <Save aria-hidden="true" />
            <span className="max-[1850px]:sr-only">저장</span>
          </Button>
          <CloudButtons onSaveFile={save} />
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => void openFromInput(e.target)}
          />
        </div>
        <Divider />
        <div className="flex gap-1">
          <Button
            variant="ghost"
            title="실행 취소 · Ctrl+Z"
            disabled={!canUndo}
            onClick={undo}
          >
            <Undo2 aria-hidden="true" />
            <span className="max-[1970px]:sr-only">실행 취소</span>
          </Button>
          <Button
            variant="ghost"
            title="다시 실행 · Ctrl+Y, Ctrl+Shift+Z"
            disabled={!canRedo}
            onClick={redo}
          >
            <Redo2 aria-hidden="true" />
            <span className="max-[1970px]:sr-only">다시 실행</span>
          </Button>
        </div>
        <Divider />
        <Button
          variant="primary"
          disabled={interacting}
          onClick={() => setExporting(true)}
        >
          <ImageDown aria-hidden="true" />
          PNG 내보내기
        </Button>
        <ManualButton />
        <SettingsButton />
        <AccountButton />
        {exporting && <ExportDialog onClose={() => setExporting(false)} />}
        {creating && (
          <NewDocumentDialog
            onCreate={(size) => newDocument(size)}
            onClose={() => setCreating(false)}
          />
        )}
      </div>
    </header>
  )
}
