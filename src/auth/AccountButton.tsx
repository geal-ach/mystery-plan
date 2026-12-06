import { CircleUser } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '../components/Button'
import { errorText, logout, pb } from './client'
import { SettingsDialog } from './SettingsDialog'

export function AccountButton() {
  const [open, setOpen] = useState<'account' | 'settings' | null>(null)
  return (
    <>
      <Button variant="ghost" title="계정" onClick={() => setOpen('account')}>
        <CircleUser aria-hidden="true" />
        <span className="max-[85rem]:sr-only">계정</span>
      </Button>
      {open === 'account' && (
        <AccountDialog
          onSettings={() => setOpen('settings')}
          onClose={() => setOpen((now) => (now === 'account' ? null : now))}
        />
      )}
      {open === 'settings' && <SettingsDialog onClose={() => setOpen(null)} />}
    </>
  )
}

function AccountDialog({
  onSettings,
  onClose,
}: {
  onSettings: () => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const dialog = ref.current
    if (!dialog || dialog.open) return
    dialog.showModal()
    // 처음 포커스가 로그아웃에 가면 Enter로 바로 로그아웃되므로 닫기에 둔다.
    dialog.querySelector<HTMLButtonElement>('[data-close]')?.focus()
  }, [])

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
        <Button onClick={onSettings}>설정</Button>
        <Button
          onClick={() =>
            void logout().catch((cause) =>
              setError(errorText(cause, '로그아웃하지 못했습니다.')),
            )
          }
        >
          로그아웃
        </Button>
        <Button data-close onClick={() => ref.current?.close()}>
          닫기
        </Button>
      </div>
    </dialog>
  )
}
