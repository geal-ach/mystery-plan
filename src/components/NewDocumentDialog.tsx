import { useEffect, useRef, useState } from 'react'
import type { Size } from '../types'
import { useSettings } from '../settings'
import { Button } from './Button'
import { CanvasSize } from './CanvasSize'

/** 새 도면을 만들 크기를 고른다. 만들기를 누르면 지금 도면은 비워진다. */
export function NewDocumentDialog({
  onCreate,
  onClose,
  replacing = true,
}: {
  onCreate: (size: Size) => void
  onClose: () => void
  /** 지금 도면이 비워지는지. 아니면 그 질문은 빼고 크기만 고른다. */
  replacing?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [size, setSize] = useState<Size>(() => useSettings.getState().canvas)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label="새 도면"
      onClose={onClose}
      className="m-auto w-64 rounded-(--radius-lg) border border-edge bg-panel p-4 text-ink backdrop:bg-app/60"
    >
      <div className="flex flex-col gap-3">
        <h2 className="text-title font-semibold">새 도면</h2>
        {replacing && <p>새 도면을 시작할까요? 지금 도면은 최근 작업에 남습니다.</p>}
        <CanvasSize size={size} onChange={setSize} />
        <div className="flex justify-end gap-2">
          <Button onClick={() => ref.current?.close()}>취소</Button>
          <Button
            variant="primary"
            onClick={() => {
              onCreate(size)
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
