import { useEffect, useState } from 'react'
import { type LegalTab, legalHash, legalTabOf } from '../legal'
import { DocFrame } from '../manual/DocFrame'
import { APP_TITLE, sectionsOf } from '../manual/docText'
import privacySource from './privacy.md?raw'
import termsSource from './terms.md?raw'

const TABS: { id: LegalTab; label: string; source: string }[] = [
  { id: 'terms', label: '이용약관', source: termsSource },
  { id: 'privacy', label: '개인정보처리방침', source: privacySource },
]

/** 글 한 줄. "- "는 목록 항목, "1. "은 번호 항목, 나머지는 문단이다. */
function Line({ text }: { text: string }) {
  if (text.startsWith('- ')) {
    return (
      <p className="pl-4 leading-relaxed text-secondary before:mr-2 before:content-['·']">
        {text.slice(2)}
      </p>
    )
  }
  if (/^\d+\.\s/.test(text)) {
    return <p className="pl-4 leading-relaxed text-secondary -indent-4">{text}</p>
  }
  return <p className="leading-relaxed text-secondary">{text}</p>
}

/** 로그인 없이 열리는 이용약관과 개인정보처리방침. */
export function LegalPage() {
  const [tab, setTab] = useState<LegalTab>(
    () => legalTabOf(location.hash) ?? 'terms',
  )
  useEffect(() => {
    const onHash = () => {
      const next = legalTabOf(location.hash)
      if (next) setTab(next)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const current = TABS.find((t) => t.id === tab) ?? TABS[0]
  useEffect(() => {
    document.title = current.label
    return () => {
      document.title = APP_TITLE
    }
  }, [current.label])

  return (
    <DocFrame
      tabs={TABS}
      tab={tab}
      onTab={(id) => {
        location.hash = legalHash(id as LegalTab)
      }}
      sections={sectionsOf(current.source)}
    >
      {(lines) => (
        <div className="flex flex-col gap-2">
          {lines.map((line, i) => (
            <Line key={i} text={line} />
          ))}
        </div>
      )}
    </DocFrame>
  )
}
