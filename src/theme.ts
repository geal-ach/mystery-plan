/** Konva에서 쓰는 도면 색. index.css의 @theme 값과 같게 유지한다. */
export const COLORS = {
  background: '#FFFFFF',
  line: '#222222',
  subLine: '#777777',
  grid: '#E8E8E8',
  fill: '#F5F5F5',
  /** UI 강조색. 붙임 안내선에 쓴다. */
  accent: '#2563EB',
} as const

/** 속성 단에서 물건에 줄 수 있는 강조 색 */
export const ACCENT_COLORS = [
  { name: '빨강', value: '#DC2626' },
  { name: '파랑', value: '#2563EB' },
  { name: '초록', value: '#16A34A' },
  { name: '노랑', value: '#EAB308' },
  { name: '주황', value: '#EA580C' },
  { name: '보라', value: '#9333EA' },
] as const

/** 도형과 기호의 외곽선 굵기(도면 px) */
export const OUTLINE_WIDTH = 2
/** 라이브러리 기호의 안쪽 세부선 굵기(도면 px) */
export const DETAIL_WIDTH = 1.5
