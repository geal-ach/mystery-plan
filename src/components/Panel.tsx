import type { ReactNode } from 'react'

interface PanelProps {
  title: string
  className: string
  children: ReactNode
}

export function Panel({ title, className, children }: PanelProps) {
  return (
    <aside
      className={`flex shrink-0 flex-col overflow-y-auto border-edge bg-panel ${className}`}
    >
      <h2 className="border-b border-edge px-3 py-2 text-title font-semibold">
        {title}
      </h2>
      <div className="flex flex-col gap-1.5 p-3">{children}</div>
    </aside>
  )
}
