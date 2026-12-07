import {
  CloudDownload,
  FilePlus,
  FolderOpen,
  Play,
  Trash2,
} from 'lucide-react'
import { type ReactNode, useRef, useState } from 'react'
import { SettingsButton } from '../auth/SettingsButton'
import logo from '../assets/logo-horizontal.svg'
import { listRecent, removeRecent, resumeRecent } from '../autosave'
import { formatTime } from '../cloud'
import { openFromInput } from '../openFile'
import { showEditor } from '../screen'
import { useEditorStore } from '../store'
import { Button } from './Button'
import { CloudOpenDialog } from './CloudButtons'
import { ManualButton } from './ManualButton'
import { NewDocumentDialog } from './NewDocumentDialog'

const BIG =
  'flex h-40 w-64 max-w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-(--radius-lg) border px-4 text-title font-semibold'

/** 큰 진입 단추. 아이콘 아래에 이름을, 있으면 그 아래에 덧붙임을 적는다. */
function BigButton({
  icon,
  primary = false,
  detail,
  onClick,
  children,
}: {
  icon: ReactNode
  primary?: boolean
  detail?: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      className={`${BIG} ${
        primary
          ? 'border-accent bg-accent text-on-accent hover:border-accent-hover hover:bg-accent-hover'
          : 'border-edge bg-elevated hover:bg-hover'
      }`}
      onClick={onClick}
    >
      {icon}
      <span>{children}</span>
      {detail && (
        <span className="max-w-full truncate text-base font-normal opacity-80">
          {detail}
        </span>
      )}
    </button>
  )
}

/**
 * 로그인하면 처음 보이는 화면. 새 도면, 자동 보관본으로 이어서 작업하기(보관본이
 * 있을 때만), 클라우드 도면, 파일 열기가 있고 어느 쪽이든 편집 화면으로 들어간다.
 */
export function HomeScreen({ userId }: { userId: string }) {
  // 자동 보관본은 편집하는 동안 늘 지금 도면과 같게 쓰이므로, 이어서 하려면
  // 편집 화면으로 들어가기만 하면 된다.
  const [recent, setRecent] = useState(() => listRecent(userId))
  const resumeName = recent.find((item) => item.current)?.name ?? null
  const fileRef = useRef<HTMLInputElement>(null)
  const [creating, setCreating] = useState(false)
  const [cloud, setCloud] = useState(false)
  const newDocument = useEditorStore((s) => s.newDocument)

  return (
    <main className="flex h-full flex-col">
      <header className="flex h-(--toolbar-height) shrink-0 items-center justify-between border-b border-edge px-3">
        <h1>
          <img src={logo} alt="MYSTERY PLAN" className="h-8" />
        </h1>
        <div className="flex gap-1">
          <ManualButton />
          <SettingsButton />
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 overflow-y-auto p-8">
        <div className="flex flex-wrap justify-center gap-4">
          <BigButton
            primary
            icon={<FilePlus className="size-8!" aria-hidden="true" />}
            onClick={() => setCreating(true)}
          >
            새 도면 만들기
          </BigButton>
          {resumeName !== null && (
            <BigButton
              icon={<Play className="size-8!" aria-hidden="true" />}
              detail={resumeName}
              onClick={showEditor}
            >
              이어서 작업하기
            </BigButton>
          )}
        </div>
        {recent.length > 0 && (
          <ul
            className="flex w-full max-w-lg flex-col gap-1"
            aria-label="최근 작업"
          >
            {recent.map((item) => (
              <li key={item.id} className="flex items-center gap-1">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 cursor-pointer items-baseline justify-between gap-3 rounded-(--radius) px-2 py-1.5 text-left hover:bg-hover"
                  onClick={() => {
                    if (resumeRecent(userId, item.id)) showEditor()
                    else {
                      window.alert('저장된 도면을 읽지 못했습니다.')
                      setRecent(listRecent(userId))
                    }
                  }}
                >
                  <span className="min-w-0 truncate">{item.name}</span>
                  <span className="shrink-0 text-secondary">
                    {formatTime(new Date(item.at).toISOString())}
                  </span>
                </button>
                <Button
                  variant="ghost"
                  title="지우기"
                  aria-label={`${item.name} 지우기`}
                  onClick={() => {
                    if (!window.confirm(`‘${item.name}’을(를) 최근 작업에서 지울까요?`)) return
                    removeRecent(userId, item.id)
                    setRecent(listRecent(userId))
                  }}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={() => setCloud(true)}>
            <CloudDownload aria-hidden="true" />
            클라우드 도면
          </Button>
          <Button onClick={() => fileRef.current?.click()}>
            <FolderOpen aria-hidden="true" />
            파일 열기
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) =>
              void openFromInput(e.target).then((opened) => {
                if (opened) showEditor()
              })
            }
          />
        </div>
      </div>
      {creating && (
        <NewDocumentDialog
          // 보관본이 있으면 새로 만들 때 그 보관본이 대신 바뀐다.
          replacing={resumeName !== null}
          onCreate={(size) => {
            newDocument(size)
            showEditor()
          }}
          onClose={() => setCreating(false)}
        />
      )}
      {cloud && (
        <CloudOpenDialog onOpened={showEditor} onClose={() => setCloud(false)} />
      )}
    </main>
  )
}
