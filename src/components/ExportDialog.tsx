import { useEffect, useRef, useState } from 'react'
import { downloadImage, type ExportOptions } from '../exportImage'
import { useEditorStore } from '../store'
import { Button } from './Button'

/** 배경·격자·배율을 고르고 PNG로 내려받는다. 열 때마다 흰 배경, 격자 없이 1배다. */
export function ExportDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [transparent, setTransparent] = useState(false)
  const [grid, setGrid] = useState(false)
  const [scale, setScale] = useState<ExportOptions['scale']>(1)

  useEffect(() => {
    const dialog = ref.current!
    if (!dialog.open) dialog.showModal()
  }, [])

  const download = async () => {
    const { project, objects } = useEditorStore.getState()
    const error = await downloadImage(project, objects, {
      transparent,
      grid,
      scale,
    })
    if (error) window.alert(error)
    onClose()
  }

  return (
    <dialog
      ref={ref}
      aria-label="PNG 내보내기"
      // Esc로 닫힐 때도 상태를 맞춘다.
      onClose={onClose}
      className="m-auto w-64 rounded-(--radius-lg) border border-edge bg-panel p-4 text-ink backdrop:bg-app/60"
    >
      <div className="flex flex-col gap-3">
        <h2 className="text-title font-semibold">PNG 내보내기</h2>
        <div className="flex gap-1" role="group" aria-label="배경">
          {[false, true].map((value) => (
            <Button
              key={String(value)}
              className="flex-1"
              aria-pressed={transparent === value}
              onClick={() => setTransparent(value)}
            >
              {value ? '투명 배경' : '흰 배경'}
            </Button>
          ))}
        </div>
        <label className="flex items-center gap-2 has-disabled:text-muted">
          <input
            type="checkbox"
            disabled={transparent}
            checked={grid && !transparent}
            onChange={(e) => setGrid(e.target.checked)}
          />
          격자
        </label>
        <div className="flex gap-1" role="group" aria-label="배율">
          {([1, 2] as const).map((value) => (
            <Button
              key={value}
              className="flex-1"
              aria-pressed={scale === value}
              onClick={() => setScale(value)}
            >
              {value}배
            </Button>
          ))}
        </div>
        <div className="flex justify-end gap-1">
          <Button onClick={onClose}>취소</Button>
          <Button variant="primary" onClick={() => void download()}>
            내려받기
          </Button>
        </div>
      </div>
    </dialog>
  )
}
