import { useEffect, useRef, useState } from 'react'
import { Button } from '../components/Button'
import { type Device, errorText, fetchSession, logout, pb } from './client'
import { DeviceList } from './DeviceList'

const PROVIDER_NAMES: Record<string, string> = { google: '구글' }

/** 이 계정으로 로그인하는 방법들. 연결한 외부 로그인이 없으면 이메일이다. */
async function loginMethods(userId: string) {
  const linked = await pb.collection('users').listExternalAuths(userId)
  const names = linked.map((a) => PROVIDER_NAMES[a.provider] ?? a.provider)
  return names.length ? names.join(', ') : '이메일'
}

/** 계정 정보와 기기 관리. 진입점은 위쪽 바와 계정 창이다. */
export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [devices, setDevices] = useState<Device[]>([])
  const [method, setMethod] = useState('')
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const user = pb.authStore.record

  useEffect(() => {
    const dialog = ref.current
    if (!dialog || dialog.open) return
    dialog.showModal()
    // 처음 포커스가 로그아웃에 가면 Enter로 바로 로그아웃되므로 닫기에 둔다.
    dialog.querySelector<HTMLButtonElement>('[data-close]')?.focus()
  }, [])

  useEffect(() => {
    fetchSession().then(
      (session) => setDevices(session.devices),
      (cause) => setError(errorText(cause, '기기 목록을 가져오지 못했습니다.')),
    )
  }, [reload])

  useEffect(() => {
    if (!user) return
    loginMethods(user.id).then(setMethod, () => setMethod('확인할 수 없음'))
  }, [user])

  const signOut = async () => {
    setBusy(true)
    setError('')
    try {
      await logout()
    } catch (cause) {
      setError(errorText(cause, '로그아웃하지 못했습니다.'))
    }
    setBusy(false)
  }

  return (
    <dialog
      ref={ref}
      aria-label="설정"
      onClose={onClose}
      className="m-auto max-h-[90vh] w-96 max-w-[90vw] rounded-(--radius-lg) border border-edge bg-panel p-4 text-ink backdrop:bg-app/60"
    >
      <div className="flex flex-col gap-4">
        <h2 className="text-title font-semibold">설정</h2>
        <section aria-label="계정" className="flex flex-col gap-3">
          <h3 className="font-semibold">계정</h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-secondary">이메일</dt>
            <dd className="min-w-0 truncate">{user?.email}</dd>
            <dt className="text-secondary">로그인 방식</dt>
            <dd>{method}</dd>
          </dl>
          <h4 className="text-secondary">기기</h4>
          <DeviceList
            devices={devices}
            withLogout={false}
            onChange={() => setReload((n) => n + 1)}
          />
          {error && (
            <p role="alert" className="text-danger">
              {error}
            </p>
          )}
          <Button disabled={busy} onClick={() => void signOut()}>
            로그아웃
          </Button>
        </section>
        <div className="flex justify-end">
          <Button data-close onClick={() => ref.current?.close()}>
            닫기
          </Button>
        </div>
      </div>
    </dialog>
  )
}
