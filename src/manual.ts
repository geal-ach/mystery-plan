export type ManualTab = 'guide' | 'legend'

const PREFIX = '#/manual'

/** 주소의 # 뒤가 사용 설명서를 가리키면 보여 줄 탭. 아니면 null이다. */
export const manualTabOf = (hash: string): ManualTab | null => {
  if (hash === PREFIX || hash === `${PREFIX}/guide`) return 'guide'
  if (hash === `${PREFIX}/legend`) return 'legend'
  return null
}

export const manualHash = (tab: ManualTab) => `${PREFIX}/${tab}`

/** 사용 설명서를 같은 탭에서 연다. 도면은 자동 보관되어 있어 잃지 않는다. */
export const openManual = () => {
  location.hash = PREFIX
}
