import { useState } from 'react'
import logo from '../assets/logo-horizontal.svg'
import { Button } from '../components/Button'
import { errorText, pb } from './client'
import { clearResetToken } from './resetToken'

const INPUT =
  'h-(--input-height) w-full rounded-(--radius) border border-edge bg-input px-2'

/** 메일의 링크로 들어와 새 비밀번호를 정한다. */
export function ResetPasswordScreen({
  token,
  onDone,
}: {
  token: string
  onDone: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [changed, setChanged] = useState(false)

  const submit = async (form: HTMLFormElement) => {
    const data = new FormData(form)
    const password = String(data.get('password') ?? '')
    const confirm = String(data.get('confirm') ?? '')
    if (password !== confirm) {
      setError('비밀번호가 서로 다릅니다.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await pb.collection('users').confirmPasswordReset(token, password, confirm)
      // 바꾸면 이전 로그인은 모두 무효다.
      pb.authStore.clear()
      clearResetToken()
      setChanged(true)
    } catch (cause) {
      setError(
        errorText(
          cause,
          '비밀번호를 바꾸지 못했습니다. 링크가 만료되었거나 비밀번호(8자 이상)가 맞지 않습니다.',
        ),
      )
    }
    setBusy(false)
  }

  return (
    <main className="flex h-full items-center justify-center p-8">
      <div className="flex w-72 flex-col gap-3">
        <h1>
          <img src={logo} alt="MYSTERY PLAN" className="h-10" />
        </h1>
        {changed ? (
          <>
            <p role="status">비밀번호를 바꿨습니다.</p>
            <Button variant="primary" onClick={onDone}>
              로그인
            </Button>
          </>
        ) : (
          <form
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              void submit(e.currentTarget)
            }}
          >
            <input
              className={INPUT}
              name="password"
              type="password"
              placeholder="새 비밀번호"
              aria-label="새 비밀번호"
              autoComplete="new-password"
              required
            />
            <input
              className={INPUT}
              name="confirm"
              type="password"
              placeholder="새 비밀번호 확인"
              aria-label="새 비밀번호 확인"
              autoComplete="new-password"
              required
            />
            <Button type="submit" variant="primary" disabled={busy}>
              비밀번호 바꾸기
            </Button>
            {error && (
              <p role="alert" className="text-danger">
                {error}
              </p>
            )}
            <Button variant="ghost" onClick={onDone}>
              로그인으로 돌아가기
            </Button>
          </form>
        )}
      </div>
    </main>
  )
}
