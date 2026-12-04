/**
 * 레이어의 히트 그래프(눌린 도형을 찾는 그림)를 읽을 때만 다시 그린다. 객체가
 * 많으면 이 그림이 화면 그리기보다 오래 걸리는데, Konva는 줌과 끌기의 매
 * 단계마다 새로 그린다.
 */
import type Konva from 'konva'
import { useLayoutEffect, type RefObject } from 'react'

/**
 * 지금 처리하는 입력이 마우스 아래 도형을 쓰지 않는지. 휠은 확대·축소에만
 * 쓰고, 누른 채 끄는 동안에는 마우스 아래 도형으로 보여 주는 것이 없다(놓을
 * 때 다시 찾는다). Konva는 포인터 이벤트에 뒤따르는 마우스 이벤트에서도 도형을
 * 찾지만 이 앱은 포인터 이벤트만 듣는다.
 */
function ignoresTarget(input: Event) {
  if (input.type === 'wheel' || input.type.startsWith('mouse')) return true
  return input.type === 'pointermove' && (input as PointerEvent).buttons !== 0
}

function defer(layer: Konva.Layer) {
  const drawHit = layer.drawHit.bind(layer)
  const getIntersection = layer.getIntersection.bind(layer)
  let stale = false

  const flush = () => {
    if (!stale) return
    stale = false
    drawHit()
  }

  layer.drawHit = (canvas, top) => {
    // 다른 그림판에 그리라는 요청은 미루지 않는다.
    if (canvas) return drawHit(canvas, top)
    stale = true
    return layer
  }

  layer.getIntersection = (at) => {
    // Konva는 입력마다 마우스 아래 도형을 먼저 찾는다.
    const input = window.event
    if (stale && input && ignoresTarget(input)) return null
    flush()
    return getIntersection(at)
  }

  return () => {
    layer.drawHit = drawHit
    layer.getIntersection = getIntersection
    flush()
  }
}

export function useLazyHitGraph(layerRef: RefObject<Konva.Layer | null>) {
  useLayoutEffect(() => {
    const layer = layerRef.current
    return layer ? defer(layer) : undefined
  }, [layerRef])
}
