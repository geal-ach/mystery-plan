/**
 * 도면 영역을 그림 파일로 내보낸다. 화면의 확대·이동과 상관없이 도면 좌표
 * 그대로 새로 그리며, 놓인 객체만 담고 편집 표시는 넣지 않는다.
 */
import Konva from 'konva'
import {
  CANVAS_RANGE,
  downloadFile,
  fileName,
  GRID_RANGE,
} from './files'
import type { Box } from './geometry'
import { loadTextFont } from './text'
import { COLORS } from './theme'
import type { PlanObject, Project } from './types'

export interface ExportOptions {
  /** 배경을 칠하지 않는다. 이때 격자도 넣지 않는다. */
  transparent: boolean
  grid: boolean
  scale: 1 | 2 | 3
  /** 이 영역(도면 px)만 담는다. 없으면 도면 전체다. */
  region?: Box
}

/** 그림에 긋는 격자선의 상한. 파일이 허용하는 가장 촘촘한 도면의 선 수다. */
const MAX_GRID_LINES = 2 * (CANVAS_RANGE.max / GRID_RANGE.min + 1)

const gridLineCount = ({ canvas, gridSize }: Project) =>
  Math.floor(canvas.width / gridSize) +
  Math.floor(canvas.height / gridSize) +
  2

/** 도면 안의 격자. 선이 번지지 않게 픽셀 가운데에 긋는다. */
function gridLines({ canvas, gridSize }: Project): Konva.Line[] {
  const line = (points: number[]) =>
    new Konva.Line({ points, stroke: COLORS.grid, strokeWidth: 1 })
  const lines = []
  for (let x = 0; x <= canvas.width; x += gridSize) {
    const at = Math.min(x + 0.5, canvas.width - 0.5)
    lines.push(line([at, 0, at, canvas.height]))
  }
  for (let y = 0; y <= canvas.height; y += gridSize) {
    const at = Math.min(y + 0.5, canvas.height - 0.5)
    lines.push(line([0, at, canvas.width, at]))
  }
  return lines
}

/** 화면에 그려진 객체를 옮겨 담아 도면이나 고른 영역의 그림판을 만든다. */
function render(
  project: Project,
  { transparent, grid, scale, region }: ExportOptions,
): HTMLCanvasElement {
  const { width, height } = project.canvas
  const stage = new Konva.Stage({
    container: document.createElement('div'),
    width,
    height,
  })
  const layer = new Konva.Layer({ listening: false })
  stage.add(layer)
  if (!transparent) {
    layer.add(new Konva.Rect({ width, height, fill: COLORS.background }))
    if (grid) layer.add(...gridLines(project))
  }
  // 화면의 객체 묶음만 그리는 순서대로 복사한다. 선택 상자·손잡이·안내선·
  // 미리보기는 여기에 속하지 않는다.
  for (const onScreen of Konva.stages) {
    if (onScreen === stage) continue
    for (const node of onScreen.find<Konva.Group>('.plan-object')) {
      if (node.hasName('export-hidden')) continue
      layer.add(node.clone({ x: 0, y: 0 }))
    }
  }
  const image = stage.toCanvas({ pixelRatio: scale, ...region })
  stage.destroy()
  return image
}

/** 글자의 글꼴이 실리고 화면이 그 글꼴로 다시 그려질 때까지 기다린다. */
async function fontsReady(objects: PlanObject[]) {
  const texts = objects.filter((object) => object.type === 'text')
  if (!texts.length) return
  await Promise.all(texts.map(loadTextFont))
  await new Promise((resolve) => setTimeout(resolve, 50))
}

/** 내려받았으면 null, 아니면 사용자에게 알릴 말이다. */
export async function downloadImage(
  project: Project,
  objects: PlanObject[],
  options: ExportOptions,
): Promise<string | null> {
  const drawsGrid = options.grid && !options.transparent
  if (drawsGrid && !(gridLineCount(project) <= MAX_GRID_LINES)) {
    return '격자선이 너무 많아 내보낼 수 없습니다. 격자를 끄고 내보내세요.'
  }
  await fontsReady(objects)
  const image = render(project, options)
  const blob = await new Promise<Blob | null>((resolve) =>
    image.toBlob(resolve, 'image/png'),
  )
  if (!blob) return '그림을 만들지 못했습니다.'
  downloadFile(blob, fileName(project.name, 'png'))
  return null
}
