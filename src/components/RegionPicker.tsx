import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  boundingBox,
  clamp,
  distance,
  drawingToScreen,
  screenToDrawing,
  type Box,
} from '../geometry'
import { useEditorStore } from '../store'
import type { Point } from '../types'

/** 이 화면 거리(px)보다 짧게 끈 것은 지정으로 보지 않는다. */
const CLICK_SLOP = 4

interface RegionPickerProps {
  /** 도면 경계 안의 영역(도면 px, 정수) */
  onPick: (region: Box) => void
  onCancel: () => void
}

/**
 * 내보낼 영역을 도면 위에서 끌어 고른다. 화면 전체를 덮는 대화 상자라
 * 도면의 선택·그리기·단축키는 동작하지 않는다. Esc와 오른쪽 클릭은 취소다.
 */
export function RegionPicker({ onPick, onCancel }: RegionPickerProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const view = useEditorStore((s) => s.view)
  const canvas = useEditorStore((s) => s.project.canvas)
  /** 캔버스 자리. 대화 상자가 열려 있는 동안은 바뀌지 않는다. */
  const [area] = useState(() =>
    document.querySelector('main')!.getBoundingClientRect(),
  )
  /** 끌기 시작한 화면 좌표와 두 모서리(도면 좌표) */
  const [drag, setDrag] = useState<{
    origin: Point
    a: Point
    b: Point
  } | null>(null)

  useEffect(() => {
    const dialog = ref.current!
    if (!dialog.open) dialog.showModal()
  }, [])

  const pointAt = (e: ReactPointerEvent): Point => {
    const p = screenToDrawing(
      { x: e.clientX - area.left, y: e.clientY - area.top },
      view,
    )
    return {
      x: Math.round(clamp(p.x, 0, canvas.width)),
      y: Math.round(clamp(p.y, 0, canvas.height)),
    }
  }

  const box = drag && boundingBox([drag.a, drag.b])
  const corner = box && drawingToScreen(box, view)

  return (
    <dialog
      ref={ref}
      aria-label="출력 영역 지정"
      className="fixed inset-0 m-0 h-screen max-h-none w-screen max-w-none cursor-crosshair touch-none overflow-hidden border-0 bg-transparent p-0 outline-none select-none backdrop:bg-transparent"
      onCancel={(e) => {
        e.preventDefault()
        onCancel()
      }}
      onClose={onCancel}
      onContextMenu={(e) => {
        e.preventDefault()
        onCancel()
      }}
      onPointerDown={(e) => {
        const inside =
          e.clientX >= area.left &&
          e.clientX <= area.right &&
          e.clientY >= area.top &&
          e.clientY <= area.bottom
        if (e.button !== 0 || !inside) return
        e.currentTarget.setPointerCapture(e.pointerId)
        const point = pointAt(e)
        setDrag({ origin: { x: e.clientX, y: e.clientY }, a: point, b: point })
      }}
      onPointerMove={(e) => {
        if (drag) setDrag({ ...drag, b: pointAt(e) })
      }}
      onPointerUp={(e) => {
        if (!drag || e.button !== 0) return
        setDrag(null)
        const picked = boundingBox([drag.a, pointAt(e)])
        const moved = distance(drag.origin, { x: e.clientX, y: e.clientY })
        // 누르기만 했거나 도면 밖만 끈 것은 다시 고르게 둔다.
        if (moved > CLICK_SLOP && picked.width && picked.height) onPick(picked)
      }}
      onPointerCancel={() => setDrag(null)}
    >
      {/* 도면 밖은 어둡게 해 끌 수 있는 자리를 보인다. */}
      <div
        className="pointer-events-none fixed outline-2 outline-accent -outline-offset-2 outline-solid"
        style={{
          left: area.left,
          top: area.top,
          width: area.width,
          height: area.height,
          boxShadow: '0 0 0 100vmax rgb(0 0 0 / 50%)',
        }}
      />
      {box && corner && (
        <div
          data-testid="region-box"
          className="pointer-events-none fixed border border-dashed border-accent bg-accent-soft"
          style={{
            left: area.left + corner.x,
            top: area.top + corner.y,
            width: box.width * view.scale,
            height: box.height * view.scale,
          }}
        />
      )}
    </dialog>
  )
}
