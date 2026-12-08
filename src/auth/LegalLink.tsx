import { type LegalTab, legalHref } from '../legal'

/** 약관 페이지로 가는 링크. 입력하던 화면을 잃지 않게 새 탭에서 연다. */
export function LegalLink({
  tab,
  children,
}: {
  tab: LegalTab
  children: string
}) {
  return (
    <a
      href={legalHref(tab)}
      target="_blank"
      rel="noreferrer"
      className="underline underline-offset-2 hover:text-accent"
    >
      {children}
    </a>
  )
}
