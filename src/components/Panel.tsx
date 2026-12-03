import type { ReactNode } from 'react'

interface PanelProps {
  title: string
  className: string
  children: ReactNode
}

export function Panel({ title, className, children }: PanelProps) {
  return (
    <aside className={`flex shrink-0 flex-col border-edge bg-panel ${className}`}>
      <h2 className="flex h-10 shrink-0 items-center border-b border-edge px-3 text-title font-semibold">
        {title}
      </h2>
      <div className="panel-scroll min-h-0 flex-1 py-3 pl-3 pr-1">
        <div className="flex flex-col gap-2">{children}</div>
      </div>
    </aside>
  )
}
