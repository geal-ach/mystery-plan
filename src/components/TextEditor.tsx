import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { paintColor } from '../colors'
import { drawingToScreen } from '../geometry'
import { boundsOf } from '../objects'
import { useEditorStore } from '../store'
import {
  ALIGN_FACTOR,
  fontFamily,
  LINE_HEIGHT,
  MAX_TEXT_LENGTH,
  textBoxLayout,
  textSize,
  useFontVersion,
} from '../text'
import { COLORS } from '../theme'
import type { TextObject } from '../types'

/**
 * 입력 칸의 틀(돌리기 전 글자 영역) 크기와 그 안에서 글이 놓이는 자리.
 * 도면 px이다. 놓일 글자와 같은 자리, 같은 줄바꿈이 되게 한다.
 */
function placeOf(text: TextObject) {
  // 커서가 설 자리. 줄을 나누지 않는 글은 이만큼 넓게 둔다.
  const room = text.fontSize
  const factor = ALIGN_FACTOR[text.align]
  if (text.form === 'free') {
    const size = textSize(text)
    return {
      ...size,
      area: {
        left: -room * factor,
        top: 0,
        width: size.width + room,
        height: size.height,
      },
    }
  }
  const layout = textBoxLayout(text)
  const width = text.wrap
    ? // 상자가 아주 좁아도 입력하는 글자는 보이게 한다.
      Math.max(layout.innerWidth, room * LINE_HEIGHT)
    : Math.max(layout.innerWidth, layout.textWidth + room)
  return {
    width: layout.width,
    height: layout.height,
    area: {
      left:
        text.padding +
        (text.wrap ? 0 : (layout.innerWidth - width) * factor),
      top: layout.textY,
      width,
      height: layout.textHeight,
    },
  }
}

interface TextEditorProps {
  text: TextObject
  /** content가 null이면 취소다. */
  onDone: (content: string | null) => void
}

/**
 * 캔버스 위에 겹치는 글자 입력 칸. Enter로 마치고 Shift+Enter는 줄바꿈,
 * Esc는 취소다. 칸 바깥을 누르거나 칸을 벗어나도 마친다.
 * 글자 상자는 상자의 배경과 테두리도 함께 보여 준다.
 */
export function TextEditor({ text, onDone }: TextEditorProps) {
  const [content, setContent] = useState(text.content)
  const frameRef = useRef<HTMLDivElement>(null)
  const ref = useRef<HTMLTextAreaElement>(null)
  /** 한 번만 마친다. Enter 뒤에 따라오는 blur 등을 무시한다. */
  const done = useRef(false)
  const view = useEditorStore((s) => s.view)
  useFontVersion()

  const finish = useCallback(
    (cancel: boolean) => {
      if (done.current) return
      done.current = true
      onDone(cancel ? null : ref.current!.value)
    },
    [onDone],
  )

  useEffect(() => {
    const area = ref.current!
    area.focus()
    area.setSelectionRange(area.value.length, area.value.length)
  }, [])

  // 포커스를 옮기지 않는 버튼을 눌러도 먼저 마친다. 캔버스를 누른 것은
  // 마치는 데에만 쓰고 선택이나 그리기로 넘기지 않는다.
  // 상자의 여백을 누른 것은 계속 입력한다.
  useEffect(() => {
    const press = (e: PointerEvent) => {
      const area = ref.current!
      if (e.target === area) return
      const inside = frameRef.current!.contains(e.target as Node)
      if (inside || area.closest('main')?.contains(e.target as Node)) {
        e.preventDefault()
        e.stopPropagation()
      }
      if (!inside) finish(false)
    }
    window.addEventListener('pointerdown', press, true)
    return () => window.removeEventListener('pointerdown', press, true)
  }, [finish])

  const draft = { ...text, content }
  const place = placeOf(draft)
  const box = boundsOf(draft)
  const center = drawingToScreen(
    { x: text.x + box.width / 2, y: text.y + box.height / 2 },
    view,
  )

  // 브라우저의 줄바꿈이 더 많으면 칸을 늘리고, 칸이 늘기 전에 생긴 안쪽
  // 스크롤을 되돌려 글자가 어긋나지 않게 한다.
  useLayoutEffect(() => {
    const area = ref.current!
    area.style.height = `${place.area.height}px`
    if (area.scrollHeight > area.clientHeight) {
      area.style.height = `${area.scrollHeight}px`
    }
    area.scrollLeft = 0
    area.scrollTop = 0
  })

  const wraps = text.form === 'box' && text.wrap
  // 틀을 통째로 확대하므로 점선 두께를 되돌린다. 선 두께는 정수 px로
  // 맞춰지므로 1px보다 흐려지지 않게 올린다.
  const outline = { outlineWidth: Math.ceil(1 / view.scale) }

  return (
    <div
      ref={frameRef}
      className={`absolute ${text.form === 'box' ? 'cursor-text outline-dashed outline-accent' : ''}`}
      style={{
        left: center.x - place.width / 2,
        top: center.y - place.height / 2,
        width: place.width,
        height: place.height,
        transform: `rotate(${text.rotation}deg) scale(${view.scale})`,
        ...(text.form === 'box' && outline),
      }}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {text.form === 'box' && text.background && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundColor: text.background,
            opacity: text.backgroundOpacity / 100,
          }}
        />
      )}
      {text.form === 'box' && text.borderColor && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            border: `${text.borderWidth}px solid ${paintColor(text.borderColor, text.borderOpacity)}`,
          }}
        />
      )}
      <textarea
        ref={ref}
        aria-label="텍스트 입력"
        value={content}
        maxLength={MAX_TEXT_LENGTH}
        wrap={wraps ? 'soft' : 'off'}
        spellCheck={false}
        className={`absolute block resize-none select-text overflow-hidden border-0 bg-transparent p-0 ${
          wraps ? 'whitespace-pre-wrap' : 'whitespace-pre'
        } ${text.form === 'box' ? 'outline-none' : 'outline-dashed outline-accent'}`}
        style={{
          left: place.area.left,
          top: place.area.top,
          width: place.area.width,
          fontFamily: fontFamily(text.font),
          fontSize: text.fontSize,
          fontWeight: text.bold ? 'bold' : 'normal',
          fontStyle: text.italic ? 'italic' : 'normal',
          textDecoration: text.underline ? 'underline' : 'none',
          textAlign: text.align,
          lineHeight: LINE_HEIGHT,
          wordBreak: 'keep-all',
          overflowWrap: wraps ? 'anywhere' : 'normal',
          color: paintColor(text.color ?? COLORS.line, text.colorOpacity),
          caretColor: COLORS.line,
          ...(text.form === 'free' && outline),
        }}
        onChange={(e) => setContent(e.target.value)}
        onBlur={() => finish(false)}
        onKeyDown={(e) => {
          // 한글 조합 중의 Enter와 Esc는 입력기가 쓴다.
          if (e.nativeEvent.isComposing || e.keyCode === 229) return
          if (e.key === 'Escape') {
            e.preventDefault()
            finish(true)
          } else if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            finish(false)
          }
        }}
      />
    </div>
  )
}
