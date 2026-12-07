import { CloudDownload, FilePlus, FolderOpen, LayoutTemplate } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { SettingsButton } from '../auth/SettingsButton'
import loginPlan from '../assets/login-plan.png'
import logo from '../assets/logo-horizontal.svg'
import {
  listRecent,
  type RecentItem,
  recentDocument,
  removeRecent,
  resumeRecent,
} from '../autosave'
import { formatTime } from '../cloud'
import { fetchNotices, type Notice } from '../notices'
import { openFromInput } from '../openFile'
import { showEditor } from '../screen'
import { useEditorStore } from '../store'
import { buildTemplate } from '../templates'
import { HERO_SIDE, revisionOf } from '../thumbnail'
import { Button } from './Button'
import { CloudOpenDialog } from './CloudButtons'
import { ManualButton } from './ManualButton'
import { NewDocumentDialog } from './NewDocumentDialog'
import { GALLERY, PlanCard, PlanPreview } from './PlanCard'
import { TemplateDialog } from './TemplateDialog'

/** 서버 시각 문자열의 날짜. 해석할 수 없으면 그대로 둔다. */
const formatDate = (stamp: string) => {
  const date = new Date(stamp.replace(' ', 'T'))
  return Number.isNaN(date.getTime())
    ? stamp
    : date.toLocaleDateString('ko-KR', { dateStyle: 'medium' })
}

/** 공지 단. 제목과 날짜를 보이고, 누르면 본문이 펼쳐진다. 공지가 없으면 비어 있다. */
function NoticeColumn({ notices }: { notices: Notice[] }) {
  return (
    <aside
      aria-label="공지사항"
      className="panel-scroll w-72 shrink-0 border-r border-edge bg-panel"
    >
      <ul className="flex flex-col">
        {notices.map((notice) => (
          <li key={notice.id} className="border-b border-edge">
            <details>
              <summary className="flex cursor-pointer list-none flex-col gap-1 px-4 py-3 hover:bg-hover">
                <span className="font-semibold">{notice.title}</span>
                <span className="text-secondary tabular-nums">
                  {formatDate(notice.date)}
                </span>
              </summary>
              {notice.body && (
                <p className="px-4 pb-3 whitespace-pre-wrap text-secondary">
                  {notice.body}
                </p>
              )}
            </details>
          </li>
        ))}
      </ul>
    </aside>
  )
}

/**
 * 로그인하면 처음 보이는 화면. 왼쪽은 공지 단, 본문은 가장 최근 도면의 큰
 * 미리보기(누르면 열린다), 새 도면과 템플릿 버튼, 최근 작업 카드, 클라우드·파일
 * 열기 순서다. 어느 쪽이든 편집 화면으로 들어간다.
 */
export function HomeScreen({ userId }: { userId: string }) {
  const [recent, setRecent] = useState(() => listRecent(userId))
  const latest: RecentItem | undefined = recent[0]
  // 자동 보관본은 편집하는 동안 늘 지금 도면과 같게 쓰이므로, 이어서 하려면
  // 편집 화면으로 들어가기만 하면 된다.
  const resumeName = recent.find((item) => item.current)?.name ?? null
  const fileRef = useRef<HTMLInputElement>(null)
  const [creating, setCreating] = useState(false)
  const [picking, setPicking] = useState(false)
  const [cloud, setCloud] = useState(false)
  const [notices, setNotices] = useState<Notice[]>([])
  const newDocument = useEditorStore((s) => s.newDocument)
  const sheets = useEditorStore((s) => s.sheets)
  const project = useEditorStore((s) => s.project)

  useEffect(() => {
    let live = true
    void fetchNotices().then((list) => {
      if (live) setNotices(list)
    })
    return () => {
      live = false
    }
  }, [])

  const open = (item: RecentItem) => {
    if (resumeRecent(userId, item.id)) showEditor()
    else {
      window.alert('저장된 도면을 읽지 못했습니다.')
      setRecent(listRecent(userId))
    }
  }

  /** 미리보기 그림을 다시 쓸지 정하는 값. 지금 도면은 고칠 때마다 바뀐다. */
  const previewKey = (item: RecentItem) =>
    item.current
      ? `${item.id}:${revisionOf(sheets)}:${revisionOf(project)}`
      : `${item.id}:${item.at}`

  return (
    <main className="flex h-full flex-col">
      <header className="flex h-(--toolbar-height) shrink-0 items-center justify-between border-b border-edge px-3">
        <h1>
          <img src={logo} alt="MYSTERY PLAN" className="h-12" />
        </h1>
        <div className="flex gap-1">
          <ManualButton />
          <SettingsButton />
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <NoticeColumn notices={notices} />
        <div className="flex min-w-0 flex-1 flex-col items-center overflow-y-auto p-8">
          <div className="flex w-full max-w-5xl flex-col items-center gap-6">
            {latest ? (
              <button
                type="button"
                className="flex h-[56vh] min-h-72 w-full shrink-0 cursor-pointer flex-col overflow-hidden rounded-(--radius-lg) border border-edge bg-elevated text-left hover:bg-hover"
                onClick={() => open(latest)}
              >
                <span className="flex min-h-0 flex-1 items-center justify-center bg-paper p-6">
                  <PlanPreview
                    cacheKey={previewKey(latest)}
                    document={() => recentDocument(userId, latest.id)}
                    side={HERO_SIDE}
                    className="size-full object-contain"
                  />
                </span>
                <span className="flex items-baseline justify-between gap-3 border-t border-edge px-4 py-3">
                  <span className="truncate font-semibold">{latest.name}</span>
                  <span className="shrink-0 text-secondary tabular-nums">
                    {formatTime(new Date(latest.at).toISOString())}
                  </span>
                </span>
              </button>
            ) : (
              <div className="flex h-[56vh] min-h-72 w-full shrink-0 items-center justify-center overflow-hidden rounded-(--radius-lg) border border-edge bg-panel p-4">
                <img
                  src={loginPlan}
                  alt=""
                  className="size-full object-contain"
                />
              </div>
            )}
            <div className="flex justify-center gap-3">
              <Button
                variant="primary"
                size="custom"
                className="h-12 px-6 text-title"
                onClick={() => setCreating(true)}
              >
                <FilePlus aria-hidden="true" />
                새 도면 만들기
              </Button>
              <Button
                size="custom"
                className="h-12 px-6 text-title"
                onClick={() => setPicking(true)}
              >
                <LayoutTemplate aria-hidden="true" />
                템플릿
              </Button>
            </div>
            {recent.length > 0 && (
              <ul className={GALLERY} aria-label="최근 작업">
                {recent.map((item) => (
                  <PlanCard
                    key={item.id}
                    name={item.name}
                    detail={formatTime(new Date(item.at).toISOString())}
                    preview={
                      <PlanPreview
                        cacheKey={previewKey(item)}
                        document={() => recentDocument(userId, item.id)}
                      />
                    }
                    onClick={() => open(item)}
                    onRemove={() => {
                      if (
                        !window.confirm(
                          `‘${item.name}’을(를) 최근 작업에서 지울까요?`,
                        )
                      )
                        return
                      removeRecent(userId, item.id)
                      setRecent(listRecent(userId))
                    }}
                  />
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
      {picking && (
        <TemplateDialog
          onPick={(template) => {
            newDocument(template.canvas, buildTemplate(template))
            showEditor()
          }}
          onClose={() => setPicking(false)}
        />
      )}
      {cloud && (
        <CloudOpenDialog onOpened={showEditor} onClose={() => setCloud(false)} />
      )}
    </main>
  )
}
