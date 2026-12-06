import { useState } from 'react'
import { Button } from '../components/Button'
import { type Plan, redeemCode } from './client'

/** 후원 코드를 넣어 등급을 올린다. 설정 화면과 홈 화면이 같이 쓴다. */
export function RedeemForm({
  onRedeemed,
}: {
  onRedeemed: (plan: Plan) => void
}) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(
    null,
  )

  const redeem = async () => {
    setBusy(true)
    setNotice(null)
    try {
      const plan = await redeemCode(code)
      setCode('')
      setNotice({ error: false, text: '등급이 올랐습니다.' })
      onRedeemed(plan)
    } catch (cause) {
      setNotice({
        error: true,
        text:
          cause instanceof Error ? cause.message : '코드를 등록하지 못했습니다.',
      })
    }
    setBusy(false)
  }

  return (
    <>
      <form
        className="flex gap-1"
        onSubmit={(e) => {
          e.preventDefault()
          void redeem()
        }}
      >
        <input
          className="h-(--input-height) min-w-0 flex-1 rounded-(--radius) border border-edge bg-input px-2"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="후원 코드"
          aria-label="후원 코드"
          autoComplete="off"
          spellCheck={false}
        />
        <Button type="submit" disabled={busy || !code.trim()}>
          등록
        </Button>
      </form>
      {notice && (
        <p
          role={notice.error ? 'alert' : 'status'}
          className={notice.error ? 'text-danger' : undefined}
        >
          {notice.text}
        </p>
      )}
    </>
  )
}
