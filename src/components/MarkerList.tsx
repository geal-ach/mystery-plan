import { inVersion } from '../versions'
import { EyeOff } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { listedMarkers, MARKER_KINDS } from '../markers'
import { objectLabel } from '../objects'
import { selectObjects, useEditorStore } from '../store'
import type { NumberedMarkerObject } from '../types'
import { Button } from './Button'
import { MARKER_ICONS } from './MarkerIcons'

/** 목록의 한 줄: 종류, 번호, 이름, 설명 첫 줄 */
function MarkerItem({
  marker,
  selected,
  onSelect,
}: {
  marker: NumberedMarkerObject
  selected: boolean
  onSelect: () => void
}) {
  const ref = useRef<HTMLLIElement>(null)
  const Icon = MARKER_ICONS[marker.kind]
  const kind = MARKER_KINDS[marker.kind].name
  const firstLine = marker.description?.trim().split('\n')[0]

  // 도면에서 고른 마커가 목록 밖에 있으면 보이게 옮긴다.
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  return (
    <li ref={ref}>
      <Button
        size="custom"
        className="group w-full justify-start gap-2! px-2 py-1.5 text-left"
        aria-pressed={selected}
        onClick={onSelect}
      >
        <span
          className="flex w-11 shrink-0 items-center gap-1 tabular-nums"
          role="img"
          aria-label={`${kind} ${marker.number}`}
          title={kind}
        >
          <Icon />
          {marker.number}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate">{objectLabel(marker)}</span>
          {firstLine && (
            <span className="truncate text-title font-normal opacity-70 group-aria-pressed:opacity-100">
              {firstLine}
            </span>
          )}
        </span>
        {marker.hidden && <EyeOff className="lucide" aria-label="숨김" />}
      </Button>
    </li>
  )
}

/** 번호가 있는 마커의 목록. 누르면 도면에서 그 마커를 고른다. */
export function MarkerList() {
  const objects = useEditorStore(selectObjects)
  const selectedIds = useEditorStore((s) => s.selectedIds)
  const select = useEditorStore((s) => s.select)
  const setTool = useEditorStore((s) => s.setTool)
  const version = useEditorStore((s) => s.version)
  // 편집 버전에 없는 마커는 목록에도 없다.
  const markers = listedMarkers(objects).filter((m) => inVersion(m, version))

  if (!markers.length) {
    return <p className="text-secondary">마커가 없습니다.</p>
  }
  return (
    <ul className="flex flex-col gap-1">
      {markers.map((marker) => (
        <MarkerItem
          key={marker.id}
          marker={marker}
          selected={selectedIds.includes(marker.id)}
          onSelect={() => {
            // 놓는 중이었어도 고른 마커를 바로 고칠 수 있게 선택 도구로 바꾼다.
            setTool('select')
            select(marker.id)
          }}
        />
      ))}
    </ul>
  )
}
