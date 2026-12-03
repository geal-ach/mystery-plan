import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  addRecentColor,
  hexToHsv,
  hexToRgb,
  hsvToHex,
  loadRecentColors,
  paintColor,
  parseHex,
  rgbToHex,
  withPaint,
  type ColorSlot,
  type Hsv,
  type Paint,
  type Rgb,
} from '../colors'
import { clamp } from '../geometry'
import { useEditorStore } from '../store'
import { Button } from './Button'

/** 화면 끝과 팝오버 사이의 간격(px) */
const MARGIN = 8

const INPUT_CLASS =
  'h-(--input-height) w-full min-w-0 rounded-(--radius) border border-edge bg-input px-1.5 text-ink tabular-nums'

/**
 * 값이 올바른 동안에만 바로 적용하는 입력 칸. 올바르지 않은 글은 적용하지
 * 않고, 칸을 벗어나면 지금 값으로 돌아간다.
 */
function LiveField<T>({
  label,
  value,
  parse,
  onPick,
}: {
  label: string
  value: string
  parse: (text: string) => T | null
  onPick: (parsed: T) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <label className="flex min-w-0 flex-col gap-0.5">
      <span className="text-title text-secondary">{label}</span>
      <input
        className={INPUT_CLASS}
        spellCheck={false}
        value={draft ?? value}
        aria-invalid={draft !== null && parse(draft) === null}
        onChange={(e) => {
          setDraft(e.target.value)
          const parsed = parse(e.target.value)
          if (parsed !== null) onPick(parsed)
        }}
        onBlur={() => setDraft(null)}
      />
    </label>
  )
}

/** 0부터 max까지의 정수만 받는다. */
const integer = (max: number) => (text: string) => {
  const number = /^\d{1,3}$/.test(text.trim()) ? Number(text) : null
  return number !== null && number <= max ? number : null
}

/** 가로가 채도, 세로가 명도인 면. 누르거나 끌어 고른다. */
function Spectrum({
  hsv,
  onPick,
}: {
  hsv: Hsv
  onPick: (s: number, v: number) => void
}) {
  const pick = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    onPick(
      clamp((e.clientX - rect.left) / rect.width, 0, 1),
      1 - clamp((e.clientY - rect.top) / rect.height, 0, 1),
    )
  }

  return (
    <div
      role="application"
      aria-label="색상 스펙트럼"
      className="relative h-36 cursor-crosshair touch-none rounded-(--radius) border border-edge"
      style={{
        background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h} 100% 50%))`,
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        pick(e)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) pick(e)
      }}
    >
      <div
        className="pointer-events-none absolute size-3 -translate-1/2 rounded-full border-2 border-white outline-1 outline-black/60 outline-solid"
        style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }}
      />
    </div>
  )
}

interface ColorPopoverProps {
  title: string
  objectId: string
  slot: ColorSlot
  /** 열 때의 색과 투명도. 취소하면 이대로 남는다. */
  initial: Paint
  /** 색 값이 없을 때 보여 줄 색 */
  base: string
  /** 색 값이 없으면 '없음'인 자리. 투명도를 만지면 색이 생긴다. */
  allowNone: boolean
  /** 화면에서 연 단추의 위쪽 */
  anchorTop: number
  onClose: () => void
}

/**
 * 사용자 지정 색 팝오버. 고르는 동안에는 도면에 미리 보이기만 하고,
 * 확인할 때 이력 한 건으로 적용한다. 바깥 클릭과 Esc는 취소다.
 */
export function ColorPopover({
  title,
  objectId,
  slot,
  initial,
  base,
  allowNone,
  anchorTop,
  onClose,
}: ColorPopoverProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const editObject = useEditorStore((s) => s.editObject)
  const setColorPreview = useEditorStore((s) => s.setColorPreview)
  const [draft, setDraft] = useState(initial)
  const [hsv, setHsv] = useState(() => hexToHsv(initial.color ?? base))
  /** 하나라도 골랐는지. 아니면 확인해도 바꾸지 않는다. */
  const [touched, setTouched] = useState(false)
  const [recent] = useState(loadRecentColors)

  const shown = parseHex(draft.color ?? base) ?? '#000000'
  const rgb = hexToRgb(shown)

  useLayoutEffect(() => {
    const dialog = ref.current!
    if (!dialog.open) dialog.showModal()
    const room = window.innerHeight - dialog.offsetHeight - MARGIN
    dialog.style.top = `${clamp(anchorTop - 40, MARGIN, Math.max(MARGIN, room))}px`
  }, [anchorTop])

  // 어떻게 닫히든 미리보기는 남기지 않는다.
  useEffect(() => () => setColorPreview(null), [setColorPreview])

  const update = (paint: Paint) => {
    setDraft(paint)
    setTouched(true)
    setColorPreview({ id: objectId, slot, paint })
  }
  const pickHsv = (next: Hsv) => {
    setHsv(next)
    update({ color: hsvToHex(next), opacity: draft.opacity })
  }
  const pickHex = (color: string, opacity = draft.opacity) => {
    setHsv(hexToHsv(color, hsv.h))
    update({ color, opacity })
  }
  const pickChannel = (channel: keyof Rgb, value: number) =>
    pickHex(rgbToHex({ ...rgb, [channel]: value }))
  const pickOpacity = (opacity: number) =>
    update({ color: draft.color ?? (allowNone ? shown : undefined), opacity })

  const confirm = () => {
    if (touched) {
      editObject(objectId, (object) => withPaint(object, slot, draft))
      addRecentColor({ color: shown, opacity: draft.opacity })
    }
    onClose()
  }

  return (
    <dialog
      ref={ref}
      aria-label={`${title} 사용자 지정`}
      // Esc로 닫힐 때도 상태를 맞춘다.
      onClose={onClose}
      // 안쪽은 내용이 덮으므로 대화 상자 자신을 누른 것은 바깥이다.
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
      className="fixed right-[calc(var(--panel-right-width)+8px)] bottom-auto left-auto m-0 w-60 rounded-(--radius-lg) border border-edge bg-panel p-0 text-ink shadow-xl backdrop:bg-transparent"
    >
      <div className="flex flex-col gap-2.5 p-3">
        <h2 className="text-title font-semibold">{title}</h2>
        <Spectrum hsv={hsv} onPick={(s, v) => pickHsv({ h: hsv.h, s, v })} />
        <input
          type="range"
          aria-label="색상"
          className="color-slider"
          min={0}
          max={359}
          value={Math.round(hsv.h)}
          style={
            {
              '--track':
                'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)',
            } as CSSProperties
          }
          onChange={(e) => pickHsv({ ...hsv, h: Number(e.target.value) })}
        />
        <div className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-1">
          <LiveField
            label="HEX"
            value={shown}
            parse={parseHex}
            onPick={(color) => pickHex(color)}
          />
          {(['r', 'g', 'b'] as const).map((channel) => (
            <LiveField
              key={channel}
              label={channel.toUpperCase()}
              value={String(rgb[channel])}
              parse={integer(255)}
              onPick={(value) => pickChannel(channel, value)}
            />
          ))}
        </div>
        <div className="flex items-end gap-2">
          <input
            type="range"
            aria-label="투명도 슬라이더"
            className="color-slider checker mb-2.5 min-w-0 flex-1"
            min={0}
            max={100}
            value={draft.opacity}
            style={
              {
                '--track': `linear-gradient(to right, ${paintColor(shown, 0)}, ${shown})`,
              } as CSSProperties
            }
            onChange={(e) => pickOpacity(Number(e.target.value))}
          />
          <div className="w-14 shrink-0">
            <LiveField
              label="투명도"
              value={String(Math.round(draft.opacity))}
              parse={integer(100)}
              onPick={pickOpacity}
            />
          </div>
        </div>
        <div
          className="grid grid-cols-6 justify-items-center gap-y-2 border-t border-edge pt-2.5"
          role="group"
          aria-label="최근 사용 색상"
        >
          {recent.length === 0 && (
            <span className="col-span-6 text-title text-muted">
              최근 색상 없음
            </span>
          )}
          {recent.map(({ color, opacity }) => (
            <button
              key={`${color}${opacity}`}
              type="button"
              title={`${color} · ${opacity}`}
              aria-label={`최근 색상 ${color} 투명도 ${opacity}`}
              className="checker size-6 cursor-pointer overflow-hidden rounded-(--radius) border border-edge"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pickHex(color, opacity)}
            >
              <span
                className="block size-full"
                style={{ backgroundColor: paintColor(color, opacity) }}
              />
            </button>
          ))}
        </div>
        <div className="flex justify-end gap-1">
          <Button onClick={onClose}>취소</Button>
          <Button variant="primary" onClick={confirm}>
            확인
          </Button>
        </div>
      </div>
    </dialog>
  )
}
