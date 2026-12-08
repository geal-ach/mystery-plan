import { useState } from 'react'
import { Button } from '../components/Button'
import { DELETE_PHRASE, deleteAccount, type Plan } from './client'

const INPUT =
  'h-(--input-height) w-full rounded-(--radius) border border-edge bg-input px-2'

/** 계정 삭제. 이메일 계정은 비밀번호를, 외부 로그인 계정은 확인 문구를 다시 입력해야 지워진다. */
export function DeleteAccount({
  external,
  plan,
}: {
  /** 구글 등 외부 로그인 계정인지(비밀번호가 없다) */
  external: boolean
  plan: Plan | null
}) {
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ready = external ? value === DELETE_PHRASE : value.length > 0

  const submit = async () => {
    setBusy(true)
    setError('')
    try {
      // 지워지면 로그아웃 상태가 되어 로그인 화면으로 돌아간다.
      await deleteAccount(external ? { confirm: value } : { password: value })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '계정을 삭제하지 못했습니다.')
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-2 border-t border-edge pt-3">
      <Button
        variant="danger"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open)
          setValue('')
          setError('')
        }}
      >
        계정 삭제
      </Button>
      {open && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (ready) void submit()
          }}
        >
          <p role="status">
            계정을 지우면 클라우드에 저장한 도면, 기기 등록, 동의 기록이 모두 지워지고
            되돌릴 수 없습니다. 필요한 도면은 먼저 파일로 내려받아 두세요.
            {plan?.paid && ' 이용권도 함께 사라지며 환불되지 않습니다.'}
          </p>
          <input
            className={INPUT}
            type={external ? 'text' : 'password'}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={external ? `"${DELETE_PHRASE}" 입력` : '비밀번호'}
            aria-label={external ? '삭제 확인 문구' : '비밀번호'}
            autoComplete={external ? 'off' : 'current-password'}
          />
          {error && (
            <p role="alert" className="text-danger">
              {error}
            </p>
          )}
          <Button type="submit" variant="danger" disabled={!ready || busy}>
            계정 삭제
          </Button>
        </form>
      )}
    </div>
  )
}
