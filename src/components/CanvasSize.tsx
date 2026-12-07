import { useRef, useState } from 'react'
import { CANVAS_RANGE } from '../files'
import type { Size } from '../types'
import { CANVAS_PRESETS, clampTo } from '../units'

const INPUT_CLASS =
  'h-(--input-height) min-w-0 rounded-(--radius) border border-edge bg-input px-2 text-ink tabular-nums'

const same = (a: Size, b: Size) =>
  a.width === b.width && a.height === b.height

/** 도면 크기. 자주 쓰는 크기를 고르거나 가로·세로를 직접 적는다. */
export function CanvasSize({
  size,
  onChange,
}: {
  size: Size
  onChange: (size: Size) => void
}) {
  const preset = CANVAS_PRESETS.find((p) => same(p.size, size))
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-secondary">캔버스 크기</span>
      <select
        aria-label="도면 크기"
        className={`${INPUT_CLASS} w-full`}
        value={preset?.name ?? ''}
        onChange={(e) => {
          const picked = CANVAS_PRESETS.find((p) => p.name === e.target.value)
          if (picked) onChange(picked.size)
          e.target.blur()
        }}
      >
        {!preset && <option value="">직접</option>}
        {CANVAS_PRESETS.map((p) => (
          <option key={p.name} value={p.name}>
            {p.name}
          </option>
        ))}
      </select>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
        {/* 바깥에서 크기가 바뀌면 칸을 새로 만들어 보여 준다. */}
        <SizeBox
          key={`w${size.width}`}
          label="가로"
          value={size.width}
          onCommit={(width) => onChange({ ...size, width })}
        />
        <span className="text-secondary" aria-hidden="true">
          ×
        </span>
        <SizeBox
          key={`h${size.height}`}
          label="세로"
          value={size.height}
          onCommit={(height) => onChange({ ...size, height })}
        />
      </div>
    </div>
  )
}

function SizeBox({
  label,
  value,
  onCommit,
}: {
  label: string
  value: number
  onCommit: (value: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const cancelled = useRef(false)

  return (
    <input
      aria-label={label}
      type="number"
      inputMode="numeric"
      min={CANVAS_RANGE.min}
      max={CANVAS_RANGE.max}
      className={INPUT_CLASS}
      value={draft ?? value}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const number = Number(draft)
        if (draft !== null && !cancelled.current && draft.trim() !== '') {
          if (Number.isFinite(number)) {
            onCommit(clampTo(number, CANVAS_RANGE))
          }
        }
        cancelled.current = false
        setDraft(null)
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return
        if (e.key !== 'Enter' && e.key !== 'Escape') return
        e.preventDefault()
        cancelled.current = e.key === 'Escape'
        e.currentTarget.blur()
      }}
    />
  )
}
