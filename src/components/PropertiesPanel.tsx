import { useRef, useState } from 'react'
import {
  canSetSize,
  isFillable,
  objectLabel,
  positionObject,
  reorderObjects,
  type OrderMove,
  renameObject,
  setDoorWidth,
  setWallThickness,
  sizeObject,
  WINDOW_OPEN_STATES,
} from '../objects'
import { useEditorStore } from '../store'
import { ACCENT_COLORS } from '../theme'
import type { PlanObject, Size } from '../types'
import { Button } from './Button'
import { Panel } from './Panel'

const INPUT_CLASS =
  'min-w-0 flex-1 rounded border border-edge bg-deep px-2 py-1 text-ink disabled:bg-panel disabled:text-muted'

/**
 * 입력 칸. Enter를 누르거나 칸을 벗어나면 확정하고 Esc는 원래 값으로 돌린다.
 * 손대지 않은 칸은 벗어나도 아무것도 바꾸지 않는다.
 */
function Field({
  label,
  value,
  disabled,
  onCommit,
}: {
  label: string
  value: string
  disabled?: boolean
  onCommit?: (text: string) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [seen, setSeen] = useState(value)
  const cancelled = useRef(false)
  // 실행 취소처럼 바깥에서 값이 바뀌면 입력하던 내용은 버린다.
  if (seen !== value) {
    setSeen(value)
    setDraft(null)
  }

  return (
    <label className="flex items-center gap-2">
      <span className="w-9 shrink-0">{label}</span>
      <input
        className={INPUT_CLASS}
        disabled={disabled}
        value={draft ?? value}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft !== null && !cancelled.current) onCommit?.(draft)
          cancelled.current = false
          setDraft(null)
        }}
        onKeyDown={(e) => {
          // 한글 조합 중의 Enter와 Esc는 입력기가 쓴다.
          if (e.nativeEvent.isComposing) return
          if (e.key !== 'Enter' && e.key !== 'Escape') return
          e.preventDefault()
          cancelled.current = e.key === 'Escape'
          e.currentTarget.blur()
        }}
      />
    </label>
  )
}

/** 화면에 보여 줄 수치. 소수 둘째 자리까지만 쓴다. */
const format = (value: number) => String(Math.round(value * 100) / 100)

/** 숫자 칸. 숫자가 아닌 입력은 버린다. */
function NumberField({
  label,
  value,
  disabled,
  onCommit,
}: {
  label: string
  value: number
  disabled?: boolean
  onCommit: (value: number) => void
}) {
  return (
    <Field
      label={label}
      value={format(value)}
      disabled={disabled}
      onCommit={(text) => {
        const number = Number(text.trim())
        if (text.trim() !== '' && Number.isFinite(number)) onCommit(number)
      }}
    />
  )
}

/** 기본색과 강조 색 여섯 개 중에서 고른다. */
function ColorPicker({
  label,
  value,
  disabled,
  onPick,
}: {
  label: string
  value: string | undefined
  disabled?: boolean
  onPick: (color: string | undefined) => void
}) {
  return (
    <div className="flex flex-col gap-1" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="flex items-center gap-1">
        <Button
          className="px-1! py-0! text-title"
          disabled={disabled}
          aria-pressed={!disabled && value === undefined}
          onClick={() => onPick(undefined)}
        >
          기본
        </Button>
        {ACCENT_COLORS.map((color) => (
          <button
            key={color.value}
            type="button"
            title={color.name}
            aria-label={`${label} ${color.name}`}
            aria-pressed={value === color.value}
            disabled={disabled}
            className="size-5 shrink-0 rounded border border-edge outline-offset-1 outline-ink enabled:cursor-pointer disabled:opacity-30 aria-pressed:outline-2 aria-pressed:outline-solid"
            style={{ backgroundColor: color.value }}
            // 입력 칸의 포커스를 옮기지 않는 다른 버튼과 같게 둔다.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(color.value)}
          />
        ))}
      </div>
    </div>
  )
}

const ORDER_BUTTONS: { move: OrderMove; name: string }[] = [
  { move: 'front', name: '맨 앞' },
  { move: 'forward', name: '한 칸 앞' },
  { move: 'backward', name: '한 칸 뒤' },
  { move: 'back', name: '맨 뒤' },
]

/** 같은 층 안의 그리는 순서. 더 옮길 수 없는 단추는 잠긴다. */
function OrderButtons({ id }: { id: string }) {
  const objects = useEditorStore((s) => s.objects)
  const reorderSelected = useEditorStore((s) => s.reorderSelected)

  return (
    <div className="flex flex-col gap-1" role="group" aria-label="순서">
      <span>순서</span>
      <div className="grid grid-cols-2 gap-1">
        {ORDER_BUTTONS.map(({ move, name }) => (
          <Button
            key={move}
            disabled={!reorderObjects(objects, id, move)}
            onClick={() => reorderSelected(move)}
          >
            {name}
          </Button>
        ))}
      </div>
    </div>
  )
}

function ObjectFields({ object }: { object: PlanObject }) {
  const editObject = useEditorStore((s) => s.editObject)
  const removeObjects = useEditorStore((s) => s.removeObjects)
  const edit = (
    change: (target: PlanObject, canvas: Size) => PlanObject | null,
  ) => editObject(object.id, change)

  return (
    <>
      <Field
        label="이름"
        value={objectLabel(object)}
        onCommit={(name) => edit((o) => renameObject(o, name))}
      />
      {(['x', 'y'] as const).map((axis) => (
        <NumberField
          key={axis}
          label={axis.toUpperCase()}
          value={object[axis]}
          onCommit={(v) =>
            edit((o, canvas) => positionObject(o, axis, v, canvas))
          }
        />
      ))}
      {(['width', 'height'] as const).map((side) => (
        <NumberField
          key={side}
          label={side === 'width' ? '너비' : '높이'}
          value={object[side]}
          disabled={!canSetSize(object, side)}
          onCommit={(v) => edit((o, canvas) => sizeObject(o, side, v, canvas))}
        />
      ))}
      <Field label="회전" value={`${object.rotation}°`} disabled />

      {object.type === 'wall' && (
        <NumberField
          label="두께"
          value={object.thickness}
          onCommit={(v) => edit((o) => setWallThickness(o, v))}
        />
      )}
      {object.type === 'door' && (
        <NumberField
          label="폭"
          value={object.doorWidth}
          onCommit={(v) => edit((o, canvas) => setDoorWidth(o, v, canvas))}
        />
      )}
      {object.type === 'window' && (
        <div className="flex flex-col gap-1" role="group" aria-label="열림">
          <span>열림</span>
          {WINDOW_OPEN_STATES.map(({ state, name }) => (
            <Button
              key={state}
              aria-pressed={object.openState === state}
              onClick={() =>
                edit((o) =>
                  o.type === 'window' ? { ...o, openState: state } : null,
                )
              }
            >
              {name}
            </Button>
          ))}
        </div>
      )}

      <ColorPicker
        label="선 색"
        value={object.strokeColor}
        onPick={(strokeColor) => edit((o) => ({ ...o, strokeColor }))}
      />
      <ColorPicker
        label="채우기"
        value={object.fillColor}
        disabled={!isFillable(object)}
        onPick={(fillColor) => edit((o) => ({ ...o, fillColor }))}
      />

      <OrderButtons id={object.id} />

      <Button className="mt-1.5" onClick={() => removeObjects([object.id])}>
        삭제
      </Button>
    </>
  )
}

export function PropertiesPanel() {
  const selectedIds = useEditorStore((s) => s.selectedIds)
  const removeObjects = useEditorStore((s) => s.removeObjects)
  const selected = useEditorStore((s) =>
    s.selectedIds.length === 1
      ? s.objects.find((object) => object.id === s.selectedIds[0])
      : undefined,
  )
  const interacting = useEditorStore((s) => s.interacting)
  const count = selectedIds.length

  // 고른 물건이 있을 때만 편다. 누르고 끄는 동안에는 캔버스 폭을 바꾸지 않는다.
  const hasSelection = count > 0
  const [open, setOpen] = useState(false)
  if (!interacting && open !== hasSelection) setOpen(hasSelection)
  if (!open) return null

  return (
    <Panel title="속성" className="w-56 border-l">
      {/* 다른 객체를 고르면 입력 칸을 새로 만든다. */}
      {selected && <ObjectFields key={selected.id} object={selected} />}
      {count > 1 && (
        <>
          <span>{count}개 선택</span>
          <Button className="mt-1.5" onClick={() => removeObjects(selectedIds)}>
            삭제
          </Button>
        </>
      )}
    </Panel>
  )
}
