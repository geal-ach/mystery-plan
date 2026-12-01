import { Panel } from './Panel'

const FIELDS = ['이름', 'X', 'Y', '너비', '높이', '회전']

export function PropertiesPanel() {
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
    </Panel>
  )
}
