/**
 * 도면 영역을 그림 파일로 내보낸다. 화면의 확대·이동과 상관없이 도면 좌표
 * 그대로 새로 그리며, 놓인 객체만 담고 편집 표시는 넣지 않는다.
 */
import Konva from 'konva'
import { downloadFile, fileName } from './files'
import { COLORS } from './theme'
import type { Project } from './types'

export interface ExportOptions {
  /** 배경을 칠하지 않는다. 이때 격자도 넣지 않는다. */
  transparent: boolean
  grid: boolean
  scale: 1 | 2
}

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

/** 화면에 그려진 객체를 옮겨 담아 도면 크기의 그림판을 만든다. */
function render(
  project: Project,
  { transparent, grid, scale }: ExportOptions,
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
      layer.add(node.clone({ x: 0, y: 0 }))
    }
  }
  const image = stage.toCanvas({ pixelRatio: scale })
  stage.destroy()
  return image
}

/** 그림을 만들지 못하면 false다. */
export async function downloadImage(
  project: Project,
  options: ExportOptions,
): Promise<boolean> {
  const image = render(project, options)
  const blob = await new Promise<Blob | null>((resolve) =>
    image.toBlob(resolve, 'image/png'),
  )
  if (!blob) return false
  downloadFile(blob, fileName(project.name, 'png'))
  return true
}
