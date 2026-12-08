import { House } from 'lucide-react'
import type { ReactNode } from 'react'
import logo from '../assets/logo-horizontal.svg'
import { Button } from '../components/Button'
import type { DocTab, Section } from './docText'

/** 로그인 없이 열리는 문서 페이지의 공통 틀. 앱 상단바와 같은 상단바에 탭을 두고, 왼쪽에 구획 목록을 둔다. */
export function DocFrame({
  tabs,
  tab,
  onTab,
  sections,
  children,
}: {
  tabs: DocTab[]
  tab: string
  onTab: (id: string) => void
  sections: Section[]
  children: (lines: string[]) => ReactNode
}) {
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
        <div role="tablist" className="flex gap-1 border-l border-edge pl-2">
          {tabs.map((t) => (
            <Button
              key={t.id}
              variant="toggle"
              role="tab"
              aria-selected={t.id === tab}
              onClick={() => onTab(t.id)}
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
                        .getElementById(`doc-${s.title}`)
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
                id={s.title ? `doc-${s.title}` : undefined}
                className="flex scroll-mt-8 flex-col gap-3"
              >
                {s.title && (
                  <h2 className="border-b border-edge pb-2 text-title font-semibold">
                    {s.title}
                  </h2>
                )}
                {children(s.lines)}
              </section>
            ))}
          </div>
        </main>
      </div>
    </div>
  )
}
