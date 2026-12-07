/**
 * 도면의 작은 미리보기. 내보내기 렌더러가 화면의 객체를 옮겨 담는 방식이라,
 * 열려 있지 않은 도면은 화면 밖에 무대를 잠깐 세워 객체를 그린 뒤 뽑는다.
 */
import { createElement } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { Layer, Stage } from 'react-konva'
import { PlanNode } from './components/ObjectsLayer'
import { renderPreview } from './exportImage'
import { drawOrder } from './objects'
import { activeScene, sceneView } from './scenes'
import type { DocumentSnapshot, PlanObject, Project } from './types'
import { DEFAULT_VERSION, isDimmed } from './versions'

/** 카드용 미리보기 그림의 긴 변(px). 카드에 두 배 밀도로 보일 만큼이다. */
export const PREVIEW_SIDE = 480
/** 홈 화면 대표 도면용 큰 미리보기의 긴 변(px) */
export const HERO_SIDE = 1200

/** 도면의 객체만 그린 무대. 그림 내보내기가 옮겨 담을 수 있게 화면 객체와 같은 묶음으로 그린다. */
function previewStage(project: Project, objects: PlanObject[]) {
  const doors = objects.filter((o) => o.type === 'door')
  const walls = objects.filter((o) => o.type === 'wall')
  return createElement(
    Stage,
    { width: project.canvas.width, height: project.canvas.height },
    createElement(
      Layer,
      { listening: false },
      drawOrder(objects).map((object) =>
        createElement(PlanNode, {
          key: object.id,
          object,
          hidden: isDimmed(object, DEFAULT_VERSION),
          visible: true,
          x: 0,
          y: 0,
          doors: object.type === 'wall' ? doors : undefined,
          walls: object.type === 'sight' ? walls : undefined,
        }),
      ),
    ),
  )
}

/** 종이 가장자리에 테두리를 긋는다. 배경이 어두워도 종이 경계가 보이게 한다. */
function frame(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.strokeStyle = '#6f7988'
  ctx.lineWidth = Math.max(2, canvas.width / 240)
  const inset = ctx.lineWidth / 2
  ctx.strokeRect(inset, inset, canvas.width - ctx.lineWidth, canvas.height - ctx.lineWidth)
}

async function draw({ project, sheets }: DocumentSnapshot, side: number) {
  const sheet = sheets[0]
  const objects = sceneView(sheet.objects, activeScene(sheet.scenes, null))
  const root = createRoot(document.createElement('div'))
  try {
    flushSync(() => root.render(previewStage(project, objects)))
    const image = await renderPreview(project, objects, side)
    frame(image)
    return image.toDataURL('image/png')
  } finally {
    root.unmount()
  }
}

// 렌더러는 떠 있는 모든 무대에서 객체를 모으므로, 한 번에 하나만 그린다.
let queue: Promise<unknown> = Promise.resolve()
const cache = new Map<string, Promise<string | null>>()

/**
 * 도면의 미리보기 그림(데이터 주소). 같은 key는 한 번만 그린다. 그리지 못하면
 * null이다.
 */
export function previewOf(
  key: string,
  document: () => DocumentSnapshot | null,
  /** 그림의 긴 변(px) */
  side: number = PREVIEW_SIDE,
): Promise<string | null> {
  const id = `${key}@${side}`
  let result = cache.get(id)
  if (!result) {
    result = queue.then(async () => {
      try {
        const doc = document()
        return doc ? await draw(doc, side) : null
      } catch {
        return null
      }
    })
    queue = result
    cache.set(id, result)
  }
  return result
}

const revisions = new WeakMap<object, number>()
let revisionCount = 0

/** 객체마다 하나씩 매기는 번호. 같은 객체는 늘 같고, 고쳐 새로 만든 객체는 다르다. */
export function revisionOf(value: object): number {
  let revision = revisions.get(value)
  if (revision === undefined) revisions.set(value, (revision = ++revisionCount))
  return revision
}
