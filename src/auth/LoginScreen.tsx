import { useEffect, useState } from 'react'
import googleG from '../assets/google-g.svg'
import loginPlan from '../assets/login-plan.png'
import logo from '../assets/logo-horizontal.svg'
import { Button } from '../components/Button'
import { legalHref } from '../legal'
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

/** 가입 중이던 입력을 잃지 않게 새 탭에서 연다. */
function LegalLink({ tab, children }: { tab: 'terms' | 'privacy'; children: string }) {
  return (
    <a
      href={legalHref(tab)}
      target="_blank"
      rel="noreferrer"
      className="underline underline-offset-2 hover:text-accent"
    >
      {children}
    </a>
  )
}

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

  const signUp = async (
    email: string,
    password: string,
    confirm: string,
    agreed: boolean,
  ) => {
    if (!agreed) {
      setNotice({
        error: true,
        text: '이용약관과 개인정보처리방침에 동의해 주세요.',
      })
      return
    }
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
      await signUp(
        field('email'),
        field('password'),
        field('confirm'),
        field('agree') === 'on',
      )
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
        <img
          src={loginPlan}
          alt=""
          className="absolute inset-12 hidden size-[calc(100%-6rem)] object-contain object-center md:block"
        />
        <h1 className="relative">
          <img src={logo} alt="MYSTERY PLAN" className="h-12" />
        </h1>
      </section>
      <div className="mb-auto flex shrink-0 justify-center p-8 md:mb-0 md:w-1/3 md:min-w-[420px] md:overflow-y-auto md:border-l md:border-edge md:bg-panel">
        <div className="my-auto flex w-80 max-w-full flex-col gap-3">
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
            {signingUp && !resetting && (
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  name="agree"
                  required
                  className="mt-1 size-4 shrink-0 accent-accent"
                />
                <span>
                  <LegalLink tab="terms">이용약관</LegalLink>과{' '}
                  <LegalLink tab="privacy">개인정보처리방침</LegalLink>에
                  동의합니다.
                </span>
              </label>
            )}
            {/* 오류가 나타나도 아래 단추가 밀리지 않게 자리를 늘 둔다. */}
            <div className="flex min-h-11 items-center">
              {notice && (
                <p
                  role={notice.error ? 'alert' : 'status'}
                  className={notice.error ? 'text-danger' : 'text-secondary'}
                >
                  {notice.text}
                </p>
              )}
            </div>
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
              variant="quiet"
              onClick={() => {
                setSigningUp(!signingUp)
                setNotice(null)
              }}
            >
              {signingUp ? '로그인으로 돌아가기' : '이메일로 가입'}
            </Button>
          )}
          <Button
            variant="quiet"
            onClick={() => {
              setResetting(!resetting)
              setSigningUp(false)
              setNotice(null)
            }}
          >
            {resetting ? '로그인으로 돌아가기' : '비밀번호 재설정'}
          </Button>
          {notice?.resend && (
            <Button onClick={() => void resend(notice.resend!)}>
              확인 메일 다시 보내기
            </Button>
          )}
          <nav aria-label="약관" className="flex justify-center gap-4 pt-2">
            <a href={legalHref('terms')} className="text-secondary hover:text-ink">
              이용약관
            </a>
            <a
              href={legalHref('privacy')}
              className="text-secondary hover:text-ink"
            >
              개인정보처리방침
            </a>
          </nav>
        </div>
      </div>
    </main>
  )
}
