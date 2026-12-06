import { useEffect, useState } from 'react'
import googleG from '../assets/google-g.svg'
import logo from '../assets/logo-horizontal.svg'
import { Button } from '../components/Button'
import { errorText, pb, statusOf } from './client'
import { SceneBackdrop } from './SceneBackdrop'

const INPUT =
  'h-(--input-height) w-full rounded-(--radius) border border-edge bg-input px-2'

interface Notice {
  error: boolean
  text: string
  /** 확인 메일을 다시 보낼 주소 */
  resend?: string
}

const requestMail = (email: string) =>
  pb.collection('users').requestVerification(email)

export function LoginScreen() {
  const [signingUp, setSigningUp] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [google, setGoogle] = useState(false)

  // 구글 열쇠를 서버에 넣었는지. 팝업은 누른 즉시 열어야 해서 미리 알아 둔다.
  useEffect(() => {
    pb.collection('users')
      .listAuthMethods()
      .then((methods) =>
        setGoogle(methods.oauth2.providers.some((p) => p.name === 'google')),
      )
      .catch(() => {})
  }, [])

  const fail = (cause: unknown, text: string) =>
    setNotice({ error: true, text: errorText(cause, text) })

  const login = async (email: string, password: string) => {
    try {
      await pb.collection('users').authWithPassword(email, password)
    } catch (cause) {
      if (statusOf(cause) === 403) {
        setNotice({
          error: true,
          text: '메일 확인을 마쳐야 로그인할 수 있습니다.',
          resend: email,
        })
      } else fail(cause, '이메일 또는 비밀번호가 맞지 않습니다.')
    }
  }

  const signUp = async (email: string, password: string, confirm: string) => {
    if (password !== confirm) {
      setNotice({ error: true, text: '비밀번호가 서로 다릅니다.' })
      return
    }
    try {
      await pb
        .collection('users')
        .create({ email, password, passwordConfirm: confirm })
    } catch (cause) {
      fail(
        cause,
        '가입할 수 없습니다. 이메일과 비밀번호(8자 이상)를 확인해 주세요.',
      )
      return
    }
    setSigningUp(false)
    try {
      await requestMail(email)
      setNotice({ error: false, text: '확인 메일을 보냈습니다.' })
    } catch (cause) {
      setNotice({
        error: true,
        text: errorText(cause, '확인 메일을 보내지 못했습니다.'),
        resend: email,
      })
    }
  }

  const submit = async (form: HTMLFormElement) => {
    const data = new FormData(form)
    const field = (name: string) => String(data.get(name) ?? '')
    setBusy(true)
    setNotice(null)
    if (resetting) {
      await sendReset(field('email'))
    } else if (signingUp) {
      await signUp(field('email'), field('password'), field('confirm'))
    } else await login(field('email'), field('password'))
    setBusy(false)
  }

  const sendReset = async (email: string) => {
    try {
      await pb.collection('users').requestPasswordReset(email)
      // 서버는 없는 주소여도 같게 답한다.
      setNotice({ error: false, text: '재설정 메일을 보냈습니다.' })
    } catch (cause) {
      fail(cause, '재설정 메일을 보내지 못했습니다.')
    }
  }

  const resend = (email: string) =>
    requestMail(email).then(
      () => setNotice({ error: false, text: '확인 메일을 보냈습니다.' }),
      (cause) => fail(cause, '확인 메일을 보내지 못했습니다.'),
    )

  const withGoogle = () => {
    setNotice(null)
    if (!google) {
      setNotice({ error: true, text: '구글 로그인이 설정되어 있지 않습니다.' })
      return
    }
    pb.collection('users')
      .authWithOAuth2({ provider: 'google' })
      .catch((cause) => fail(cause, '구글 로그인에 실패했습니다.'))
  }

  return (
    // 넓은 창은 브랜드 영역과 폼의 두 단, 좁은 창은 로고 아래 폼의 한 단이다.
    <main className="flex h-full flex-col overflow-y-auto md:flex-row md:overflow-hidden">
      <section className="relative mt-auto flex shrink-0 flex-col items-center px-8 pt-8 md:mt-0 md:min-h-0 md:flex-1 md:items-start md:pb-8">
        <svg
          className="absolute inset-0 hidden size-full md:block"
          aria-hidden="true"
        >
          <pattern
            id="login-grid"
            width="32"
            height="32"
            patternUnits="userSpaceOnUse"
          >
            <path className="stroke-panel" d="M32 0H0V32" fill="none" />
          </pattern>
          <rect width="100%" height="100%" fill="url(#login-grid)" />
        </svg>
        <h1 className="relative">
          <img src={logo} alt="MYSTERY PLAN" className="h-10" />
        </h1>
        <SceneBackdrop className="relative mt-8 hidden min-h-0 w-full flex-1 md:block" />
      </section>
      <div className="mb-auto flex shrink-0 justify-center p-8 md:mb-0 md:w-104 md:overflow-y-auto md:border-l md:border-edge md:bg-panel">
        <div className="my-auto flex w-72 flex-col gap-3">
          <form
            key={resetting ? 'reset' : String(signingUp)}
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
            {!resetting && (
              <input
                className={INPUT}
                name="password"
                type="password"
                placeholder="비밀번호"
                aria-label="비밀번호"
                autoComplete={signingUp ? 'new-password' : 'current-password'}
                required
              />
            )}
            {signingUp && !resetting && (
              <input
                className={INPUT}
                name="confirm"
                type="password"
                placeholder="비밀번호 확인"
                aria-label="비밀번호 확인"
                autoComplete="new-password"
                required
              />
            )}
            <Button type="submit" variant="primary" disabled={busy}>
              {resetting ? '재설정 메일 보내기' : signingUp ? '가입' : '로그인'}
            </Button>
          </form>
          {!resetting && (
            <Button onClick={withGoogle}>
              <img src={googleG} alt="" className="size-(--icon-size)" />
              구글로 로그인
            </Button>
          )}
          {!resetting && (
            <Button
              variant="ghost"
              onClick={() => {
                setSigningUp(!signingUp)
                setNotice(null)
              }}
            >
              {signingUp ? '로그인으로 돌아가기' : '이메일로 가입'}
            </Button>
          )}
          <Button
            variant="ghost"
            onClick={() => {
              setResetting(!resetting)
              setSigningUp(false)
              setNotice(null)
            }}
          >
            {resetting ? '로그인으로 돌아가기' : '비밀번호 재설정'}
          </Button>
          {notice && (
            <p
              role={notice.error ? 'alert' : 'status'}
              className={notice.error ? 'text-danger' : 'text-secondary'}
            >
              {notice.text}
            </p>
          )}
          {notice?.resend && (
            <Button onClick={() => void resend(notice.resend!)}>
              확인 메일 다시 보내기
            </Button>
          )}
        </div>
      </div>
    </main>
  )
}
