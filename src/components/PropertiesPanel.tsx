import { useState } from 'react'
import { useEditorStore } from '../store'
import { Button } from './Button'
import { Panel } from './Panel'

const FIELDS = ['이름', 'X', 'Y', '너비', '높이', '회전']

export function PropertiesPanel() {
  const selectedId = useEditorStore((s) => s.selectedId)
  const removeObject = useEditorStore((s) => s.removeObject)
  const hasSelection = useEditorStore((s) =>
    s.objects.some((object) => object.id === s.selectedId),
  )
  const interacting = useEditorStore((s) => s.interacting)

  // 고른 물건이 있을 때만 편다. 누르고 끄는 동안에는 캔버스 폭을 바꾸지 않는다.
  const [open, setOpen] = useState(false)
  if (!interacting && open !== hasSelection) setOpen(hasSelection)
  if (!open) return null

  return (
    <Panel title="속성" className="w-56 border-l">
      {FIELDS.map((field) => (
        <label key={field} className="flex items-center gap-2">
          <span className="w-9 shrink-0">{field}</span>
          <input
            className="min-w-0 flex-1 rounded border border-edge px-2 py-1 disabled:bg-deep"
            disabled
          />
        </label>
      ))}
      {selectedId && (
        <Button className="mt-1.5" onClick={() => removeObject(selectedId)}>
          삭제
        </Button>
      )}
    </Panel>
  )
}
