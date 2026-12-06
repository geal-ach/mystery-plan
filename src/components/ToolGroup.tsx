import { ChevronDown } from 'lucide-react'
import { useEffect, useRef, useState, type ComponentType } from 'react'
import type { Tool } from '../types'
import { Button } from './Button'

export interface GroupTool {
  id: Exclude<Tool, 'object'>
  label: string
  icon: ComponentType<{ 'aria-hidden'?: 'true' }>
  tooltip: string
}

interface ToolGroupProps {
  name: string
  tools: readonly GroupTool[]
  current: Tool
  onSelect: (id: GroupTool['id']) => void
}

/** 마지막으로 고른 도구를 대표로 보이고, 펼침 표시로 묶음 안 도구를 고르는 버튼 */
export function ToolGroup({ name, tools, current, onSelect }: ToolGroupProps) {
  const [lastId, setLastId] = useState(tools[0].id)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const open = rect !== null

  const active = tools.find((t) => t.id === current)
  const rep = active ?? tools.find((t) => t.id === lastId) ?? tools[0]
  const Icon = rep.icon

  useEffect(() => {
    if (!open) return
    const close = () => setRect(null)
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close()
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
    }
  }, [open])

  const choose = (id: GroupTool['id']) => {
    setLastId(id)
    setRect(null)
    onSelect(id)
  }

  return (
    <div ref={root} className="relative col-span-2 min-w-0">
      <Button
        variant="quiet"
        size="tool"
        className="w-full pr-6"
        title={rep.tooltip}
        aria-pressed={active !== undefined}
        onClick={() => choose(rep.id)}
      >
        <Icon aria-hidden="true" />
        <span className="truncate">{rep.label}</span>
      </Button>
      <button
        type="button"
        aria-label={`${name} 도구 목록`}
        aria-haspopup="menu"
        aria-expanded={open}
        className="absolute inset-y-0 right-0 flex w-5 cursor-pointer items-center justify-center rounded-r-(--radius) opacity-70 hover:opacity-100"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() =>
          setRect(open ? null : (root.current?.getBoundingClientRect() ?? null))
        }
      >
        <ChevronDown size={12} aria-hidden="true" />
      </button>
      {rect && (
        <div
          role="menu"
          aria-label={name}
          className="fixed z-50 flex flex-col gap-1 rounded-(--radius) border border-edge bg-elevated p-1 shadow-lg"
          style={{ left: rect.left, top: rect.bottom + 4, minWidth: rect.width }}
        >
          {tools.map((t) => {
            const ItemIcon = t.icon
            return (
              <Button
                key={t.id}
                role="menuitem"
                variant="quiet"
                size="tool"
                title={t.tooltip}
                aria-pressed={current === t.id}
                onClick={() => choose(t.id)}
              >
                <ItemIcon aria-hidden="true" />
                {t.label}
              </Button>
            )
          })}
        </div>
      )}
    </div>
  )
}
