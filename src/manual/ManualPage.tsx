import { useEffect, useState } from 'react'
import { type ManualTab, manualHash, manualTabOf } from '../manual'
import { DocFrame } from './DocFrame'
import { APP_TITLE, sectionsOf } from './docText'
import guideSource from './guide.md?raw'
import legendSource from './legend.md?raw'

const TABS: { id: ManualTab; label: string; source: string }[] = [
  { id: 'guide', label: '사용법', source: guideSource },
  { id: 'legend', label: '기호 범례', source: legendSource },
]

/** "더블 침대 160×200 (반전 가능)" → 이름, 크기, 덧붙임 */
function symbolOf(text: string) {
  const m = /^(.*?)\s+(\d+×\d+)(.*)$/.exec(text)
  return m
    ? { name: m[1], size: m[2], note: m[3].trim() }
    : { name: text, size: '', note: '' }
}

function Guide({ lines }: { lines: string[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {lines.map((line, i) => {
        const text = line.replace(/^- /, '')
        const head = /^([^:]{1,24}):\s(.+)$/.exec(text)
        return (
          <li key={i} className="leading-relaxed text-secondary">
            {head ? (
              <>
                <b className="font-semibold text-ink">{head[1]}</b>
                {': '}
                {head[2]}
              </>
            ) : (
              text
            )}
          </li>
        )
      })}
    </ul>
  )
}

function Legend({ lines }: { lines: string[] }) {
  return (
    <div className="flex flex-col gap-3">
      {lines.map((line, i) => {
        // 한 줄이 " · "로 이어진 기호 목록이면 칸으로 나눈다. 문장은 그대로 둔다.
        if (!line.includes(' · ')) {
          return (
            <p key={i} className="leading-relaxed text-secondary">
              {line}
            </p>
          )
        }
        return (
          <ul
            key={i}
            className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-2"
          >
            {line.split(' · ').map((item, j) => {
              const { name, size, note } = symbolOf(item)
              return (
                <li
                  key={j}
                  className="rounded-(--radius) border border-edge bg-panel px-3 py-2"
                >
                  <span className="font-semibold">{name}</span>
                  {size && <span className="ml-2 text-muted">{size}</span>}
                  {note && (
                    <span className="mt-0.5 block text-secondary">{note}</span>
                  )}
                </li>
              )
            })}
          </ul>
        )
      })}
    </div>
  )
}

/** 로그인 없이 열리는 사용 설명서. 사용법과 기호 범례를 탭으로 나눠 보여 준다. */
export function ManualPage() {
  const [tab, setTab] = useState<ManualTab>(
    () => manualTabOf(location.hash) ?? 'guide',
  )
  useEffect(() => {
    const onHash = () => {
      const next = manualTabOf(location.hash)
      if (next) setTab(next)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  useEffect(() => {
    document.title = '사용 설명서'
    return () => {
      document.title = APP_TITLE
    }
  }, [])

  const current = TABS.find((t) => t.id === tab) ?? TABS[0]
  return (
    <DocFrame
      tabs={TABS}
      tab={tab}
      onTab={(id) => {
        location.hash = manualHash(id as ManualTab)
      }}
      sections={sectionsOf(current.source)}
    >
      {(lines) =>
        tab === 'legend' ? <Legend lines={lines} /> : <Guide lines={lines} />
      }
    </DocFrame>
  )
}
