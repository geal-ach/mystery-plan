import { Minus, Pipette, Plus } from 'lucide-react'
import { useState } from 'react'
import { paintColor, readPaint, type ColorSlot } from '../colors'
import { useEditorStore } from '../store'
import { ACCENT_COLORS, COLORS } from '../theme'
import type { PlanObject } from '../types'
import { Button } from './Button'
import { ColorPopover } from './ColorPopover'

const SWATCH =
  'size-6 shrink-0 rounded-(--radius) border border-edge outline-offset-2 outline-accent enabled:cursor-pointer disabled:opacity-30 aria-pressed:outline-2 aria-pressed:outline-solid'

interface ColorPickerProps {
  label: string
  object: PlanObject
  slot: ColorSlot
  /** 색 값이 없을 때 도면에 보이는 색. 팝오버의 첫 색이다. */
  base?: string
  disabled?: boolean
  /**
   * '없음'이 따로 있는 자리. 없음이 값 없음이며, 기본 견본은 도면 선 색을
   * 값으로 남긴다.
   */
  allowNone?: boolean
  /** 견본을 골랐을 때. 투명도는 그대로 둔다. */
  onPick: (color: string | undefined) => void
}

/** 모든 색 자리가 함께 쓰는 선택 줄: 기본, 강조 색 여섯 개, 사용자 지정 */
export function ColorPicker({
  label,
  object,
  slot,
  base = COLORS.line,
  disabled,
  allowNone = false,
  onPick,
}: ColorPickerProps) {
  /** 팝오버가 열려 있으면 연 단추의 화면 위쪽 */
  const [anchorTop, setAnchorTop] = useState<number | null>(null)
  const paint = readPaint(object, slot)
  const palette = useEditorStore((s) => s.palette)
  const togglePaletteColor = useEditorStore((s) => s.togglePaletteColor)
  const value = paint.color
  const standard = allowNone ? COLORS.line : undefined
  const custom =
    value !== undefined &&
    value !== standard &&
    !ACCENT_COLORS.some((color) => color.value === value)

  const mine = value?.toUpperCase()
  const saved = mine !== undefined && palette.includes(mine)

  return (
    <div className="flex flex-col gap-1" role="group" aria-label={label}>
      <div className="flex items-center justify-between">
        <span className="text-secondary">{label}</span>
        {allowNone && (
          <Button
            size="sm"
            className="text-title"
            aria-label={`${label} 없음`}
            aria-pressed={value === undefined}
            onClick={() => onPick(undefined)}
          >
            없음
          </Button>
        )}
      </div>
      <div className="flex items-center gap-1">
        <Button
          size="sm"
          className="text-title"
          disabled={disabled}
          aria-pressed={!disabled && value === standard}
          onClick={() => onPick(standard)}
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
            className={SWATCH}
            style={{ backgroundColor: color.value }}
            // 입력 칸의 포커스를 옮기지 않는 다른 버튼과 같게 둔다.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(color.value)}
          />
        ))}
        {/* 팔레트에 없는 색을 쓰는 중이면 그 색으로 칠해 보인다. */}
        <button
          type="button"
          title="사용자 지정"
          aria-label={`${label} 사용자 지정`}
          aria-haspopup="dialog"
          aria-pressed={custom}
          disabled={disabled}
          className={`${SWATCH} flex items-center justify-center bg-elevated`}
          style={
            custom
              ? { backgroundColor: paintColor(value, paint.opacity) }
              : undefined
          }
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) =>
            setAnchorTop(e.currentTarget.getBoundingClientRect().top)
          }
        >
          <Pipette
            aria-hidden="true"
            className={custom ? 'text-white mix-blend-difference' : ''}
          />
        </button>
      </div>
      <div
        className="flex flex-wrap items-center gap-1"
        role="group"
        aria-label={`${label} 내 색상`}
      >
        <button
          type="button"
          title={saved ? '내 색상에서 빼기' : '내 색상에 더하기'}
          aria-label={`${label} ${saved ? '내 색상에서 빼기' : '내 색상에 더하기'}`}
          disabled={disabled || value === undefined}
          className={`${SWATCH} flex items-center justify-center bg-elevated`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => value && togglePaletteColor(value)}
        >
          {saved ? <Minus aria-hidden="true" /> : <Plus aria-hidden="true" />}
        </button>
        {palette.map((color) => (
          <button
            key={color}
            type="button"
            title={color}
            aria-label={`${label} 내 색상 ${color}`}
            aria-pressed={mine === color}
            disabled={disabled}
            className={SWATCH}
            style={{ backgroundColor: color }}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(color)}
          />
        ))}
      </div>
      {anchorTop !== null && (
        <ColorPopover
          title={label}
          objectId={object.id}
          slot={slot}
          initial={paint}
          base={base}
          allowNone={allowNone}
          anchorTop={anchorTop}
          onClose={() => setAnchorTop(null)}
        />
      )}
    </div>
  )
}
