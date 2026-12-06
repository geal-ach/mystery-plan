import { useEffect, useRef, useState } from 'react'
import { Button } from '../components/Button'
import { AccountPanel } from './settings/AccountPanel'
import { AppearancePanel } from './settings/AppearancePanel'
import { EditorPanel } from './settings/EditorPanel'
import { HelpPanel } from './settings/HelpPanel'

const CATEGORIES = [
  { id: 'account', name: '계정 및 라이선스', Panel: AccountPanel },
  { id: 'editor', name: '도면 편집 환경', Panel: EditorPanel },
  { id: 'appearance', name: '화면 및 외관', Panel: AppearancePanel },
  { id: 'help', name: '도움말 및 정보', Panel: HelpPanel },
] as const

/** 설정. 왼쪽에서 카테고리를 고르면 오른쪽에 그 내용이 나온다. */
export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [id, setId] = useState<(typeof CATEGORIES)[number]['id']>('account')
  const { name, Panel } = CATEGORIES.find((c) => c.id === id)!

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
      aria-label="설정"
      onClose={onClose}
      className="m-auto h-[36rem] max-h-[90vh] w-176 max-w-[90vw] overflow-hidden rounded-(--radius-lg) border border-edge bg-panel text-ink backdrop:bg-app/60"
    >
      <div className="flex h-full">
        <nav
          aria-label="설정 카테고리"
          className="flex w-48 shrink-0 flex-col gap-1 border-r border-edge bg-app p-3"
        >
          <h2 className="px-2 pb-2 text-title font-semibold">설정</h2>
          {CATEGORIES.map((c) => (
            <Button
              key={c.id}
              variant="ghost"
              size="custom"
              className="h-(--button-height) justify-start px-2 text-left"
              aria-pressed={c.id === id}
              onClick={() => setId(c.id)}
            >
              {c.name}
            </Button>
          ))}
        </nav>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            <h3 className="pb-4 text-title font-semibold">{name}</h3>
            <Panel />
          </div>
          <div className="flex justify-end border-t border-edge p-3">
            <Button data-close onClick={() => ref.current?.close()}>
              닫기
            </Button>
          </div>
        </div>
      </div>
    </dialog>
  )
}
