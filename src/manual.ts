export type ManualTab = 'guide' | 'legend'

const PREFIX = '#/manual'

/** 주소의 # 뒤가 사용 설명서를 가리키면 보여 줄 탭. 아니면 null이다. */
export const manualTabOf = (hash: string): ManualTab | null => {
  if (hash === PREFIX || hash === `${PREFIX}/guide`) return 'guide'
  if (hash === `${PREFIX}/legend`) return 'legend'
  return null
}

export const manualHash = (tab: ManualTab) => `${PREFIX}/${tab}`

/** 사용 설명서를 새 탭에서 연다. 편집 중인 도면 화면은 그대로 둔다. */
export const openManual = () =>
  window.open(location.pathname + location.search + PREFIX, '_blank')
