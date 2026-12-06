import type Konva from 'konva'
import { useLayoutEffect, useRef } from 'react'
import { Stage } from 'react-konva'
import { useCanvasInteraction } from '../hooks/useCanvasInteraction'
import { useEditorStore } from '../store'
import { GridLayer } from './GridLayer'
import { ObjectsLayer } from './ObjectsLayer'
import { PreviewLayer } from './PreviewLayer'
import { TextEditor } from './TextEditor'

const ZOOM_SPEED = 0.0015
/** deltaMode가 줄 단위인 휠 이벤트의 한 줄 높이(px) */
const LINE_HEIGHT = 16

export function CanvasArea() {
  const containerRef = useRef<HTMLElement>(null)
  const view = useEditorStore((s) => s.view)
  const viewport = useEditorStore((s) => s.viewport)
  const resizeViewport = useEditorStore((s) => s.resizeViewport)
  const zoom = useEditorStore((s) => s.zoom)
  const {
    handlePointerDown,
    handleClick,
    handleDoubleClick,
    trackHover,
    trackTarget,
    clearHover,
    cursor,
    draft,
    pathDraft,
    dimensionDraft,
    calloutDraft,
    ruler,
    ghost,
    movePreview,
    resizePreview,
    selectionBox,
    guides,
    hoveredId,
    middleEdge,
    editing,
    finishText,
  } = useCanvasInteraction(containerRef)

  useLayoutEffect(() => {
    const container = containerRef.current!
    const workspace = container.closest<HTMLElement>('[data-workspace]')!
    const sizeOf = (element: HTMLElement) => ({
      width: element.clientWidth,
      height: element.clientHeight,
    })
    const measure = () =>
      resizeViewport(sizeOf(container), sizeOf(workspace))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    return () => observer.disconnect()
  }, [resizeViewport])

  const handleWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault()
    const pointer = e.target.getStage()?.getPointerPosition()
    if (!pointer) return
    const delta = e.evt.deltaY * (e.evt.deltaMode === 1 ? LINE_HEIGHT : 1)
    zoom(pointer, Math.exp(-delta * ZOOM_SPEED))
  }

  return (
    <main
      ref={containerRef}
      className={`relative min-h-0 min-w-0 flex-1 touch-none select-none overflow-hidden bg-paper ${cursor}`}
      // 휠 클릭 자동 스크롤 방지
      onMouseDown={(e) => e.button === 1 && e.preventDefault()}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onPointerMove={trackHover}
      onPointerUp={trackHover}
      onPointerLeave={clearHover}
    >
      <Stage
        className="absolute inset-0"
        width={viewport.width}
        height={viewport.height}
        x={view.x}
        y={view.y}
        scaleX={view.scale}
        scaleY={view.scale}
        onPointerDown={handlePointerDown}
        onPointerMove={trackTarget}
        // 끄는 동안에는 마우스 아래 도형을 찾지 않으므로 놓을 때 다시 맞춘다.
        onPointerUp={trackTarget}
        onWheel={handleWheel}
      >
        <GridLayer />
        <ObjectsLayer
          movePreview={movePreview}
          resizePreview={resizePreview}
          hoveredId={hoveredId}
          middleEdge={middleEdge}
          editingId={editing?.text.id ?? null}
        />
        <PreviewLayer
          draft={draft}
          path={pathDraft}
          dimension={dimensionDraft}
          callout={calloutDraft}
          pending={editing?.isNew ? (editing.callout ?? null) : null}
          ruler={ruler}
          ghost={ghost}
          selectionBox={selectionBox}
          guides={guides}
        />
      </Stage>
      {editing && (
        <TextEditor
          key={editing.text.id}
          text={editing.text}
          onDone={finishText}
        />
      )}
    </main>
  )
}
