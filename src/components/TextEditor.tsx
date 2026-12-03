import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { drawingToScreen } from '../geometry'
import { boundsOf } from '../objects'
import { useEditorStore } from '../store'
import {
  fontFamily,
  LINE_HEIGHT,
  MAX_TEXT_LENGTH,
  textSize,
  useFontVersion,
} from '../text'
import { COLORS } from '../theme'
import type { TextObject } from '../types'

/** 정렬에 따라 커서 자리를 영역의 어느 쪽에 더할지(왼쪽에 더하는 비율) */
const ROOM_BEFORE = { left: 0, center: 0.5, right: 1 }

interface TextEditorProps {
  text: TextObject
  /** content가 null이면 취소다. */
  onDone: (content: string | null) => void
}

/**
 * 캔버스 위에 겹치는 글자 입력 칸. Enter로 마치고 Shift+Enter는 줄바꿈,
 * Esc는 취소다. 칸 바깥을 누르거나 칸을 벗어나도 마친다.
 */
export function TextEditor({ text, onDone }: TextEditorProps) {
  const [content, setContent] = useState(text.content)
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
  useEffect(() => {
    const press = (e: PointerEvent) => {
      const area = ref.current!
      if (e.target === area) return
      if (area.closest('main')?.contains(e.target as Node)) {
        e.preventDefault()
        e.stopPropagation()
      }
      finish(false)
    }
    window.addEventListener('pointerdown', press, true)
    return () => window.removeEventListener('pointerdown', press, true)
  }, [finish])

  // 칸이 늘기 전에 생긴 안쪽 스크롤을 되돌려 글자가 어긋나지 않게 한다.
  useLayoutEffect(() => {
    ref.current!.scrollLeft = 0
    ref.current!.scrollTop = 0
  })

  // 놓일 글자와 같은 자리에 겹친다. 크기는 도면 크기에 배율을 곱한 값이다.
  const draft = { ...text, content }
  const size = textSize(draft)
  const box = boundsOf(draft)
  const center = drawingToScreen(
    { x: text.x + box.width / 2, y: text.y + box.height / 2 },
    view,
  )
  const room = text.fontSize
  const originX = (size.width / 2 + room * ROOM_BEFORE[text.align]) * view.scale
  const originY = (size.height / 2) * view.scale

  return (
    <textarea
      ref={ref}
      aria-label="텍스트 입력"
      value={content}
      maxLength={MAX_TEXT_LENGTH}
      wrap="off"
      spellCheck={false}
      className="absolute resize-none select-text overflow-hidden whitespace-pre border-0 bg-transparent p-0 outline-1 outline-dashed outline-accent"
      style={{
        left: center.x - originX,
        top: center.y - originY,
        width: (size.width + room) * view.scale,
        height: size.height * view.scale,
        transform: `rotate(${text.rotation}deg)`,
        transformOrigin: `${originX}px ${originY}px`,
        fontFamily: fontFamily(text.font),
        fontSize: text.fontSize * view.scale,
        fontWeight: text.bold ? 'bold' : 'normal',
        fontStyle: text.italic ? 'italic' : 'normal',
        textDecoration: text.underline ? 'underline' : 'none',
        textAlign: text.align,
        lineHeight: LINE_HEIGHT,
        color: text.color ?? COLORS.line,
        caretColor: COLORS.line,
      }}
      onChange={(e) => setContent(e.target.value)}
      onBlur={() => finish(false)}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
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
  )
}
