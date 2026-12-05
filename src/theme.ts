/** Konva에서 쓰는 도면 색. index.css의 --canvas-* 값과 같게 유지한다. */
export const COLORS = {
  background: '#FFFFFF',
  line: '#000000',
  subLine: '#777777',
  grid: '#E5E5E5',
  /** 화면 격자에서 5칸마다 긋는 선 */
  gridMajor: '#D2D2D2',
  fill: '#F5F5F5',
  /** 편집 표시(선택 상자·손잡이·범위 상자·붙임 안내선). 도면 선에는 쓰지 않는다. */
  selection: '#3575D5',
  /** 마우스를 올린 객체의 상자 */
  hover: 'rgba(53, 117, 213, 0.45)',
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

/** 증거 표지의 기본색. 강조 색의 노랑과 같다. */
export const EVIDENCE_COLOR = '#EAB308'

/** 도형과 기호의 외곽선 굵기(도면 px) */
export const OUTLINE_WIDTH = 2
/** 속성 단에서 줄 수 있는 선 두께. 기본은 OUTLINE_WIDTH다. */
export const LINE_WIDTH_RANGE = { min: 1, max: 10 }
/** 라이브러리 기호의 안쪽 세부선 굵기(도면 px) */
export const DETAIL_WIDTH = 1.5
