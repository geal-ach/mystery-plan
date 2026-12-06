const SVG = {
  className: 'lucide',
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const

/** 기준점의 점에서 번호를 적은 원으로 선이 이어진 아이콘 */
export function CalloutNumberIcon() {
  return (
    <svg {...SVG}>
      <circle cx="16" cy="8" r="5" />
      <path d="M15 6.5l1.2-.8v4.6M5.5 18.5l6-6" />
      <circle cx="4" cy="20" r="1.5" fill="currentColor" />
    </svg>
  )
}

/** 기준점의 점에서 글을 적은 상자로 선이 이어진 아이콘 */
export function CalloutNoteIcon() {
  return (
    <svg {...SVG}>
      <rect x="9" y="3" width="13" height="10" rx="1.5" />
      <path d="M12 7h7M12 9.5h4M5.5 18.5l4-5" />
      <circle cx="4" cy="20" r="1.5" fill="currentColor" />
    </svg>
  )
}
