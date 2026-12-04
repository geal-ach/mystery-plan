import { useRef, useState } from 'react'

/** 이름을 고치는 칸. Enter나 칸을 벗어나면 확정하고 Esc는 취소한다. */
export function NameInput({
  label,
  name,
  maxLength,
  className,
  onDone,
}: {
  label: string
  name: string
  maxLength: number
  className: string
  /** 취소했으면 null이다. */
  onDone: (name: string | null) => void
}) {
  const [draft, setDraft] = useState(name)
  const cancelled = useRef(false)

  return (
    <input
      aria-label={label}
      autoFocus
      maxLength={maxLength}
      className={`h-7 rounded-(--radius) border border-edge bg-input px-2 text-ink ${className}`}
      value={draft}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => onDone(cancelled.current ? null : draft)}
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
