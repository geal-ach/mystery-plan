import { CloudCheck, CloudDownload, CloudUpload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  checkNewer,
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
function SaveButton() {
  const interacting = useEditorStore((s) => s.interacting)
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

  const savedAt = useEditorStore((s) => s.cloud?.updated)
  const Icon = done ? CloudCheck : CloudUpload
  return (
    <>
      <Button
        variant="ghost"
        title="클라우드 저장"
        disabled={busy || interacting}
        onClick={() => void save()}
      >
        <Icon aria-hidden="true" />
        <span className="max-[85rem]:sr-only">클라우드 저장</span>
      </Button>
      {savedAt && (
        <time
          title={`마지막 클라우드 저장 ${formatTime(savedAt)}`}
          dateTime={savedAt}
          className="self-center whitespace-nowrap text-secondary"
        >
          {formatShort(savedAt)}
        </time>
      )}
    </>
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
        {asking ? (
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
                    <li key={entry.id}>
                      <button
                        type="button"
                        disabled={busy}
                        className="flex w-full cursor-pointer items-baseline justify-between gap-3 rounded-(--radius) px-2 py-1.5 text-left hover:bg-hover disabled:text-muted"
                        onClick={() => choose(entry)}
                      >
                        <span className="min-w-0 truncate">{entry.name}</span>
                        <span className="shrink-0 text-secondary">
                          {formatTime(entry.updated)}
                        </span>
                      </button>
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
        <p>{message}</p>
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

export function CloudButtons() {
  const interacting = useEditorStore((s) => s.interacting)
  const [opening, setOpening] = useState(false)
  const conflict = useConflictAsker()
  const notice = useRestoreNotice()
  return (
    <>
      {conflict}
      {notice}
      <SaveButton />
      <Button
        variant="ghost"
        title="클라우드 열기"
        disabled={interacting}
        onClick={() => setOpening(true)}
      >
        <CloudDownload aria-hidden="true" />
        <span className="max-[85rem]:sr-only">클라우드 열기</span>
      </Button>
      {opening && <CloudOpenDialog onClose={() => setOpening(false)} />}
    </>
  )
}
