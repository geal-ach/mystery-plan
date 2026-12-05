import { Download, LogOut, Upload } from 'lucide-react'
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { Button } from '../../../src/components/Button'
import { parseDocument } from '../../../src/files'
import { useEditorStore } from '../../../src/store'
import {
  type CloudProject,
  describe,
  downloadText,
  listProjects,
  login,
  pb,
  uploadDocument,
} from './cloud'

interface Notice {
  error: boolean
  text: string
}

const INPUT =
  'h-(--input-height) w-full rounded-(--radius) border border-edge bg-input px-2'

const subscribe = (changed: () => void) => pb.authStore.onChange(changed)
const userId = () => (pb.authStore.isValid ? pb.authStore.record!.id : null)

export function CloudPanel() {
  const user = useSyncExternalStore(subscribe, userId)
  return (
    <div className="panel-scroll flex h-full flex-col gap-3 border-l border-edge bg-panel p-3">
      {user ? <Projects key={user} /> : <Login />}
    </div>
  )
}

function Login() {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (form: HTMLFormElement) => {
    const data = new FormData(form)
    setBusy(true)
    setError('')
    try {
      await login(String(data.get('email')), String(data.get('password')))
    } catch (cause) {
      setError(describe(cause, '이메일 또는 비밀번호가 맞지 않습니다.'))
      setBusy(false)
    }
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        void submit(e.currentTarget)
      }}
    >
      <input
        className={INPUT}
        name="email"
        type="email"
        placeholder="이메일"
        aria-label="이메일"
        autoComplete="username"
        required
      />
      <input
        className={INPUT}
        name="password"
        type="password"
        placeholder="비밀번호"
        aria-label="비밀번호"
        autoComplete="current-password"
        required
      />
      <Button type="submit" variant="primary" disabled={busy}>
        로그인
      </Button>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
    </form>
  )
}

function Projects() {
  const interacting = useEditorStore((s) => s.interacting)
  const [list, setList] = useState<CloudProject[] | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [busy, setBusy] = useState(false)

  const fail = useCallback((cause: unknown, fallback: string) => {
    setNotice({ error: true, text: describe(cause, fallback) })
  }, [])

  const refresh = useCallback(
    () =>
      listProjects().then(setList, (cause) =>
        fail(cause, '목록을 가져오지 못했습니다.'),
      ),
    [fail],
  )

  useEffect(() => {
    // 저장해 둔 로그인이 서버에서 무효가 됐으면 로그아웃한다.
    pb.collection('users')
      .authRefresh()
      .then(refresh, (cause) => {
        if (cause.status === 401 || cause.status === 403) pb.authStore.clear()
        else fail(cause, '목록을 가져오지 못했습니다.')
      })
  }, [fail, refresh])

  const run = async (task: () => Promise<void>, fallback: string) => {
    setBusy(true)
    setNotice(null)
    try {
      await task()
    } catch (cause) {
      fail(cause, fallback)
    }
    setBusy(false)
  }

  const upload = () => {
    // 입력 중이던 값(도면 이름 등)을 확정한 뒤의 도면을 올린다.
    const focused = document.activeElement
    if (
      focused instanceof HTMLInputElement ||
      focused instanceof HTMLTextAreaElement
    ) {
      focused.blur()
    }
    void run(async () => {
      await uploadDocument(useEditorStore.getState())
      await refresh()
      setNotice({ error: false, text: '업로드했습니다.' })
    }, '업로드하지 못했습니다.')
  }

  const restore = (id: string) =>
    void run(async () => {
      const text = await downloadText(id)
      let reason = ''
      const doc = parseDocument(text, (found) => (reason = found))
      if (!doc) {
        setNotice({
          error: true,
          text: `도면으로 읽을 수 없는 파일입니다. ${reason}`.trim(),
        })
        return
      }
      // 파일 열기와 같은 경로라 실행 취소로 이전 도면에 돌아갈 수 있다.
      useEditorStore.getState().openDocument(doc)
      setNotice({ error: false, text: '불러왔습니다.' })
    }, '내려받지 못했습니다.')

  return (
    <>
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate">
          {pb.authStore.record?.email}
        </span>
        <Button
          variant="ghost"
          aria-label="로그아웃"
          title="로그아웃"
          onClick={() => pb.authStore.clear()}
        >
          <LogOut aria-hidden="true" />
        </Button>
      </div>
      <Button variant="primary" disabled={busy || interacting} onClick={upload}>
        <Upload aria-hidden="true" />
        업로드
      </Button>
      {notice && (
        <p
          role={notice.error ? 'alert' : 'status'}
          className={notice.error ? 'text-danger' : 'text-secondary'}
        >
          {notice.text}
        </p>
      )}
      {list?.length === 0 && (
        <p className="text-muted">저장한 도면이 없습니다.</p>
      )}
      <ul className="flex flex-col gap-2">
        {list?.map((project) => (
          <li
            key={project.id}
            className="flex items-center gap-2 rounded-(--radius) border border-edge bg-elevated px-3 py-2"
          >
            <div className="min-w-0 flex-1">
              <div className="truncate">{project.name}</div>
              <div className="truncate text-secondary">
                {new Date(project.updated).toLocaleString('ko-KR', {
                  month: 'numeric',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: false,
                })}
                {` · v${project.version}`}
              </div>
            </div>
            <Button
              aria-label={`${project.name} 불러오기`}
              title="불러오기"
              disabled={busy || interacting}
              onClick={() => restore(project.id)}
            >
              <Download aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
    </>
  )
}
