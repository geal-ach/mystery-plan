import { useEffect, useRef, useState } from 'react'
import { buildTemplate, type Template, TEMPLATES } from '../templates'
import type { DocumentSnapshot, Size } from '../types'
import { useSettings } from '../settings'
import { Button } from './Button'
import { CanvasSize } from './CanvasSize'

/** 새 도면의 시작(빈 도면이나 템플릿)과 크기를 고른다. 만들기를 누르면 지금 도면은 비워진다. */
export function NewDocumentDialog({
  onCreate,
  onClose,
  replacing = true,
}: {
  /** 템플릿을 골랐으면 그 구조의 도면(start)이 함께 온다. */
  onCreate: (size: Size, start?: DocumentSnapshot) => void
  onClose: () => void
  /** 지금 도면이 비워지는지. 아니면 그 질문은 빼고 크기만 고른다. */
  replacing?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [size, setSize] = useState<Size>(() => useSettings.getState().canvas)
  const [template, setTemplate] = useState<Template | null>(null)

  const choose = (next: Template | null) => {
    setTemplate(next)
    if (next) setSize({ ...next.canvas })
  }

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label="새 도면"
      onClose={onClose}
      className="m-auto w-80 rounded-(--radius-lg) border border-edge bg-panel p-4 text-ink backdrop:bg-app/60"
    >
      <div className="flex flex-col gap-3">
        <h2 className="text-title font-semibold">새 도면</h2>
        {replacing && <p>새 도면을 시작할까요? 지금 도면은 최근 작업에 남습니다.</p>}
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="시작">
          <Button aria-pressed={template === null} onClick={() => choose(null)}>
            빈 도면
          </Button>
          {TEMPLATES.map((t) => (
            <Button
              key={t.id}
              aria-pressed={template?.id === t.id}
              onClick={() => choose(t)}
            >
              {t.name}
            </Button>
          ))}
        </div>
        <CanvasSize size={size} onChange={setSize} />
        <div className="flex justify-end gap-2">
          <Button onClick={() => ref.current?.close()}>취소</Button>
          <Button
            variant="primary"
            onClick={() => {
              onCreate(size, template ? buildTemplate({ ...template, canvas: size }) : undefined)
              ref.current?.close()
            }}
          >
            만들기
          </Button>
        </div>
      </div>
    </dialog>
  )
}
