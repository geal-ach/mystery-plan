export type LegalTab = 'terms' | 'privacy'

const PREFIX = '#/legal/'

/** 주소의 # 뒤가 이용약관이나 개인정보처리방침을 가리키면 보여 줄 탭. 아니면 null이다. */
export const legalTabOf = (hash: string): LegalTab | null =>
  hash === `${PREFIX}terms` ? 'terms' : hash === `${PREFIX}privacy` ? 'privacy' : null

export const legalHash = (tab: LegalTab) => `${PREFIX}${tab}`

/** 새 탭에서 열 때 쓰는 주소. 가입 중이던 입력을 잃지 않게 한다. */
export const legalHref = (tab: LegalTab) =>
  location.pathname + location.search + legalHash(tab)
