import { useState } from 'react'
import { Button } from '../components/Button'
import {
  type Device,
  errorText,
  logout,
  pb,
  removeDevice,
} from './client'

/** 등록 기기 목록과 로그아웃. 이 기기를 해제하면 로그아웃한다. */
export function DeviceList({
  devices,
  onChange,
  withLogout = true,
}: {
  devices: Device[]
  onChange: () => void
  /** 목록 아래에 로그아웃 버튼을 둔다. */
  withLogout?: boolean
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const run = async (task: () => Promise<unknown>, fallback: string) => {
    setBusy(true)
    setError('')
    try {
      await task()
    } catch (cause) {
      setError(errorText(cause, fallback))
    }
    setBusy(false)
  }

  const remove = (device: Device) =>
    void run(async () => {
      await removeDevice(device.id)
      if (device.current) pb.authStore.clear()
      else onChange()
    }, '해제하지 못했습니다.')

  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-2">
        {devices.map((device) => (
          <li
            key={device.id}
            className="flex items-center gap-2 rounded-(--radius) border border-edge bg-elevated px-3 py-2"
          >
            <div className="min-w-0 flex-1">
              <div className="truncate">
                {device.name}
                {device.current && ' (이 기기)'}
              </div>
              <div className="text-secondary">
                {new Date(device.updated.replace(' ', 'T')).toLocaleDateString(
                  'ko-KR',
                )}
              </div>
            </div>
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => remove(device)}
            >
              해제
            </Button>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {withLogout && (
        <Button
          disabled={busy}
          onClick={() => void run(logout, '로그아웃하지 못했습니다.')}
        >
          로그아웃
        </Button>
      )}
    </div>
  )
}
