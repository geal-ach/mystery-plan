import { useState } from 'react'
import logo from '../assets/logo-horizontal.svg'
import { Button } from '../components/Button'
import { agreeTerms, errorText, logout } from './client'
import { LegalLink } from './LegalLink'

/** 처음 접속한 계정(구글 로그인 등)이 이용약관과 개인정보처리방침에 동의하는 화면. 동의하기 전에는 서비스를 쓸 수 없다. */
export function ConsentScreen({ onDone }: { onDone: () => void }) {
  const [agreed, setAgreed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async () => {
    setBusy(true)
    setError('')
    try {
      await agreeTerms()
      onDone()
    } catch (cause) {
      setError(errorText(cause, '동의를 저장하지 못했습니다.'))
    }
    setBusy(false)
  }

  return (
    <main className="flex h-full items-center justify-center p-8">
      <div className="flex w-80 max-w-full flex-col gap-4">
        <h1>
          <img src={logo} alt="MYSTERY PLAN" className="h-12" />
        </h1>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-1 size-4 shrink-0 accent-accent"
          />
          <span>
            <LegalLink tab="terms">이용약관</LegalLink>과{' '}
            <LegalLink tab="privacy">개인정보처리방침</LegalLink>에 동의합니다.
          </span>
        </label>
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        <Button
          variant="primary"
          disabled={!agreed || busy}
          onClick={() => void submit()}
        >
          동의하고 시작
        </Button>
        <Button
          variant="quiet"
          disabled={busy}
          onClick={() => void logout().then(onDone, () => {})}
        >
          로그아웃
        </Button>
      </div>
    </main>
  )
}
