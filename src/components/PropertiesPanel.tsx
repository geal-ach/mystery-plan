import { inVersion, VERSIONS } from '../versions'
import { CONDUIT_KINDS, conduitWidth } from '../conduit'
import { lengthText } from '../units'
import { CanvasSize } from './CanvasSize'
import {
  Minus,
  Plus,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceBetween,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceBetween,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  ArrowDown,
  ArrowUp,
  Ban,
  Bold,
  BrickWall,
  BringToFront,
  Eye,
  EyeOff,
  Group,
  Hash,
  MoveUpRight,
  Italic,
  SendToBack,
  TextAlignCenter,
  TextAlignEnd,
  TextAlignStart,
  Trash2,
  Underline,
  Ungroup,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  borderPaint,
  borderWidthOf,
  CALLOUT_BORDER_RANGE,
  CALLOUT_NUMBER_RANGE,
  defaultNumberFontSize,
  endOf,
  leaderWidthOf,
} from '../callout'
import { BODY_POSES } from '../markerShapes'
import {
  ARROW_LENGTH_RANGE,
  DEFAULT_ARROW_LENGTH,
  MARKER_NUMBER_RANGE,
  normalizeAngle,
  footprintScale,
  rescaleFootprint,
  restyleFootprint,
  turnsFreely,
  restyleBlood,
} from '../markers'
import {
  BLOOD_COLOR,
  BLOOD_PATTERNS,
  FOOTPRINT_STYLES,
  type FootprintStyle,
} from '../traceShapes'
import {
  DEFAULT_FOOT_SCALE,
  DEFAULT_STEP_GAP,
  FOOT_SCALE_RANGE,
  STEP_GAP_RANGE,
} from '../footpath'
import { clamp } from '../geometry'
import { hasPaintedFace } from '../symbols'
import { PRESET_ID, presetDraft, presetKey } from '../preset'
import { canHaveRoof, ROOF_SHAPES } from '../roof'
import {
  DEFAULT_WALKWAY_WIDTH,
  WALKWAY_WIDTH_RANGE,
  walkwayWidth,
} from '../walkway'
import {
  DEFAULT_DIMENSION_FONT,
  DIMENSION_FONT_RANGE,
  dimensionValue,
} from '../dimension'
import {
  DEFAULT_SIGHT_ANGLE,
  DEFAULT_SIGHT_DISTANCE,
  sightAngle,
  sightDistance,
  SIGHT_ANGLE_RANGE,
  SIGHT_DISTANCE_RANGE,
} from '../sight'
import {
  type AlignKind,
  canSetSize,
  hasLineWidth,
  isFillable,
  isFreeText,
  objectLabel,
  positionObject,
  reorderObjects,
  type OrderMove,
  renameObject,
  setDoorWidth,
  setWindowWidth,
  windowLength,
  setCalloutFontSize,
  setCalloutLeader,
  setDimensionMode,
  setLineWidth,
  setText,
  setWallThickness,
  setWallLength,
  wallLength,
  sizeObject,
  turnMarker,
  type TextPatch,
  WINDOW_OPEN_STATES,
} from '../objects'
import {
  activeScene,
  canBeAbsent,
  isEverywhere,
  type SceneStatus,
  statusOf,
} from '../scenes'
import { selectObjects, selectSheet, useEditorStore } from '../store'
import { MAX_TEXT_LENGTH, TEXT_FONTS } from '../text'
import { COLORS, EVIDENCE_COLOR, OUTLINE_WIDTH } from '../theme'
import type {
  BloodMarkerObject,
  BodyMarkerObject,
  CalloutEnd,
  CalloutObject,
  FootpathObject,
  RouteObject,
  WalkwayObject,
  ConduitObject,
  DimensionMode,
  DimensionObject,
  SightObject,
  FootprintMarkerObject,
  MarkerKind,
  MarkerObject,
  NumberedMarkerObject,
  MarkerStyle,
  PlanObject,
  Size,
  TextAlign,
  TextBoxObject,
  TextFont,
  TextObject,
  VerticalAlign,
} from '../types'
import { isOneGroup } from '../groups'
import { Button } from './Button'
import { canHaveFloor, FLOOR_PATTERNS, FLOOR_SCALES } from '../floor'
import { ColorPicker } from './ColorPicker'
import { LinkFields } from './LinkFields'
import { MarkerList } from './MarkerList'
import { Panel } from './Panel'

const INPUT_CLASS =
  'h-(--input-height) min-w-0 flex-1 rounded-(--radius) border border-edge bg-input px-2 text-ink disabled:bg-panel disabled:text-muted'

/** 시간대가 둘 이상인지. 그때 숨김은 표시 상태에서 고른다. */
const useTimed = () => useEditorStore((s) => selectSheet(s).scenes.length > 1)

/** 속성 묶음. 묶음 사이는 선 하나로 나눈다. */
function Section({ children }: { children: ReactNode }) {
  return (
    // 담긴 칸이 없는 묶음은 감추고, 그 다음 묶음의 구분선도 지운다.
    <div className="flex flex-col gap-2 border-t border-edge pt-2.5 empty:hidden first:border-t-0 first:pt-0 [:empty+&]:border-t-0 [:empty+&]:pt-0">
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
  longLabel,
  onCommit,
}: {
  label: string
  value: string
  disabled?: boolean
  /** 두 글자보다 긴 이름 */
  longLabel?: boolean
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
      <span
        className={`shrink-0 text-secondary ${longLabel ? 'w-20' : 'w-8'}`}
      >
        {label}
      </span>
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
  longLabel,
  onCommit,
}: {
  label: string
  value: number
  disabled?: boolean
  longLabel?: boolean
  onCommit: (value: number) => void
}) {
  return (
    <Field
      label={label}
      value={format(value)}
      disabled={disabled}
      longLabel={longLabel}
      onCommit={(text) => {
        const number = Number(text.trim())
        if (text.trim() !== '' && Number.isFinite(number)) onCommit(number)
      }}
    />
  )
}

const ORDER_BUTTONS: { move: OrderMove; name: string; icon: LucideIcon }[] = [
  { move: 'front', name: '맨 앞', icon: BringToFront },
  { move: 'forward', name: '한 칸 앞', icon: ArrowUp },
  { move: 'backward', name: '한 칸 뒤', icon: ArrowDown },
  { move: 'back', name: '맨 뒤', icon: SendToBack },
]

/** 같은 층 안의 그리는 순서. 더 옮길 수 없는 단추는 잠긴다. */
function OrderButtons({ ids }: { ids: string[] }) {
  const objects = useEditorStore(selectObjects)
  const reorderSelected = useEditorStore((s) => s.reorderSelected)

  return (
    <div className="flex flex-col gap-1" role="group" aria-label="순서">
      <span className="text-secondary">순서</span>
      <div className="grid grid-cols-2 gap-2">
        {ORDER_BUTTONS.map(({ move, name, icon: Icon }) => (
          <Button
            key={move}
            disabled={!reorderObjects(objects, ids, move)}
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

/** 놓인 객체에만 있는 순서와 삭제. 놓기 전의 견본에는 없다. */
function ObjectActions({ id }: { id: string }) {
  if (id === PRESET_ID) return null
  return (
    <>
      <Section>
        <OrderButtons ids={[id]} />
      </Section>
      <Section>
        <DeleteButton ids={[id]} />
      </Section>
    </>
  )
}

/**
 * 글자 내용의 여러 줄 칸. 캔버스의 입력 칸과 같은 키를 쓴다: Enter나 칸을
 * 벗어나면 확정, Shift+Enter는 줄바꿈, Esc는 원래대로. 비우면 확정하지 않는다.
 */
function ContentField({
  value,
  onCommit,
}: {
  value: string
  onCommit: (content: string) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [seen, setSeen] = useState(value)
  const cancelled = useRef(false)
  if (seen !== value) {
    setSeen(value)
    setDraft(null)
  }

  return (
    <label className="flex min-w-0 items-start gap-2">
      <span className="w-8 shrink-0 pt-1.5 text-secondary">내용</span>
      <textarea
        className="min-w-0 flex-1 resize-none whitespace-pre rounded-(--radius) border border-edge bg-input px-2 py-1.5 text-ink"
        rows={3}
        wrap="off"
        spellCheck={false}
        maxLength={MAX_TEXT_LENGTH}
        value={draft ?? value}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          const next = draft?.trimEnd()
          if (next?.trim() && !cancelled.current) onCommit(next)
          cancelled.current = false
          setDraft(null)
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return
          if (e.key !== 'Escape' && (e.key !== 'Enter' || e.shiftKey)) return
          e.preventDefault()
          cancelled.current = e.key === 'Escape'
          e.currentTarget.blur()
        }}
      />
    </label>
  )
}

const ALIGN_BUTTONS: { align: TextAlign; name: string; icon: LucideIcon }[] = [
  { align: 'left', name: '왼쪽 정렬', icon: TextAlignStart },
  { align: 'center', name: '가운데 정렬', icon: TextAlignCenter },
  { align: 'right', name: '오른쪽 정렬', icon: TextAlignEnd },
]

const VERTICAL_BUTTONS: {
  align: VerticalAlign
  name: string
  icon: LucideIcon
}[] = [
  { align: 'top', name: '위 정렬', icon: AlignVerticalJustifyStart },
  { align: 'middle', name: '중간 정렬', icon: AlignVerticalJustifyCenter },
  { align: 'bottom', name: '아래 정렬', icon: AlignVerticalJustifyEnd },
]

const STYLE_BUTTONS: {
  key: 'bold' | 'italic' | 'underline'
  name: string
  icon: LucideIcon
}[] = [
  { key: 'bold', name: '굵게', icon: Bold },
  { key: 'italic', name: '기울임', icon: Italic },
  { key: 'underline', name: '밑줄', icon: Underline },
]

/** 글자의 내용과 모양. 바꿀 때마다 이력이 한 건 생긴다. */
function TextContentFields({
  text,
  change,
}: {
  text: TextObject
  change: (patch: TextPatch) => void
}) {
  return (
    <>
      {text.id !== PRESET_ID && (
        <ContentField
          value={text.content}
          onCommit={(content) => change({ content })}
        />
      )}
      <label className="flex min-w-0 items-center gap-2">
        <span className="w-8 shrink-0 text-secondary">글꼴</span>
        <select
          className={INPUT_CLASS}
          value={text.font}
          onChange={(e) => {
            change({ font: e.target.value as TextFont })
            // 포커스가 남으면 방향키와 단축키가 이 칸에 걸린다.
            e.target.blur()
          }}
        >
          {TEXT_FONTS.map(({ font, name }) => (
            <option key={font} value={font}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <div className="flex items-center gap-1">
        <div className="mr-1 flex min-w-0 flex-1">
          <NumberField
            label="크기"
            value={text.fontSize}
            onCommit={(fontSize) => change({ fontSize })}
          />
        </div>
        {STYLE_BUTTONS.map(({ key, name, icon: Icon }) => (
          <Button
            key={key}
            size="custom"
            className="size-(--button-height) justify-center"
            title={name}
            aria-label={name}
            aria-pressed={text[key]}
            onClick={() => change({ [key]: !text[key] })}
          >
            <Icon aria-hidden="true" />
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1" role="group" aria-label="정렬">
        {ALIGN_BUTTONS.map(({ align, name, icon: Icon }) => (
          <Button
            key={align}
            title={name}
            aria-label={name}
            aria-pressed={text.align === align}
            onClick={() => change({ align })}
          >
            <Icon aria-hidden="true" />
          </Button>
        ))}
      </div>
      {text.form === 'box' && (
        <div
          className="grid grid-cols-3 gap-1"
          role="group"
          aria-label="세로 정렬"
        >
          {VERTICAL_BUTTONS.map(({ align, name, icon: Icon }) => (
            <Button
              key={align}
              title={name}
              aria-label={name}
              aria-pressed={text.verticalAlign === align}
              onClick={() => change({ verticalAlign: align })}
            >
              <Icon aria-hidden="true" />
            </Button>
          ))}
        </div>
      )}
    </>
  )
}

/** 글자 상자의 여백, 줄바꿈, 배경, 테두리 */
function TextBoxFields({
  box,
  change,
}: {
  box: TextBoxObject
  change: (patch: TextPatch) => void
}) {
  return (
    <>
      <Section>
        <NumberField
          label="안쪽 여백"
          longLabel
          value={box.padding}
          onCommit={(padding) => change({ padding })}
        />
        <Button
          aria-pressed={box.wrap}
          onClick={() => change({ wrap: !box.wrap })}
        >
          자동 줄바꿈
        </Button>
      </Section>

      <Section>
        <ColorPicker
          label="배경색"
          object={box}
          slot="background"
          allowNone
          onPick={(background) => change({ background })}
        />
      </Section>

      <Section>
        <ColorPicker
          label="테두리"
          object={box}
          slot="border"
          allowNone
          onPick={(borderColor) => change({ borderColor })}
        />
        <NumberField
          label="두께"
          longLabel
          value={box.borderWidth}
          disabled={!box.borderColor}
          onCommit={(borderWidth) => change({ borderWidth })}
        />
      </Section>
    </>
  )
}

/** 색을 고르지 않은 마커에 보이는 색 */
const MARKER_BASE_COLORS: Record<MarkerKind, string> = {
  body: COLORS.line,
  evidence: EVIDENCE_COLOR,
  blood: BLOOD_COLOR,
  footprint: COLORS.line,
}

const MARKER_STYLES: { style: MarkerStyle; name: string }[] = [
  { style: 'solid', name: '단색 실루엣' },
  { style: 'outline', name: '외곽선' },
]

/**
 * 마커 설명의 여러 줄 칸. 글자 내용 칸과 같은 키를 쓰며, 비워서 확정하면
 * 설명이 없어진다.
 */
function DescriptionField({
  value,
  onCommit,
}: {
  value: string
  onCommit: (description: string) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [seen, setSeen] = useState(value)
  const cancelled = useRef(false)
  if (seen !== value) {
    setSeen(value)
    setDraft(null)
  }

  return (
    <label className="flex min-w-0 items-start gap-2">
      <span className="w-8 shrink-0 pt-1.5 text-secondary">설명</span>
      <textarea
        className="min-w-0 flex-1 resize-none rounded-(--radius) border border-edge bg-input px-2 py-1.5 text-ink"
        rows={4}
        spellCheck={false}
        maxLength={MAX_TEXT_LENGTH}
        value={draft ?? value}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft !== null && !cancelled.current) onCommit(draft.trimEnd())
          cancelled.current = false
          setDraft(null)
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return
          if (e.key !== 'Escape' && (e.key !== 'Enter' || e.shiftKey)) return
          e.preventDefault()
          cancelled.current = e.key === 'Escape'
          e.currentTarget.blur()
        }}
      />
    </label>
  )
}

/** 시신 마커의 표현 방식과 자세 */
function BodyFields({
  marker,
  change,
}: {
  marker: BodyMarkerObject
  change: (patch: Partial<BodyMarkerObject>) => void
}) {
  return (
    <>
      <div className="flex flex-col gap-1" role="group" aria-label="표현 방식">
        <span className="text-secondary">표현 방식</span>
        <div className="grid grid-cols-2 gap-1">
          {MARKER_STYLES.map(({ style, name }) => (
            <Button
              key={style}
              className="px-0! text-title"
              aria-pressed={marker.style === style}
              onClick={() => change({ style })}
            >
              {name}
            </Button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-1" role="group" aria-label="자세">
        <span className="text-secondary">자세</span>
        <div className="grid grid-cols-2 gap-1">
          {BODY_POSES.map(({ pose, name }) => (
            <Button
              key={pose}
              className="px-0! text-title"
              aria-pressed={marker.pose === pose}
              onClick={() => change({ pose })}
            >
              {name}
            </Button>
          ))}
        </div>
      </div>
    </>
  )
}

/** 혈흔의 패턴과 방향 화살표. 각도와 길이는 화살표를 켰을 때만 고친다. */
function BloodFields({
  marker,
  change,
}: {
  marker: BloodMarkerObject
  change: (patch: Partial<BloodMarkerObject>) => void
}) {
  const shown = marker.showDirection === true
  return (
    <>
      <div className="flex flex-col gap-1" role="group" aria-label="패턴">
        <span className="text-secondary">패턴</span>
        <div className="grid grid-cols-2 gap-1">
          {BLOOD_PATTERNS.map(({ pattern, name }) => (
            <Button
              key={pattern}
              className="px-0! text-title"
              aria-pressed={marker.pattern === pattern}
              onClick={() => change({ pattern })}
            >
              {name}
            </Button>
          ))}
        </div>
      </div>
      <Button
        aria-pressed={shown}
        onClick={() => change({ showDirection: shown ? undefined : true })}
      >
        <MoveUpRight aria-hidden="true" />
        방향 화살표
      </Button>
      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label="각도"
          value={marker.directionAngle ?? 0}
          disabled={!shown}
          onCommit={(value) =>
            change({ directionAngle: normalizeAngle(value) || undefined })
          }
        />
        <NumberField
          label="길이"
          value={marker.arrowLength ?? DEFAULT_ARROW_LENGTH}
          disabled={!shown}
          onCommit={(value) => {
            const { min, max } = ARROW_LENGTH_RANGE
            const length = clamp(Math.round(value), min, max)
            change({
              arrowLength:
                length === DEFAULT_ARROW_LENGTH ? undefined : length,
            })
          }}
        />
      </div>
    </>
  )
}

/** 발자국의 종류. 중심과 높이를 두고 너비는 종류의 비율을 따른다. */
function FootprintFields({
  marker,
  restyle,
}: {
  marker: FootprintMarkerObject
  restyle: (style: FootprintStyle) => void
}) {
  return (
    <div className="flex flex-col gap-1" role="group" aria-label="종류">
      <span className="text-secondary">종류</span>
      <div className="grid grid-cols-3 gap-1">
        {FOOTPRINT_STYLES.map(({ style, name }) => (
          <Button
            key={style}
            className="px-0! text-title"
            aria-pressed={marker.style === style}
            onClick={() => restyle(style)}
          >
            {name}
          </Button>
        ))}
      </div>
      <RangeFields
        label="발자국 크기"
        object={marker}
        value={footprintScale(marker)}
        range={FOOT_SCALE_RANGE}
        withValue={withMarkerFootScale}
      />
    </div>
  )
}

/** 번호가 있는 마커의 설명, 시신의 표현, 번호 */
function NumberedFields({
  marker,
  edit,
}: {
  marker: NumberedMarkerObject
  edit: (change: (target: MarkerObject) => MarkerObject) => void
}) {
  const change = (patch: { number?: number; description?: string }) =>
    edit((o) => ({ ...o, ...patch }))
  return (
    <>
      {marker.id !== PRESET_ID && (
        <DescriptionField
          value={marker.description ?? ''}
          onCommit={(text) =>
            change({ description: text.trim() ? text : undefined })
          }
        />
      )}
      {marker.kind === 'body' && (
        <BodyFields
          marker={marker}
          change={(patch) =>
            edit((o) => (o.kind === 'body' ? { ...o, ...patch } : o))
          }
        />
      )}
      {marker.id !== PRESET_ID && (
        <NumberField
          label="번호"
          value={marker.number}
          onCommit={(value) => {
            const { min, max } = MARKER_NUMBER_RANGE
            change({ number: clamp(Math.round(value), min, max) })
          }}
        />
      )}
      {marker.kind === 'body' && marker.id !== PRESET_ID && (
        <Button
          aria-pressed={!marker.hideNumber}
          onClick={() =>
            edit((o) =>
              o.kind === 'body'
                ? { ...o, hideNumber: o.hideNumber ? undefined : true }
                : o,
            )
          }
        >
          <Hash aria-hidden="true" />
          번호 표시
        </Button>
      )}
    </>
  )
}

/** 마커의 종류별 값과 숨김 */
function MarkerFields({
  marker,
  edit,
}: {
  marker: MarkerObject
  edit: (change: (target: MarkerObject) => MarkerObject) => void
}) {
  const timed = useTimed()
  return (
    <>
      {(marker.kind === 'body' || marker.kind === 'evidence') && (
        <NumberedFields marker={marker} edit={edit} />
      )}
      {marker.kind === 'blood' && (
        <BloodFields
          marker={marker}
          change={({ pattern, ...patch }) =>
            edit((o) => {
              if (o.kind !== 'blood') return o
              const next = pattern ? restyleBlood(o, pattern) : o
              return { ...next, ...patch }
            })
          }
        />
      )}
      {marker.kind === 'footprint' && (
        <FootprintFields
          marker={marker}
          restyle={(style) =>
            edit((o) =>
              o.kind === 'footprint' ? restyleFootprint(o, style) : o,
            )
          }
        />
      )}
      {marker.id !== PRESET_ID && !timed && (
        <Button
          aria-pressed={marker.hidden}
          onClick={() => edit((o) => ({ ...o, hidden: !o.hidden }))}
        >
          <EyeOff aria-hidden="true" />
          숨김
        </Button>
      )}
    </>
  )
}

/**
 * 숫자 칸과 슬라이더. 숫자는 확정할 때, 슬라이더는 놓을 때 적용한다. 끄는
 * 동안에는 도면에만 보여 한 번 끌기가 이력 한 건이다.
 */
function RangeFields<T extends PlanObject>({
  label,
  object,
  value,
  range: { min, max },
  withValue,
}: {
  label: string
  object: T
  value: number
  range: { min: number; max: number }
  withValue: (target: T, value: number) => T
}) {
  const editObject = useEditorStore((s) => s.editObject)
  const setObjectPreview = useEditorStore((s) => s.setObjectPreview)
  const [draft, setDraft] = useState<number | null>(null)

  const apply = (next: number) =>
    editObject(object.id, (o) =>
      withValue(o as T, clamp(Math.round(next), min, max)),
    )
  const finish = () => {
    if (draft === null) return
    setDraft(null)
    setObjectPreview(null)
    apply(draft)
  }
  // 끄는 중에 선택이 바뀌어도 미리보기는 남기지 않는다.
  useEffect(() => () => setObjectPreview(null), [setObjectPreview])

  return (
    <div className="flex flex-col gap-1" role="group" aria-label={label}>
      <NumberField
        label={label}
        longLabel
        value={draft ?? value}
        onCommit={apply}
      />
      <input
        type="range"
        aria-label={`${label} 슬라이더`}
        className="w-full cursor-pointer accent-accent"
        min={min}
        max={max}
        value={draft ?? value}
        onChange={(e) => {
          const next = Number(e.target.value)
          setDraft(next)
          setObjectPreview(withValue(object, next))
        }}
        // 포커스가 남으면 입력 칸의 키로 보아 Ctrl+Z가 도면에 닿지 않는다.
        onPointerUp={(e) => {
          finish()
          e.currentTarget.blur()
        }}
        onKeyUp={finish}
        onBlur={finish}
      />
    </div>
  )
}

const withStepGap = (path: FootpathObject, gap: number): FootpathObject => ({
  ...path,
  stepGap: gap === DEFAULT_STEP_GAP ? undefined : gap,
})
const withFootScale = (path: FootpathObject, scale: number): FootpathObject => ({
  ...path,
  footScale: scale === DEFAULT_FOOT_SCALE ? undefined : scale,
})
const withMarkerFootScale = (
  marker: FootprintMarkerObject,
  scale: number,
): FootprintMarkerObject => rescaleFootprint(marker, scale)
const withSightAngle = (sight: SightObject, angle: number): SightObject => ({
  ...sight,
  angle: angle === DEFAULT_SIGHT_ANGLE ? undefined : angle,
})
const withSightDistance = (
  sight: SightObject,
  distance: number,
): SightObject => ({
  ...sight,
  distance: distance === DEFAULT_SIGHT_DISTANCE ? undefined : distance,
})

/** 시야 범위의 속성. 번호·설명과 위치·크기 칸은 두지 않는다. */
function SightFields({ sight }: { sight: SightObject }) {
  const editObject = useEditorStore((s) => s.editObject)
  const timed = useTimed()
  const change = (patch: Partial<SightObject>) =>
    editObject(sight.id, (o) =>
      o.type === 'sight' ? { ...o, ...patch } : null,
    )

  return (
    <>
      <Section>
        {/* 이름이 곧 도면의 이름표라, 없으면 빈 칸이다. */}
        {sight.id !== PRESET_ID && (
          <Field
            label="이름"
            value={sight.name ?? ''}
            onCommit={(name) => change({ name: name.trim() || undefined })}
          />
        )}
        <RangeFields
          label="시야각"
          object={sight}
          value={sightAngle(sight)}
          range={SIGHT_ANGLE_RANGE}
          withValue={withSightAngle}
        />
        <RangeFields
          label="거리"
          object={sight}
          value={sightDistance(sight)}
          range={SIGHT_DISTANCE_RANGE}
          withValue={withSightDistance}
        />
        <Button
          aria-pressed={sight.occlusion !== false}
          onClick={() =>
            change({
              occlusion: sight.occlusion === false ? undefined : false,
            })
          }
        >
          <BrickWall aria-hidden="true" />
          벽 가림
        </Button>
        {sight.id !== PRESET_ID && (
          <NumberField
            label="방향"
            longLabel
            value={sight.rotation}
            onCommit={(angle) => change({ rotation: normalizeAngle(angle) })}
          />
        )}
        {sight.id !== PRESET_ID && !timed && (
          <Button
            aria-pressed={sight.hidden === true}
            onClick={() => change({ hidden: sight.hidden ? undefined : true })}
          >
            <EyeOff aria-hidden="true" />
            숨김
          </Button>
        )}
      </Section>
      <Section>
        <ColorPicker
          label="색상"
          object={sight}
          slot="text"
          onPick={(color) => change({ color })}
        />
      </Section>
      <ObjectActions id={sight.id} />
    </>
  )
}

const withBandWidth = (
  walkway: WalkwayObject,
  width: number,
): WalkwayObject => ({
  ...walkway,
  bandWidth: width === DEFAULT_WALKWAY_WIDTH ? undefined : width,
})

const WALKWAY_SIDES = [
  { side: 'startEnd', label: '시작 끝' },
  { side: 'finishEnd', label: '마지막 끝' },
] as const

const WALKWAY_ENDS: { end: WalkwayObject['startEnd']; name: string }[] = [
  { end: undefined, name: '각진' },
  { end: 'round', name: '둥근' },
  { end: 'joined', name: '이어짐' },
]

/** 곡선 보행로의 속성. 위치·크기 칸은 두지 않는다. */
function WalkwayFields({ walkway }: { walkway: WalkwayObject }) {
  const editObject = useEditorStore((s) => s.editObject)

  return (
    <>
      <Section>
        <RangeFields
          label="너비"
          object={walkway}
          value={walkwayWidth(walkway)}
          range={WALKWAY_WIDTH_RANGE}
          withValue={withBandWidth}
        />
        {WALKWAY_SIDES.map(({ side, label }) => (
          <div
            key={side}
            className="flex flex-col gap-1"
            role="group"
            aria-label={label}
          >
            <span className="text-secondary">{label}</span>
            <div className="grid grid-cols-3 gap-1">
              {WALKWAY_ENDS.map(({ end, name }) => (
                <Button
                  key={name}
                  className="px-0! text-title"
                  aria-pressed={walkway[side] === end}
                  onClick={() =>
                    editObject(walkway.id, (o) =>
                      o.type === 'walkway' ? { ...o, [side]: end } : null,
                    )
                  }
                >
                  {name}
                </Button>
              ))}
            </div>
          </div>
        ))}
      </Section>
      <Section>
        <NumberField
          label="선 두께"
          longLabel
          value={walkway.strokeWidth ?? OUTLINE_WIDTH}
          onCommit={(v) => editObject(walkway.id, (o) => setLineWidth(o, v))}
        />
        <ColorPicker
          label="선 색"
          object={walkway}
          slot="stroke"
          onPick={(strokeColor) =>
            editObject(walkway.id, (o) => ({ ...o, strokeColor }))
          }
        />
        <ColorPicker
          label="채우기"
          object={walkway}
          slot="fill"
          base={COLORS.fill}
          onPick={(fillColor) =>
            editObject(walkway.id, (o) => ({ ...o, fillColor }))
          }
        />
      </Section>
      <ObjectActions id={walkway.id} />
    </>
  )
}

const withConduitWidth = (
  conduit: ConduitObject,
  width: number,
): ConduitObject => ({
  ...conduit,
  bandWidth: width === CONDUIT_KINDS[conduit.kind].width ? undefined : width,
})

/** 배관·덕트의 속성. 위치·크기 칸은 두지 않는다. */
function ConduitFields({ conduit }: { conduit: ConduitObject }) {
  const editObject = useEditorStore((s) => s.editObject)

  return (
    <>
      <Section>
        <RangeFields
          label="너비"
          object={conduit}
          value={conduitWidth(conduit)}
          range={CONDUIT_KINDS[conduit.kind].range}
          withValue={withConduitWidth}
        />
      </Section>
      <Section>
        <NumberField
          label="선 두께"
          longLabel
          value={conduit.strokeWidth ?? OUTLINE_WIDTH}
          onCommit={(v) => editObject(conduit.id, (o) => setLineWidth(o, v))}
        />
        <ColorPicker
          label="선 색"
          object={conduit}
          slot="stroke"
          onPick={(strokeColor) =>
            editObject(conduit.id, (o) => ({ ...o, strokeColor }))
          }
        />
        <ColorPicker
          label="채우기"
          object={conduit}
          slot="fill"
          base={COLORS.fill}
          onPick={(fillColor) =>
            editObject(conduit.id, (o) => ({ ...o, fillColor }))
          }
        />
      </Section>
      <ObjectActions id={conduit.id} />
    </>
  )
}

const START_FEET: { foot: FootpathObject['startFoot']; name: string }[] = [
  { foot: undefined, name: '왼발 시작' },
  { foot: 'right', name: '오른발 시작' },
]

/** 발자국 경로의 속성. 이름·번호·설명과 위치·크기 칸은 두지 않는다. */
function FootpathFields({ path }: { path: FootpathObject }) {
  const editObject = useEditorStore((s) => s.editObject)
  const timed = useTimed()
  const change = (patch: Partial<FootpathObject>) =>
    editObject(path.id, (o) =>
      o.type === 'footpath' ? { ...o, ...patch } : null,
    )

  return (
    <>
      <Section>
        <div className="flex flex-col gap-1" role="group" aria-label="종류">
          <span className="text-secondary">종류</span>
          <div className="grid grid-cols-3 gap-1">
            {FOOTPRINT_STYLES.map(({ style, name }) => (
              <Button
                key={style}
                className="px-0! text-title"
                aria-pressed={path.style === style}
                onClick={() => change({ style })}
              >
                {name}
              </Button>
            ))}
          </div>
        </div>
        <RangeFields
          label="발 간격"
          object={path}
          value={path.stepGap ?? DEFAULT_STEP_GAP}
          range={STEP_GAP_RANGE}
          withValue={withStepGap}
        />
        <RangeFields
          label="발자국 크기"
          object={path}
          value={path.footScale ?? DEFAULT_FOOT_SCALE}
          range={FOOT_SCALE_RANGE}
          withValue={withFootScale}
        />
        <div className="grid grid-cols-2 gap-1" role="group" aria-label="시작 발">
          {START_FEET.map(({ foot, name }) => (
            <Button
              key={name}
              className="px-0! text-title"
              aria-pressed={path.startFoot === foot}
              onClick={() => change({ startFoot: foot })}
            >
              {name}
            </Button>
          ))}
        </div>
        {path.id !== PRESET_ID && !timed && (
          <Button
            aria-pressed={path.hidden === true}
            onClick={() => change({ hidden: path.hidden ? undefined : true })}
          >
            <EyeOff aria-hidden="true" />
            숨김
          </Button>
        )}
      </Section>
      <Section>
        <ColorPicker
          label="색상"
          object={path}
          slot="text"
          onPick={(color) => change({ color })}
        />
      </Section>
      <ObjectActions id={path.id} />
    </>
  )
}

const LINE_STYLES: { value: RouteObject['lineStyle']; name: string }[] = [
  { value: undefined, name: '실선' },
  { value: 'dashed', name: '점선' },
]

const ARROW_MODES: { value: RouteObject['arrows']; name: string }[] = [
  { value: undefined, name: '끝에만' },
  { value: 'each', name: '구간마다' },
  { value: 'none', name: '없음' },
]

/** 이동 경로의 속성. 번호·설명과 위치·크기 칸은 두지 않는다. */
function RouteFields({ route }: { route: RouteObject }) {
  const editObject = useEditorStore((s) => s.editObject)
  const timed = useTimed()
  const edit = (change: (target: RouteObject) => PlanObject | null) =>
    editObject(route.id, (o) => (o.type === 'route' ? change(o) : null))
  const change = (patch: Partial<RouteObject>) =>
    edit((o) => ({ ...o, ...patch }))

  return (
    <>
      <Section>
        {/* 이름이 곧 도면의 이름표라, 없으면 빈 칸이다. */}
        {route.id !== PRESET_ID && (
          <Field
            label="이름"
            value={route.name ?? ''}
            onCommit={(name) => change({ name: name.trim() || undefined })}
          />
        )}
        <div className="flex flex-col gap-1" role="group" aria-label="선 종류">
          <span className="text-secondary">선 종류</span>
          <div className="grid grid-cols-2 gap-1">
            {LINE_STYLES.map(({ value, name }) => (
              <Button
                key={name}
                className="px-0! text-title"
                aria-pressed={route.lineStyle === value}
                onClick={() => change({ lineStyle: value })}
              >
                {name}
              </Button>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-1" role="group" aria-label="화살표">
          <span className="text-secondary">화살표</span>
          <div className="grid grid-cols-3 gap-1">
            {ARROW_MODES.map(({ value, name }) => (
              <Button
                key={name}
                className="px-0! text-title"
                aria-pressed={route.arrows === value}
                onClick={() => change({ arrows: value })}
              >
                {name}
              </Button>
            ))}
          </div>
        </div>
        <NumberField
          label="선 두께"
          longLabel
          value={route.strokeWidth ?? OUTLINE_WIDTH}
          onCommit={(v) => edit((o) => setLineWidth(o, v))}
        />
        {route.id !== PRESET_ID && !timed && (
          <Button
            aria-pressed={route.hidden === true}
            onClick={() => change({ hidden: route.hidden ? undefined : true })}
          >
            <EyeOff aria-hidden="true" />
            숨김
          </Button>
        )}
      </Section>
      <Section>
        <ColorPicker
          label="색상"
          object={route}
          slot="text"
          onPick={(color) => change({ color })}
        />
      </Section>
      <ObjectActions id={route.id} />
    </>
  )
}

const DIMENSION_MODES: { value: DimensionMode | undefined; name: string }[] = [
  { value: undefined, name: '정렬' },
  { value: 'horizontal', name: '수평' },
  { value: 'vertical', name: '수직' },
]

/** 치수선의 속성. 측정값은 보여 주기만 하고, 이름·위치·크기 칸은 두지 않는다. */
function DimensionFields({ dimension }: { dimension: DimensionObject }) {
  const editObject = useEditorStore((s) => s.editObject)
  const unit = useEditorStore((s) => s.project)
  const timed = useTimed()
  const edit = (change: (target: DimensionObject) => PlanObject) =>
    editObject(dimension.id, (o) =>
      o.type === 'dimension' ? change(o) : null,
    )
  const change = (patch: Partial<DimensionObject>) =>
    edit((o) => ({ ...o, ...patch }))
  const parts = [
    { key: 'showArrows', name: '화살표' },
    { key: 'showExtension', name: '보조선' },
  ] as const

  return (
    <>
      <Section>
        {dimension.id !== PRESET_ID && (
          <Field
            label="측정값"
            longLabel
            value={lengthText(dimensionValue(dimension), unit)}
            disabled
          />
        )}
        <div
          className="flex flex-col gap-1"
          role="group"
          aria-label="표시 방식"
        >
          <span className="text-secondary">표시 방식</span>
          <div className="grid grid-cols-3 gap-1">
            {DIMENSION_MODES.map(({ value, name }) => (
              <Button
                key={name}
                className="px-0! text-title"
                aria-pressed={dimension.mode === value}
                onClick={() => edit((o) => setDimensionMode(o, value))}
              >
                {name}
              </Button>
            ))}
          </div>
        </div>
        <NumberField
          label="글자 크기"
          longLabel
          value={dimension.fontSize ?? DEFAULT_DIMENSION_FONT}
          onCommit={(v) => {
            const { min, max } = DIMENSION_FONT_RANGE
            const size = clamp(Math.round(v), min, max)
            change({
              fontSize: size === DEFAULT_DIMENSION_FONT ? undefined : size,
            })
          }}
        />
        <div className="grid grid-cols-2 gap-1">
          {parts.map(({ key, name }) => (
            <Button
              key={key}
              className="px-0! text-title"
              aria-pressed={dimension[key] !== false}
              onClick={() =>
                change({ [key]: dimension[key] === false ? undefined : false })
              }
            >
              {name}
            </Button>
          ))}
        </div>
        {dimension.id !== PRESET_ID && !timed && (
          <Button
            aria-pressed={dimension.hidden === true}
            onClick={() => change({ hidden: dimension.hidden ? undefined : true })}
          >
            <EyeOff aria-hidden="true" />
            숨김
          </Button>
        )}
      </Section>
      <Section>
        <ColorPicker
          label="색상"
          object={dimension}
          slot="text"
          onPick={(color) => change({ color })}
        />
      </Section>
      <ObjectActions id={dimension.id} />
    </>
  )
}

const CALLOUT_LEADERS: { value: 'straight' | 'bent'; name: string }[] = [
  { value: 'straight', name: '직선' },
  { value: 'bent', name: '꺾은선' },
]

const CALLOUT_ENDS: { value: CalloutEnd; name: string }[] = [
  { value: 'none', name: '없음' },
  { value: 'dot', name: '점' },
  { value: 'arrow', name: '화살표' },
]

const LABEL_SHAPES: { value: 'circle' | 'square'; name: string }[] = [
  { value: 'circle', name: '원형' },
  { value: 'square', name: '사각형' },
]

/** 값 하나를 단추로 고르는 줄. 고른 단추가 눌려 있다. */
function ChoiceField<T extends string>({
  label,
  value,
  options,
  onPick,
}: {
  label: string
  value: T
  options: { value: T; name: string }[]
  onPick: (value: T) => void
}) {
  return (
    <div className="flex flex-col gap-1" role="group" aria-label={label}>
      <span className="text-secondary">{label}</span>
      <div
        className={`grid gap-1 ${options.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}
      >
        {options.map((option) => (
          <Button
            key={option.value}
            className="px-0! text-title"
            aria-pressed={value === option.value}
            onClick={() => onPick(option.value)}
          >
            {option.name}
          </Button>
        ))}
      </div>
    </div>
  )
}

/**
 * 콜아웃의 속성: 번호나 내용, 연결선(종류·끝 모양·색·두께), 라벨(모양·배경·
 * 테두리), 글자(크기·색).
 */
function CalloutFields({ callout }: { callout: CalloutObject }) {
  const editObject = useEditorStore((s) => s.editObject)
  const edit = (
    change: (target: CalloutObject, canvas: Size) => CalloutObject | null,
  ) =>
    editObject(callout.id, (o, canvas) =>
      o.type === 'callout' ? change(o, canvas) : null,
    )
  const change = (patch: Partial<CalloutObject>) =>
    edit((o) => ({ ...o, ...patch }) as CalloutObject)
  const border = borderPaint(callout)
  // 놓기 전의 견본에는 번호와 내용이 없다.
  const placed = callout.id !== PRESET_ID

  return (
    <>
      <Section>
        {placed && callout.form === 'number' && (
          <NumberField
            label="번호"
            value={callout.number}
            onCommit={(value) => {
              const { min, max } = CALLOUT_NUMBER_RANGE
              const number = clamp(Math.round(value), min, max)
              edit((o) => (o.form === 'number' ? { ...o, number } : o))
            }}
          />
        )}
        {placed && callout.form === 'note' && (
          <ContentField
            value={callout.content}
            onCommit={(content) =>
              edit((o) => (o.form === 'note' ? { ...o, content } : o))
            }
          />
        )}
      </Section>

      <Section>
        <ChoiceField
          label="연결선"
          value={callout.leader === 'bent' ? 'bent' : 'straight'}
          options={CALLOUT_LEADERS}
          onPick={(leader) => edit((o) => setCalloutLeader(o, leader))}
        />
        <ChoiceField
          label="끝 모양"
          value={endOf(callout)}
          options={CALLOUT_ENDS}
          onPick={(end) => change({ end: end === 'dot' ? undefined : end })}
        />
        <NumberField
          label="선 두께"
          longLabel
          value={leaderWidthOf(callout)}
          onCommit={(v) =>
            edit((o) => setLineWidth(o, v) as CalloutObject | null)
          }
        />
        <ColorPicker
          label="선 색"
          object={callout}
          slot="stroke"
          onPick={(strokeColor) => change({ strokeColor })}
        />
      </Section>

      <Section>
        {callout.form === 'number' && (
          <ChoiceField
            label="라벨 모양"
            value={callout.shape === 'square' ? 'square' : 'circle'}
            options={LABEL_SHAPES}
            onPick={(shape) =>
              edit((o) =>
                o.form === 'number'
                  ? { ...o, shape: shape === 'square' ? 'square' : undefined }
                  : o,
              )
            }
          />
        )}
        <ColorPicker
          label="배경색"
          object={callout}
          slot="background"
          base={COLORS.background}
          onPick={(background) => change({ background })}
        />
        <ColorPicker
          label="테두리"
          object={callout}
          slot="border"
          base={border.color}
          onPick={(borderColor) => change({ borderColor })}
        />
        <NumberField
          label="두께"
          longLabel
          value={borderWidthOf(callout)}
          onCommit={(v) => {
            const { min, max } = CALLOUT_BORDER_RANGE
            change({ borderWidth: clamp(Math.round(v * 10) / 10, min, max) })
          }}
        />
      </Section>

      <Section>
        <NumberField
          label="글자 크기"
          longLabel
          value={
            callout.form === 'note'
              ? callout.fontSize
              : (callout.fontSize ?? defaultNumberFontSize(callout.number))
          }
          onCommit={(v) =>
            edit((o, canvas) => setCalloutFontSize(o, v, canvas))
          }
        />
        <ColorPicker
          label="글자 색"
          object={callout}
          slot="text"
          onPick={(color) => change({ color })}
        />
      </Section>
      <ObjectActions id={callout.id} />
    </>
  )
}

/** 영역 채우기의 바닥 무늬와 무늬 크기 */
function FloorFields({ object }: { object: PlanObject }) {
  const editObject = useEditorStore((s) => s.editObject)
  const change = (patch: Pick<PlanObject, 'floor' | 'floorScale'>) =>
    editObject(object.id, (o) => ({ ...o, ...patch }))
  return (
    <>
      <div className="flex flex-col gap-1" role="group" aria-label="무늬">
        <span className="text-secondary">무늬</span>
        <div className="grid grid-cols-2 gap-1">
          {[{ value: undefined, name: '없음' }, ...FLOOR_PATTERNS].map(
            ({ value, name }) => (
              <Button
                key={name}
                className="px-0! text-title"
                aria-pressed={object.floor === value}
                onClick={() => change({ floor: value })}
              >
                {name}
              </Button>
            ),
          )}
        </div>
      </div>
      {object.floor && (
        <div className="flex flex-col gap-1" role="group" aria-label="무늬 크기">
          <span className="text-secondary">무늬 크기</span>
          <div className="grid grid-cols-3 gap-1">
            {FLOOR_SCALES.map(({ value, name }) => (
              <Button
                key={value}
                className="px-0! text-title"
                aria-pressed={(object.floorScale ?? 1) === value}
                onClick={() =>
                  change({ floorScale: value === 1 ? undefined : value })
                }
              >
                {name}
              </Button>
            ))}
          </div>
        </div>
      )}
    </>
  )
}

/** 고른 객체의 속성. 기본 정보, 위치·크기, 회전, 색, 순서, 삭제 순이다. */
function ObjectFields({ object }: { object: PlanObject }) {
  const editObject = useEditorStore((s) => s.editObject)
  const edit = (
    change: (target: PlanObject, canvas: Size) => PlanObject | null,
  ) => editObject(object.id, change)
  const changeText = (patch: TextPatch) =>
    edit((o, canvas) => setText(o, patch, canvas))
  const preset = object.id === PRESET_ID

  if (object.type === 'footpath') return <FootpathFields path={object} />
  if (object.type === 'route') return <RouteFields route={object} />
  if (object.type === 'walkway') return <WalkwayFields walkway={object} />
  if (object.type === 'conduit') return <ConduitFields conduit={object} />
  if (object.type === 'sight') return <SightFields sight={object} />
  if (object.type === 'dimension') {
    return <DimensionFields dimension={object} />
  }
  if (object.type === 'callout') return <CalloutFields callout={object} />

  return (
    <>
      <Section>
        {object.type === 'text' ? (
          <TextContentFields text={object} change={changeText} />
        ) : (
          !preset && (
            <Field
              label="이름"
              value={objectLabel(object)}
              onCommit={(name) => edit((o) => renameObject(o, name))}
            />
          )
        )}
        {object.type === 'marker' && (
          <MarkerFields
            marker={object}
            edit={(change) =>
              edit((o) => (o.type === 'marker' ? change(o) : null))
            }
          />
        )}
        {object.type === 'furniture' && canHaveRoof(object.symbol) && (
          <div className="flex flex-col gap-1" role="group" aria-label="지붕">
            <span className="text-secondary">지붕</span>
            <div className="grid grid-cols-3 gap-1">
              {ROOF_SHAPES.map(({ shape, name }) => (
                <Button
                  key={name}
                  className="px-0! text-title"
                  aria-pressed={object.roof === shape}
                  onClick={() =>
                    edit((o) =>
                      o.type === 'furniture' ? { ...o, roof: shape } : null,
                    )
                  }
                >
                  {name}
                </Button>
              ))}
            </div>
          </div>
        )}
        {object.type === 'wall' && (
          <div
            className="flex flex-col gap-1"
            role="group"
            aria-label="끝 모양"
          >
            <span className="text-secondary">끝 모양</span>
            <div className="grid grid-cols-2 gap-1">
              {([undefined, 'square'] as const).map((cap) => (
                <Button
                  key={cap ?? 'round'}
                  className="px-0! text-title"
                  aria-pressed={object.cap === cap}
                  onClick={() =>
                    edit((o) => (o.type === 'wall' ? { ...o, cap } : null))
                  }
                >
                  {cap ? '직각' : '둥근'}
                </Button>
              ))}
            </div>
          </div>
        )}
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

      {preset ? (
        // 놓기 전에는 위치·크기·회전이 없고, 벽 두께와 문·창문 폭만 정한다.
        (object.type === 'wall' ||
          object.type === 'door' ||
          object.type === 'window') && (
          <Section>
            {object.type === 'wall' ? (
              <NumberField
                label="두께"
                value={object.thickness}
                onCommit={(v) => edit((o) => setWallThickness(o, v))}
              />
            ) : object.type === 'window' ? (
              <NumberField
                label="폭"
                value={windowLength(object)}
                onCommit={(v) =>
                  edit((o, canvas) => setWindowWidth(o, v, canvas))
                }
              />
            ) : (
              <NumberField
                label="폭"
                value={object.doorWidth}
                onCommit={(v) =>
                  edit((o, canvas) => setDoorWidth(o, v, canvas))
                }
              />
            )}
          </Section>
        )
      ) : (
        <>
          {object.type === 'wall' && (
            <Section>
              <div className="flex items-center gap-1">
                <div className="min-w-0 flex-1">
                  <NumberField
                    label="길이"
                    value={wallLength(object)}
                    onCommit={(v) => edit((o) => setWallLength(o, v))}
                  />
                </div>
                {([-1, 1] as const).map((by) => (
                  <Button
                    key={by}
                    className="px-2!"
                    aria-label={by < 0 ? '길이 1 줄이기' : '길이 1 늘리기'}
                    onClick={() =>
                      edit((o) =>
                        o.type === 'wall'
                          ? setWallLength(o, wallLength(o) + by)
                          : null,
                      )
                    }
                  >
                    {by < 0 ? (
                      <Minus aria-hidden="true" />
                    ) : (
                      <Plus aria-hidden="true" />
                    )}
                  </Button>
                ))}
              </div>
            </Section>
          )}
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
              {/* 자유 글자의 크기는 글자 크기로만 정해지므로 칸을 두지 않는다. */}
              {!isFreeText(object) &&
                (['width', 'height'] as const).map((side) => (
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
              {object.type === 'window' && (
                <NumberField
                  label="폭"
                  value={windowLength(object)}
                  onCommit={(v) =>
                    edit((o, canvas) => setWindowWidth(o, v, canvas))
                  }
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
            {/* 자유 각도는 증거 표지를 뺀 마커만 넣는다. */}
            {object.type === 'marker' && turnsFreely(object) ? (
              <NumberField
                label="회전"
                value={object.rotation}
                onCommit={(angle) =>
                  edit((o, canvas) =>
                    o.type === 'marker'
                      ? turnMarker(o, normalizeAngle(angle), canvas)
                      : null,
                  )
                }
              />
            ) : (
              <Field label="회전" value={`${object.rotation}°`} disabled />
            )}
          </Section>
        </>
      )}

      <Section>
        {object.type === 'marker' && object.kind === 'body' ? (
          <>
            <ColorPicker
              label="선 색"
              object={object}
              slot="stroke"
              onPick={(strokeColor) => edit((o) => ({ ...o, strokeColor }))}
            />
            <ColorPicker
              label="채우기"
              object={object}
              slot="fill"
              base={
                object.style === 'solid' ? COLORS.line : COLORS.background
              }
              onPick={(fillColor) => edit((o) => ({ ...o, fillColor }))}
            />
          </>
        ) : object.type === 'marker' ? (
          <ColorPicker
            label="색상"
            object={object}
            slot="text"
            base={MARKER_BASE_COLORS[object.kind]}
            onPick={(color) =>
              edit((o) => (o.type === 'marker' ? { ...o, color } : null))
            }
          />
        ) : object.type === 'text' ? (
          <ColorPicker
            label="글자 색"
            object={object}
            slot="text"
            onPick={(color) => changeText({ color })}
          />
        ) : (
          <>
            {hasLineWidth(object) && (
              <NumberField
                label="선 두께"
                longLabel
                value={object.strokeWidth ?? OUTLINE_WIDTH}
                onCommit={(v) => edit((o) => setLineWidth(o, v))}
              />
            )}
            <ColorPicker
              label="선 색"
              object={object}
              slot="stroke"
              onPick={(strokeColor) => edit((o) => ({ ...o, strokeColor }))}
            />
            <ColorPicker
              label="채우기"
              object={object}
              slot="fill"
              base={
                object.type === 'rect' || object.type === 'polygon'
                  ? COLORS.fill
                  : object.type === 'furniture' && hasPaintedFace(object.symbol)
                    ? COLORS.line
                    : COLORS.background
              }
              disabled={!isFillable(object)}
              onPick={(fillColor) => edit((o) => ({ ...o, fillColor }))}
            />
            {canHaveFloor(object) && <FloorFields object={object} />}
          </>
        )}
      </Section>

      {object.type === 'text' && object.form === 'box' && (
        <TextBoxFields box={object} change={changeText} />
      )}

      <ObjectActions id={object.id} />
    </>
  )
}

const ALIGN_ROWS: { kind: AlignKind; name: string; icon: LucideIcon }[][] = [
  [
    { kind: 'left', name: '왼쪽 맞춤', icon: AlignStartVertical },
    { kind: 'center', name: '가로 가운데 맞춤', icon: AlignCenterVertical },
    { kind: 'right', name: '오른쪽 맞춤', icon: AlignEndVertical },
  ],
  [
    { kind: 'top', name: '위쪽 맞춤', icon: AlignStartHorizontal },
    { kind: 'middle', name: '세로 가운데 맞춤', icon: AlignCenterHorizontal },
    { kind: 'bottom', name: '아래쪽 맞춤', icon: AlignEndHorizontal },
  ],
]

const DISTRIBUTE_BUTTONS: {
  axis: 'x' | 'y'
  name: string
  icon: LucideIcon
}[] = [
  { axis: 'x', name: '가로 간격 같게', icon: AlignHorizontalSpaceBetween },
  { axis: 'y', name: '세로 간격 같게', icon: AlignVerticalSpaceBetween },
]

/** 정렬과 분배. 하나만 골랐으면 도면 기준 정렬이고, 분배는 셋 이상일 때 켜진다. */
function AlignFields({ count }: { count: number }) {
  const alignSelected = useEditorStore((s) => s.alignSelected)
  const distributeSelected = useEditorStore((s) => s.distributeSelected)

  return (
    <Section>
      {ALIGN_ROWS.map((row) => (
        <div key={row[0].kind} className="grid grid-cols-3 gap-1">
          {row.map(({ kind, name, icon: Icon }) => (
            <Button
              key={kind}
              title={name}
              aria-label={name}
              onClick={() => alignSelected(kind)}
            >
              <Icon aria-hidden="true" />
            </Button>
          ))}
        </div>
      ))}
      {count > 1 && (
        <div className="grid grid-cols-2 gap-1">
          {DISTRIBUTE_BUTTONS.map(({ axis, name, icon: Icon }) => (
            <Button
              key={axis}
              title={name}
              aria-label={name}
              disabled={count < 3}
              onClick={() => distributeSelected(axis)}
            >
              <Icon aria-hidden="true" />
            </Button>
          ))}
        </div>
      )}
    </Section>
  )
}

/** 여럿을 골랐을 때의 묶기와 풀기 */
function GroupFields() {
  const view = useEditorStore(selectObjects)
  const selectedIds = useEditorStore((s) => s.selectedIds)
  const group = useEditorStore((s) => s.groupSelected)
  const ungroup = useEditorStore((s) => s.ungroupSelected)
  const targets = view.filter((o) => selectedIds.includes(o.id))
  const grouped = targets.some((o) => o.groupId)
  // 고른 것이 이미 묶음 하나뿐이면 다시 묶을 것이 없다.
  const whole = isOneGroup(targets)
  if (whole && grouped) {
    return (
      <Section>
        <Button onClick={ungroup}>
          <Ungroup aria-hidden="true" />
          그룹 해제
        </Button>
      </Section>
    )
  }
  return (
    <Section>
      <Button onClick={group}>
        <Group aria-hidden="true" />
        그룹으로 묶기
      </Button>
      {grouped && (
        <Button onClick={ungroup}>
          <Ungroup aria-hidden="true" />
          그룹 해제
        </Button>
      )}
    </Section>
  )
}

/** 아무것도 고르지 않았을 때 보이는 도면 속성. 크기와 축척은 여기서 고친다. */
function DocumentFields() {
  const project = useEditorStore((s) => s.project)
  const setCanvasSize = useEditorStore((s) => s.setCanvasSize)
  const setCellCm = useEditorStore((s) => s.setCellCm)

  return (
    <>
      <Section>
        <CanvasSize size={project.canvas} onChange={setCanvasSize} />
        <Field
          label="격자 한 칸"
          longLabel
          value={project.cellCm !== undefined ? `${project.cellCm}cm` : '없음'}
          onCommit={(text) => {
            const cm = text.trim().replace(/cm$/i, '').trim()
            if (cm === '' || cm === '없음') setCellCm(null)
            else if (Number(cm) > 0) setCellCm(Number(cm))
          }}
        />
      </Section>
    </>
  )
}

const STATUS_BUTTONS: {
  status: SceneStatus
  name: string
  icon: LucideIcon
}[] = [
  { status: 'shown', name: '표시', icon: Eye },
  { status: 'hidden', name: '숨김', icon: EyeOff },
  { status: 'absent', name: '없음', icon: Ban },
]

/** 자기 속성 안에 숨김 단추가 있는 종류 */
const OWN_HIDDEN = ['marker', 'sight', 'footpath', 'route', 'dimension']

/** 고른 객체의 지금 시간대 표시 상태와, 모든 시간대에 둘지 */
function SceneFields() {
  const { scenes, objects: stored } = useEditorStore(selectSheet)
  const active = useEditorStore((s) => activeScene(scenes, s.sceneId))
  const view = useEditorStore(selectObjects)
  const selectedIds = useEditorStore((s) => s.selectedIds)
  const editObject = useEditorStore((s) => s.editObject)
  const setStatus = useEditorStore((s) => s.setSelectedStatus)
  const setEverywhere = useEditorStore((s) => s.setSelectedEverywhere)
  const targets = view.filter((o) => selectedIds.includes(o.id))
  if (!targets.length) return null

  if (active === null) {
    // 시간대를 지워 하나만 남아도 숨겨 둔 것은 다시 보일 수 있어야 한다.
    const [only] = targets
    if (targets.length > 1 || !only.hidden) return null
    if (OWN_HIDDEN.includes(only.type)) return null
    return (
      <Section>
        <Button
          aria-pressed
          onClick={() =>
            editObject(
              only.id,
              (o) => ({ ...o, hidden: undefined }) as PlanObject,
            )
          }
        >
          <EyeOff aria-hidden="true" />
          숨김
        </Button>
      </Section>
    )
  }

  const chosen = stored.filter((o) => selectedIds.includes(o.id))
  const everywhere = chosen.every((o) => isEverywhere(o, scenes))
  // 다른 어느 시간대에도 없는 객체는 없애지 않고 삭제로 지운다.
  const removable = chosen.every((o) => canBeAbsent(o, active))
  return (
    <Section>
      <div className="grid grid-cols-3 gap-1" role="group" aria-label="표시 상태">
        {STATUS_BUTTONS.map(({ status, name, icon: Icon }) => (
          <Button
            key={status}
            className="px-0! text-title"
            aria-pressed={targets.every((o) => statusOf(o) === status)}
            disabled={status === 'absent' && !removable}
            onClick={() => setStatus(status)}
          >
            <Icon aria-hidden="true" />
            {name}
          </Button>
        ))}
      </div>
      <Button
        aria-pressed={everywhere}
        onClick={() => setEverywhere(!everywhere)}
      >
        모든 시간대에 존재
      </Button>
    </Section>
  )
}

/** 고른 객체를 어느 버전에 보일지. 눌린 단추의 버전에 보인다. */
function VersionFields() {
  const view = useEditorStore(selectObjects)
  const selectedIds = useEditorStore((s) => s.selectedIds)
  const setInVersion = useEditorStore((s) => s.setSelectedInVersion)
  const targets = view.filter((o) => selectedIds.includes(o.id))
  if (!targets.length) return null

  return (
    <Section>
      <div className="grid grid-cols-3 gap-1" role="group" aria-label="버전별 표시">
        {VERSIONS.map(({ version, name }) => {
          const count = targets.filter((o) => inVersion(o, version)).length
          const all = count === targets.length
          const Icon = count ? Eye : EyeOff
          return (
            <Button
              key={version}
              className="px-0! text-title"
              // 여럿을 골라 값이 섞였으면 mixed다.
              aria-pressed={all ? true : count ? 'mixed' : false}
              onClick={() => setInVersion(version, !all)}
            >
              <Icon aria-hidden="true" />
              {name}
            </Button>
          )
        })}
      </div>
    </Section>
  )
}

type Tab = 'props' | 'list'

const TABS: { tab: Tab; name: string }[] = [
  { tab: 'props', name: '속성' },
  { tab: 'list', name: '목록' },
]

/** 패널 머리의 속성·목록 전환 */
function Tabs({
  current,
  onChange,
}: {
  current: Tab
  onChange: (tab: Tab) => void
}) {
  return (
    <div role="tablist" className="flex h-full items-center gap-1">
      {TABS.map(({ tab, name }) => (
        <button
          key={tab}
          type="button"
          role="tab"
          aria-selected={current === tab}
          className="h-7 cursor-pointer rounded-(--radius) px-2 text-secondary not-aria-selected:hover:text-ink aria-selected:bg-accent aria-selected:font-semibold aria-selected:text-on-accent"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            // 입력 중이던 값을 확정한 뒤 칸을 치운다.
            if (document.activeElement instanceof HTMLElement) {
              document.activeElement.blur()
            }
            onChange(tab)
          }}
        >
          {name}
        </button>
      ))}
    </div>
  )
}

export function PropertiesPanel() {
  const [tab, setTab] = useState<Tab>('props')
  const selectedIds = useEditorStore((s) => s.selectedIds)
  const selected = useEditorStore((s) =>
    s.selectedIds.length === 1
      ? selectObjects(s).find((object) => object.id === s.selectedIds[0])
      : undefined,
  )
  const count = selectedIds.length
  const canvas = useEditorStore((s) => s.project.canvas)
  const tool = useEditorStore((s) => s.tool)
  const libraryItemId = useEditorStore((s) => s.libraryItemId)
  const presets = useEditorStore((s) => s.presets)
  // 고른 것이 없고 도구를 들고 있으면 놓기 전의 속성을 보여 준다.
  const placementKind = useEditorStore((s) => s.placementKind)
  const choice = { tool, libraryItemId, placementKind, presets }
  const draft = count === 0 ? presetDraft(choice, canvas) : null

  return (
    <Panel
      title={<Tabs current={tab} onChange={setTab} />}
      className="w-(--panel-right-width) border-l"
    >
      {tab === 'list' ? (
        <MarkerList />
      ) : (
        <>
          {count === 0 && !draft && <DocumentFields />}
          {draft && <ObjectFields key={presetKey(choice)} object={draft} />}
          {count === 1 && <SceneFields />}
          {/* 다른 객체를 고르면 입력 칸을 새로 만든다. */}
          {selected && <ObjectFields key={selected.id} object={selected} />}
          {selected && <LinkFields key={`link-${selected.id}`} id={selected.id} />}
          {count === 1 && <VersionFields />}
          {count === 1 && <AlignFields count={count} />}
          {count > 1 && (
            <>
              <span>{count}개 선택</span>
              <GroupFields />
              <SceneFields />
              <VersionFields />
              <AlignFields count={count} />
              <Section>
                <OrderButtons ids={selectedIds} />
              </Section>
              <Section>
                <DeleteButton ids={selectedIds} />
              </Section>
            </>
          )}
        </>
      )}
    </Panel>
  )
}
