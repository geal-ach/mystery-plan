import type { ButtonHTMLAttributes } from 'react'

export function Button({
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={`whitespace-nowrap rounded border border-edge px-2.5 py-1 enabled:cursor-pointer enabled:not-aria-pressed:hover:bg-edge disabled:text-muted aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:font-semibold aria-pressed:text-background ${className}`}
      // 클릭 후 포커스가 남으면 스페이스·Enter가 캔버스 대신 버튼을 누르게 된다.
      onMouseDown={(e) => e.preventDefault()}
      {...props}
    />
  )
}
