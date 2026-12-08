import { House } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { type ManualTab, manualHash, manualTabOf } from '../manual'
import { Button } from '../components/Button'
import logo from '../assets/logo-horizontal.svg'
import guideSource from './guide.md?raw'
import legendSource from './legend.md?raw'

interface Section {
  title: string
  lines: string[]
}

const TABS: { id: ManualTab; label: string; source: string }[] = [
  { id: 'guide', label: '사용법', source: guideSource },
  { id: 'legend', label: '기호 범례', source: legendSource },
]

/** "# 제목"은 쪽 제목이라 버리고, "## 제목"마다 한 구획으로 나눈다. 구획 앞의 글은 제목 없는 구획이 된다. */
function sectionsOf(source: string): Section[] {
  const sections: Section[] = [{ title: '', lines: [] }]
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('# ')) continue
    if (line.startsWith('## ')) sections.push({ title: line.slice(3), lines: [] })
    else sections[sections.length - 1].lines.push(line)
  }
  return sections.filter((s) => s.title || s.lines.length)
}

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
      document.title = '미스터리 플랜'
    }
  }, [])

  const current = TABS.find((t) => t.id === tab) ?? TABS[0]
  const sections = sectionsOf(current.source)
  const body = (lines: string[]): ReactNode =>
    tab === 'legend' ? <Legend lines={lines} /> : <Guide lines={lines} />

  return (
    <div className="flex h-full flex-col bg-app text-ink">
      <header className="flex h-(--toolbar-height) shrink-0 items-center gap-3 overflow-x-hidden border-b border-edge bg-app px-3">
        {/* 앱 주소(해시 없음)로 가면 앱 홈이 열린다. */}
        <Button
          variant="ghost"
          title="홈"
          onClick={() => location.assign(location.pathname + location.search)}
        >
          <House aria-hidden="true" />
          <span className="max-bar:sr-only">홈</span>
        </Button>
        <h1 className="shrink-0">
          <a href={location.pathname + location.search}>
            <img src={logo} alt="MYSTERY PLAN" className="h-8" />
          </a>
        </h1>
        <div
          role="tablist"
          className="flex gap-1 border-l border-edge pl-2"
        >
          {TABS.map((t) => (
            <Button
              key={t.id}
              variant="toggle"
              role="tab"
              aria-selected={t.id === tab}
              onClick={() => {
                location.hash = manualHash(t.id)
              }}
            >
              {t.label}
            </Button>
          ))}
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <nav
          aria-label="구획"
          className="hidden w-56 shrink-0 overflow-y-auto border-r border-edge bg-panel p-3 md:block"
        >
          <ul className="flex flex-col gap-0.5">
            {sections
              .filter((s) => s.title)
              .map((s) => (
                <li key={s.title}>
                  <button
                    type="button"
                    onClick={() =>
                      document
                        .getElementById(`manual-${s.title}`)
                        ?.scrollIntoView({ block: 'start' })
                    }
                    className="w-full cursor-pointer rounded-(--radius) px-2 py-1.5 text-left text-secondary hover:bg-hover hover:text-ink"
                  >
                    {s.title}
                  </button>
                </li>
              ))}
          </ul>
        </nav>
        <main key={tab} className="min-w-0 flex-1 overflow-y-auto scroll-smooth">
          <div className="mx-auto flex max-w-4xl flex-col gap-8 px-6 py-8">
            {sections.map((s, i) => (
              <section
                key={i}
                id={s.title ? `manual-${s.title}` : undefined}
                className="flex scroll-mt-8 flex-col gap-3"
              >
                {s.title && (
                  <h2 className="border-b border-edge pb-2 text-title font-semibold">
                    {s.title}
                  </h2>
                )}
                {body(s.lines)}
              </section>
            ))}
          </div>
        </main>
      </div>
    </div>
  )
}
