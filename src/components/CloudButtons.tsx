import {
  ChevronDown,
  CloudCheck,
  CloudDownload,
  CloudUpload,
  Save,
  Trash2,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  checkNewer,
  deleteFromCloud,
  type Asker,
  type Choice,
  type CloudEntry,
  failureText,
  formatShort,
  formatTime,
  listCloud,
  loadFromCloud,
  registerAsker,
  saveCurrentToCloud,
} from '../cloud'
import { isDirty, useEditorStore } from '../store'
import { Button } from './Button'

/** 저장을 마쳤다는 표시를 보이는 시간(ms) */
const DONE_MS = 2000

/** 지금 도면을 서버에 올린다. 올리고 나면 잠시 확인 표시가 뜬다. */
function useCloudSave() {
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const save = async () => {
    setBusy(true)
    const result = await saveCurrentToCloud()
    setBusy(false)
    if (result.status === 'error') {
      window.alert(`${result.message}\n지금 도면은 그대로 둡니다.`)
    } else if (result.status === 'saved') {
      setDone(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setDone(false), DONE_MS)
    }
  }
  return { busy, done, save: () => void save() }
}

type CloudSave = ReturnType<typeof useCloudSave>

/** 좁은 창에서 저장 단추를 한곳에 모은 메뉴 */
function SaveMenu({
  cloud,
  onSaveFile,
  onOpenCloud,
}: {
  cloud: CloudSave
  onSaveFile: () => void
  onOpenCloud: () => void
}) {
  const interacting = useEditorStore((s) => s.interacting)
  const savedAt = useEditorStore((s) => s.cloud?.updated)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const open = rect !== null

  useEffect(() => {
    if (!open) return
    const close = () => setRect(null)
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close()
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', close)
    }
  }, [open])

  const run = (action: () => void) => {
    setRect(null)
    action()
  }
  const Icon = cloud.done ? CloudCheck : Save

  return (
    <div ref={root} className="hidden max-[1470px]:block">
      <Button
        variant="ghost"
        title="저장"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() =>
          setRect(open ? null : (root.current?.getBoundingClientRect() ?? null))
        }
      >
        <Icon aria-hidden="true" />
        <ChevronDown size={12} aria-hidden="true" />
      </Button>
      {rect && (
        <div
          role="menu"
          aria-label="저장"
          className="fixed z-50 flex min-w-44 flex-col gap-1 rounded-(--radius) border border-edge bg-elevated p-1 shadow-lg"
          style={{ left: rect.left, top: rect.bottom + 4 }}
        >
          <Button
            role="menuitem"
            variant="ghost"
            size="tool"
            title="저장 · Ctrl+S"
            onClick={() => run(onSaveFile)}
          >
            <Save aria-hidden="true" />
            저장
          </Button>
          <Button
            role="menuitem"
            variant="ghost"
            size="tool"
            disabled={cloud.busy || interacting}
            onClick={() => run(cloud.save)}
          >
            <CloudUpload aria-hidden="true" />
            클라우드 저장
            {savedAt && (
              <time
                dateTime={savedAt}
                className="ml-auto whitespace-nowrap pl-3 text-secondary"
              >
                {formatShort(savedAt)}
              </time>
            )}
          </Button>
          <Button
            role="menuitem"
            variant="ghost"
            size="tool"
            disabled={interacting}
            onClick={() => run(onOpenCloud)}
          >
            <CloudDownload aria-hidden="true" />
            클라우드 열기
          </Button>
        </div>
      )}
    </div>
  )
}

type Listing =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: CloudEntry[]; more: boolean; page: number }

/** 서버의 내 도면 목록. 고르면 내려받아 연다. */
export function CloudOpenDialog({
  onClose,
  onOpened,
}: {
  onClose: () => void
  /** 도면을 열고 나서 부른다. */
  onOpened?: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [listing, setListing] = useState<Listing>({ status: 'loading' })
  const [loadingMore, setLoadingMore] = useState(false)
  /** 열 도면을 골랐으나 지금 도면의 저장 여부를 묻는 중 */
  const [asking, setAsking] = useState<CloudEntry | null>(null)
  /** 지울 도면을 골랐으나 확인을 기다리는 중 */
  const [deleting, setDeleting] = useState<CloudEntry | null>(null)
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  useEffect(() => {
    let current = true
    listCloud(1).then(
      ({ items, more }) => {
        if (current) setListing({ status: 'ready', items, more, page: 1 })
      },
      (error) => {
        if (current) {
          setListing({
            status: 'error',
            message: failureText(error, '도면 목록을 가져오지 못했습니다.'),
          })
        }
      },
    )
    return () => {
      current = false
    }
  }, [attempt])

  const more = async () => {
    if (listing.status !== 'ready') return
    setLoadingMore(true)
    try {
      const next = await listCloud(listing.page + 1)
      setListing({
        status: 'ready',
        items: [...listing.items, ...next.items],
        more: next.more,
        page: listing.page + 1,
      })
    } catch (error) {
      window.alert(failureText(error, '도면 목록을 가져오지 못했습니다.'))
    }
    setLoadingMore(false)
  }

  /** 서버의 도면을 내려받아 연다. 실패하면 지금 도면과 이 창을 그대로 둔다. */
  const open = async (entry: CloudEntry) => {
    setBusy(true)
    const result = await loadFromCloud(entry.id)
    setBusy(false)
    if (result.status === 'error') {
      window.alert(`${result.message}\n지금 도면은 그대로 둡니다.`)
      return
    }
    useEditorStore.getState().openCloudDocument(result.doc, result.link)
    onOpened?.()
    ref.current?.close()
  }

  const remove = async (entry: CloudEntry) => {
    setBusy(true)
    const message = await deleteFromCloud(entry.id)
    setBusy(false)
    setDeleting(null)
    if (message) {
      window.alert(message)
      return
    }
    setListing((now) =>
      now.status === 'ready'
        ? { ...now, items: now.items.filter((item) => item.id !== entry.id) }
        : now,
    )
  }

  const choose = (entry: CloudEntry) => {
    if (isDirty(useEditorStore.getState())) setAsking(entry)
    else void open(entry)
  }

  const saveThenOpen = async (entry: CloudEntry) => {
    setBusy(true)
    const result = await saveCurrentToCloud()
    setBusy(false)
    if (result.status === 'error') {
      window.alert(`${result.message}\n지금 도면은 그대로 둡니다.`)
    } else if (result.status === 'saved') {
      await open(entry)
    }
  }

  return (
    <dialog
      ref={ref}
      aria-label="클라우드 열기"
      onClose={onClose}
      className="m-auto w-96 max-w-[90vw] rounded-(--radius-lg) border border-edge bg-panel p-4 text-ink backdrop:bg-app/60"
    >
      <div className="flex flex-col gap-3">
        <h2 className="text-title font-semibold">클라우드 열기</h2>
        {deleting ? (
          <>
            <p>‘{deleting.name}’을(를) 서버에서 지울까요? 되돌릴 수 없습니다.</p>
            <div className="flex justify-end gap-2">
              <Button disabled={busy} onClick={() => setDeleting(null)}>
                취소
              </Button>
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => void remove(deleting)}
              >
                지우기
              </Button>
            </div>
          </>
        ) : asking ? (
          <>
            <p>
              지금 도면에 저장하지 않은 변경이 있습니다. ‘{asking.name}’을(를)
              열기 전에 저장할까요?
            </p>
            <div className="flex justify-end gap-2">
              <Button disabled={busy} onClick={() => setAsking(null)}>
                취소
              </Button>
              <Button disabled={busy} onClick={() => void open(asking)}>
                저장하지 않고 열기
              </Button>
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => void saveThenOpen(asking)}
              >
                저장하고 열기
              </Button>
            </div>
          </>
        ) : (
          <>
            {listing.status === 'loading' && <p className="text-muted">…</p>}
            {listing.status === 'error' && (
              <div className="flex flex-col gap-2">
                <p role="alert" className="text-danger">
                  {listing.message}
                </p>
                <Button
                  onClick={() => {
                    setListing({ status: 'loading' })
                    setAttempt((n) => n + 1)
                  }}
                >
                  다시 시도
                </Button>
              </div>
            )}
            {listing.status === 'ready' &&
              (listing.items.length ? (
                <ul className="flex max-h-80 flex-col overflow-y-auto">
                  {listing.items.map((entry) => (
                    <li key={entry.id} className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={busy}
                        className="flex min-w-0 flex-1 cursor-pointer items-baseline justify-between gap-3 rounded-(--radius) px-2 py-1.5 text-left hover:bg-hover disabled:text-muted"
                        onClick={() => choose(entry)}
                      >
                        <span className="min-w-0 truncate">{entry.name}</span>
                        <span className="shrink-0 text-secondary">
                          {formatTime(entry.updated)}
                        </span>
                      </button>
                      <Button
                        variant="ghost"
                        title="지우기"
                        aria-label={`${entry.name} 지우기`}
                        disabled={busy}
                        onClick={() => setDeleting(entry)}
                      >
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </li>
                  ))}
                  {listing.more && (
                    <li className="pt-1">
                      <Button
                        className="w-full"
                        disabled={loadingMore || busy}
                        onClick={() => void more()}
                      >
                        더 보기
                      </Button>
                    </li>
                  )}
                </ul>
              ) : (
                <p className="text-muted">저장된 도면이 없습니다.</p>
              ))}
            <div className="flex justify-end">
              <Button disabled={busy} onClick={() => ref.current?.close()}>
                닫기
              </Button>
            </div>
          </>
        )}
      </div>
    </dialog>
  )
}

/** 덮어쓰기 확인. 고른 것을 돌려주고, Esc나 닫기는 취소다. */
function ConflictDialog({
  message,
  options,
  onChoose,
}: {
  message: string
  options: Parameters<Asker>[1]
  onChoose: (choice: Choice) => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const chosen = useRef<Choice>('cancel')

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const choose = (choice: Choice) => {
    chosen.current = choice
    ref.current?.close()
  }

  return (
    <dialog
      ref={ref}
      aria-label="클라우드 저장 확인"
      onClose={() => onChoose(chosen.current)}
      className="m-auto w-96 max-w-[90vw] rounded-(--radius-lg) border border-edge bg-panel p-4 text-ink backdrop:bg-app/60"
    >
      <div className="flex flex-col gap-3">
        <p className="break-keep">{message}</p>
        <div className="flex justify-end gap-2">
          <Button onClick={() => choose('cancel')}>취소</Button>
          {options.map(({ value, label }, i) => (
            <Button
              key={value}
              variant={i === 0 ? 'primary' : 'default'}
              onClick={() => choose(value)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>
    </dialog>
  )
}

/** 이 창이 열려 있는 동안 saveCurrentToCloud의 충돌 확인을 맡는다. */
function useConflictAsker() {
  const [asking, setAsking] = useState<{
    message: string
    options: Parameters<Asker>[1]
    resolve: (choice: Choice) => void
  } | null>(null)

  useEffect(
    () =>
      registerAsker(
        (message, options) =>
          new Promise<Choice>((resolve) =>
            setAsking({ message, options, resolve }),
          ),
      ),
    [],
  )

  return (
    asking && (
      <ConflictDialog
        message={asking.message}
        options={asking.options}
        onChoose={(choice) => {
          setAsking(null)
          asking.resolve(choice)
        }}
      />
    )
  )
}

/**
 * 앱을 켜 보관본이 복원됐을 때, 이어진 서버 도면이 마지막으로 연 뒤 다른 곳에서
 * 저장됐으면 알린다. 서버에 닿지 못하면 조용히 넘어가고, 저장할 때 다시 가린다.
 */
function useRestoreNotice() {
  const [shown, setNotice] = useState<{ id: string; text: string } | null>(null)
  // 다른 도면으로 바뀌면 그 도면에 대한 알림은 거둔다.
  const linked = useEditorStore((s) => s.cloud?.id)
  const notice = shown && shown.id === linked ? shown.text : ''

  useEffect(() => {
    const link = useEditorStore.getState().cloud
    if (!link) return
    let current = true
    void checkNewer(link).then((found) => {
      const same = useEditorStore.getState().cloud?.id === link.id
      if (current && same && found?.newer) {
        setNotice({
          id: link.id,
          text: `서버의 ‘${found.name}’이(가) 마지막으로 연 뒤 다른 곳에서 저장되었습니다(${formatTime(found.updated)}). 저장할 때 덮어쓸지 확인합니다.`,
        })
      }
    })
    return () => {
      current = false
    }
  }, [])

  return (
    notice && (
      <div
        role="status"
        className="fixed top-(--toolbar-height) right-3 z-50 mt-2 flex w-80 flex-col gap-2 rounded-(--radius-lg) border border-edge bg-panel p-3 text-ink shadow-lg"
      >
        <p>{notice}</p>
        <Button className="self-end" onClick={() => setNotice(null)}>
          닫기
        </Button>
      </div>
    )
  )
}

export function CloudButtons({ onSaveFile }: { onSaveFile: () => void }) {
  const interacting = useEditorStore((s) => s.interacting)
  const savedAt = useEditorStore((s) => s.cloud?.updated)
  const [opening, setOpening] = useState(false)
  const conflict = useConflictAsker()
  const notice = useRestoreNotice()
  const cloud = useCloudSave()
  const Icon = cloud.done ? CloudCheck : CloudUpload
  return (
    <>
      {conflict}
      {notice}
      <Button
        variant="ghost"
        title="클라우드 저장"
        className="max-[1470px]:hidden"
        disabled={cloud.busy || interacting}
        onClick={cloud.save}
      >
        <Icon aria-hidden="true" />
        <span className="max-[1850px]:sr-only">클라우드 저장</span>
      </Button>
      {savedAt && (
        <time
          title={`마지막 클라우드 저장 ${formatTime(savedAt)}`}
          dateTime={savedAt}
          className="self-center whitespace-nowrap text-secondary max-[1470px]:hidden"
        >
          {formatShort(savedAt)}
        </time>
      )}
      <Button
        variant="ghost"
        title="클라우드 열기"
        className="max-[1470px]:hidden"
        disabled={interacting}
        onClick={() => setOpening(true)}
      >
        <CloudDownload aria-hidden="true" />
        <span className="max-[1850px]:sr-only">클라우드 열기</span>
      </Button>
      <SaveMenu
        cloud={cloud}
        onSaveFile={onSaveFile}
        onOpenCloud={() => setOpening(true)}
      />
      {opening && <CloudOpenDialog onClose={() => setOpening(false)} />}
    </>
  )
}
