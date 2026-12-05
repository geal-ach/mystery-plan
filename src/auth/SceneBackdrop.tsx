/** 벽. 끊어진 자리가 문과 트인 곳이다. 좌표는 800×640이다. */
const WALLS = [
  'M380 600H40V40H760V600H450', // 바깥벽과 현관문 자리
  'M330 40V300M490 40V300',
  'M40 300H240M310 300H330',
  'M330 250H365M430 250H490',
  'M490 300H550M710 300H760',
  'M330 500V600M490 500V600',
].join('')

/** 문짝과 열리는 자취 */
const DOORS = [
  'M380 600V530A70 70 0 0 1 450 600',
  'M310 300V230A70 70 0 0 0 240 300',
  'M365 250V185A65 65 0 0 1 430 250',
].join('')

/**
 * 로그인 화면 브랜드 영역에 배경으로 까는 평면도. 꾸밈이라 읽어 주지 않는다.
 */
export function SceneBackdrop({ className }: { className: string }) {
  return (
    <svg
      className={`stroke-edge ${className}`}
      viewBox="0 0 800 640"
      aria-hidden="true"
      fill="none"
    >
      <path strokeWidth={5} d={WALLS} />
      <path strokeWidth={1.5} d={DOORS} />
    </svg>
  )
}
