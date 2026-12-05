import { CircleUser } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '../components/Button'
import { type Device, errorText, fetchSession, pb } from './client'
import { DeviceList } from './DeviceList'

export function AccountButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="ghost" title="계정" onClick={() => setOpen(true)}>
        <CircleUser aria-hidden="true" />
        계정
      </Button>
      {open && <AccountDialog onClose={() => setOpen(false)} />}
    </>
  )
}

function AccountDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [devices, setDevices] = useState<Device[]>([])
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
  }, [])

  useEffect(() => {
    fetchSession().then(
      (session) => setDevices(session.devices),
      (cause) => setError(errorText(cause, '기기 목록을 가져오지 못했습니다.')),
    )
  }, [version])

  return (
    <dialog
      ref={ref}
      aria-label="계정"
      onClose={onClose}
      className="m-auto w-80 rounded-(--radius-lg) border border-edge bg-panel p-4 text-ink backdrop:bg-app/60"
    >
      <div className="flex flex-col gap-3">
        <h2 className="truncate text-title font-semibold">
          {pb.authStore.record?.email}
        </h2>
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        <DeviceList
          devices={devices}
          onChange={() => setVersion((v) => v + 1)}
        />
        <Button onClick={() => ref.current?.close()}>닫기</Button>
      </div>
    </dialog>
  )
}
