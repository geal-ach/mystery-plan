import type { ButtonHTMLAttributes } from 'react'

/** 눌린 상태를 강조색으로 채운다. */
const PRESSED =
  'aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:font-semibold aria-pressed:text-on-accent'

const MUTED = 'disabled:text-muted'

const VARIANTS = {
  default: `border-edge bg-elevated enabled:not-aria-pressed:hover:bg-hover ${MUTED} ${PRESSED}`,
  /** 도구 패널의 버튼. 평소에는 배경과 테두리가 약해 패널에 묻히고, 올리면 드러난다. */
  quiet: `border-edge/40 bg-elevated/25 enabled:not-aria-pressed:hover:border-edge enabled:not-aria-pressed:hover:bg-hover ${MUTED} ${PRESSED}`,
  /** 평소에는 바탕이 없는 버튼 */
  ghost: `border-transparent enabled:not-aria-pressed:hover:bg-hover ${MUTED} ${PRESSED}`,
  /** 켜고 끄거나 고르는 버튼. 켜지거나 고른 것은 강조색으로 채운다. */
  toggle:
    'border-transparent enabled:not-aria-pressed:not-aria-selected:not-aria-current:hover:bg-hover aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-on-accent aria-selected:border-accent aria-selected:bg-accent aria-selected:text-on-accent aria-current:border-accent aria-current:bg-accent aria-current:text-on-accent',
  /** 화면의 주요 동작 */
  primary:
    'border-accent bg-accent font-semibold text-on-accent enabled:hover:border-accent-hover enabled:hover:bg-accent-hover disabled:opacity-50',
  danger: 'border-danger text-danger enabled:hover:bg-input',
}

const SIZES = {
  md: 'h-(--button-height) justify-center whitespace-nowrap px-3',
  /** 아이콘과 이름을 왼쪽에 맞추는 도구 버튼. 글자 시작선을 같게 둔다. */
  tool: 'h-(--button-height) justify-start whitespace-nowrap pl-2 pr-1',
  /** 상태바처럼 낮은 자리 */
  sm: 'h-6 justify-center whitespace-nowrap px-1.5',
  /** 크기와 배치를 쓰는 쪽에서 정한다. */
  custom: '',
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS
  size?: keyof typeof SIZES
}

export function Button({
  variant = 'default',
  size = 'md',
  className = '',
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-(--radius) border enabled:cursor-pointer ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      // 클릭 후 포커스가 남으면 스페이스·Enter가 캔버스 대신 버튼을 누르게 된다.
      onMouseDown={(e) => e.preventDefault()}
      {...props}
    />
  )
}
