import type { ReactNode } from 'react'

interface PanelProps {
  /** 머리 줄에 놓는 이름이나 탭 */
  title: ReactNode
  className: string
  children: ReactNode
}

export function Panel({ title, className, children }: PanelProps) {
  return (
    <aside className={`flex shrink-0 flex-col border-edge bg-panel ${className}`}>
      <div className="flex h-10 shrink-0 items-center border-b border-edge px-3 text-title font-semibold">
        {typeof title === 'string' ? (
          <h2 className="text-title">{title}</h2>
        ) : (
          title
        )}
      </div>
      <div className="panel-scroll min-h-0 flex-1 py-3 pl-3 pr-1">
        <div className="flex flex-col gap-2">{children}</div>
      </div>
    </aside>
  )
}
