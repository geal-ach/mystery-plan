import {
  ArrowDown,
  ArrowUp,
  BringToFront,
  SendToBack,
  Trash2,
  type LucideIcon,
} from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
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
  SNAP_NAMES,
  WINDOW_OPEN_STATES,
} from '../objects'
import { useEditorStore } from '../store'
import { ACCENT_COLORS } from '../theme'
import type { PlanObject, Size } from '../types'
import { Button } from './Button'
import { Panel } from './Panel'

const INPUT_CLASS =
  'h-(--input-height) min-w-0 flex-1 rounded-(--radius) border border-edge bg-input px-2 text-ink disabled:bg-panel disabled:text-muted'

/** 속성 묶음. 묶음 사이는 선 하나로 나눈다. */
function Section({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 border-t border-edge pt-2.5 first:border-t-0 first:pt-0">
      {children}
    </div>
  )
}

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
    <label className="flex min-w-0 items-center gap-2">
      <span className="w-8 shrink-0 text-secondary">{label}</span>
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
      <span className="text-secondary">{label}</span>
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          className="text-title"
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
            className="size-6 shrink-0 rounded-(--radius) border border-edge outline-offset-2 outline-accent enabled:cursor-pointer disabled:opacity-30 aria-pressed:outline-2 aria-pressed:outline-solid"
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

const ORDER_BUTTONS: { move: OrderMove; name: string; icon: LucideIcon }[] = [
  { move: 'front', name: '맨 앞', icon: BringToFront },
  { move: 'forward', name: '한 칸 앞', icon: ArrowUp },
  { move: 'backward', name: '한 칸 뒤', icon: ArrowDown },
  { move: 'back', name: '맨 뒤', icon: SendToBack },
]

/** 같은 층 안의 그리는 순서. 더 옮길 수 없는 단추는 잠긴다. */
function OrderButtons({ id }: { id: string }) {
  const objects = useEditorStore((s) => s.objects)
  const reorderSelected = useEditorStore((s) => s.reorderSelected)

  return (
    <div className="flex flex-col gap-1" role="group" aria-label="순서">
      <span className="text-secondary">순서</span>
      <div className="grid grid-cols-2 gap-2">
        {ORDER_BUTTONS.map(({ move, name, icon: Icon }) => (
          <Button
            key={move}
            disabled={!reorderObjects(objects, id, move)}
            onClick={() => reorderSelected(move)}
          >
            <Icon aria-hidden="true" />
            {name}
          </Button>
        ))}
      </div>
    </div>
  )
}

function DeleteButton({ ids }: { ids: string[] }) {
  const removeObjects = useEditorStore((s) => s.removeObjects)

  return (
    <Button variant="danger" onClick={() => removeObjects(ids)}>
      <Trash2 aria-hidden="true" />
      삭제
    </Button>
  )
}

/** 고른 객체의 속성. 기본 정보, 위치·크기, 회전, 색, 순서, 삭제 순이다. */
function ObjectFields({ object }: { object: PlanObject }) {
  const editObject = useEditorStore((s) => s.editObject)
  const edit = (
    change: (target: PlanObject, canvas: Size) => PlanObject | null,
  ) => editObject(object.id, change)

  return (
    <>
      <Section>
        <Field
          label="이름"
          value={objectLabel(object)}
          onCommit={(name) => edit((o) => renameObject(o, name))}
        />
        {object.type === 'window' && (
          <div className="flex flex-col gap-1" role="group" aria-label="열림">
            <span className="text-secondary">열림</span>
            <div className="grid grid-cols-3 gap-1">
              {WINDOW_OPEN_STATES.map(({ state, name }) => (
                <Button
                  key={state}
                  className="px-0! text-title"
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
          </div>
        )}
      </Section>

      <Section>
        <div className="grid grid-cols-2 gap-2">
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
              onCommit={(v) =>
                edit((o, canvas) => sizeObject(o, side, v, canvas))
              }
            />
          ))}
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
        </div>
      </Section>

      <Section>
        <Field label="회전" value={`${object.rotation}°`} disabled />
      </Section>

      <Section>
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
      </Section>

      <Section>
        <OrderButtons id={object.id} />
      </Section>

      <Section>
        <DeleteButton ids={[object.id]} />
      </Section>
    </>
  )
}

/** 아무것도 고르지 않았을 때 보이는 도면 속성. 보여 주기만 한다. */
function DocumentFields() {
  const { name, canvas, gridSize } = useEditorStore((s) => s.project)
  const snapMode = useEditorStore((s) => s.snapMode)
  const attachSnap = useEditorStore((s) => s.attachSnap)
  const rows = [
    ['도면 이름', name],
    ['격자 크기', `${gridSize}px`],
    ['격자 스냅', SNAP_NAMES[snapMode]],
    ['붙임 스냅', attachSnap ? '켜짐' : '꺼짐'],
    ['캔버스 크기', `${canvas.width} × ${canvas.height}px`],
  ]

  return (
    <dl className="flex flex-col">
      {rows.map(([label, value]) => (
        <div key={label} className="flex min-h-(--input-height) items-center gap-3">
          <dt className="w-24 shrink-0 text-secondary">{label}</dt>
          <dd className="min-w-0 wrap-break-word tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function PropertiesPanel() {
  const selectedIds = useEditorStore((s) => s.selectedIds)
  const selected = useEditorStore((s) =>
    s.selectedIds.length === 1
      ? s.objects.find((object) => object.id === s.selectedIds[0])
      : undefined,
  )
  const count = selectedIds.length

  return (
    <Panel title="속성" className="w-(--panel-right-width) border-l">
      {count === 0 && <DocumentFields />}
      {/* 다른 객체를 고르면 입력 칸을 새로 만든다. */}
      {selected && <ObjectFields key={selected.id} object={selected} />}
      {count > 1 && (
        <>
          <span>{count}개 선택</span>
          <DeleteButton ids={selectedIds} />
        </>
      )}
    </Panel>
  )
}
