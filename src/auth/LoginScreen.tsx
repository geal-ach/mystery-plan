import { useEffect, useState } from 'react'
import googleG from '../assets/google-g.svg'
import { Button } from '../components/Button'
import { errorText, pb, statusOf } from './client'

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
      fail(cause, '가입할 수 없습니다. 이메일과 비밀번호(8자 이상)를 확인해 주세요.')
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
    if (signingUp) {
      await signUp(field('email'), field('password'), field('confirm'))
    } else await login(field('email'), field('password'))
    setBusy(false)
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
    <main className="flex h-full items-center justify-center overflow-y-auto">
      <div className="flex w-72 flex-col gap-3">
        <h1 className="text-center font-bold tracking-wide">MYSTERY PLAN</h1>
        <form
          key={String(signingUp)}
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
            autoComplete={signingUp ? 'new-password' : 'current-password'}
            required
          />
          {signingUp && (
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
            {signingUp ? '가입' : '로그인'}
          </Button>
        </form>
        <Button onClick={withGoogle}>
          <img src={googleG} alt="" className="size-(--icon-size)" />
          구글로 로그인
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            setSigningUp(!signingUp)
            setNotice(null)
          }}
        >
          {signingUp ? '로그인으로 돌아가기' : '이메일로 가입'}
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
    </main>
  )
}
