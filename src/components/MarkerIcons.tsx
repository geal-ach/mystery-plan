import { BODY_SHAPES, BODY_SIZE, DEFAULT_BODY_POSE } from '../markerShapes'
import { footprintStyle } from '../markers'
import { BLOOD_PATTERNS, BLOOD_SIZE } from '../traceShapes'
import type { MarkerKind, Size } from '../types'

/** 시신 마커의 기본 자세를 줄인 아이콘 */
function BodyIcon() {
  return (
    <svg
      className="lucide"
      viewBox={`0 0 ${BODY_SIZE.width} ${BODY_SIZE.height}`}
      fill="currentColor"
      aria-hidden="true"
    >
      <path d={BODY_SHAPES[DEFAULT_BODY_POSE].path} />
    </svg>
  )
}

/** 번호 표지. 목록의 실제 번호와 헷갈리지 않게 숫자 대신 #를 적는다. */
function EvidenceIcon() {
  return (
    <svg
      className="lucide"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M10.5 8l-1 8M14.5 8l-1 8M8 10.5h8M8 13.5h8" strokeWidth="1.5" />
    </svg>
  )
}

function TraceIcon({ path, size }: { path: string; size: Size }) {
  return (
    <svg
      className="lucide"
      viewBox={`0 0 ${size.width} ${size.height}`}
      fill="currentColor"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  )
}

/** 흩뿌린 혈흔을 줄인 아이콘 */
function BloodIcon() {
  return <TraceIcon path={BLOOD_PATTERNS[1].path} size={BLOOD_SIZE} />
}

/** 맨발 자국을 줄인 아이콘. 작게 줄여도 발자국으로 읽힌다. */
function FootprintIcon() {
  const { path, size } = footprintStyle('barefoot')
  return <TraceIcon path={path} size={size} />
}

/** 도구 버튼과 설명 목록이 함께 쓰는 종류 아이콘 */
export const MARKER_ICONS: Record<MarkerKind, () => React.JSX.Element> = {
  body: BodyIcon,
  evidence: EvidenceIcon,
  blood: BloodIcon,
  footprint: FootprintIcon,
}
