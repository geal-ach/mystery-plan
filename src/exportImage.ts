/**
 * 도면 영역을 그림 파일로 내보낸다. 화면의 확대·이동과 상관없이 도면 좌표
 * 그대로 새로 그리며, 놓인 객체만 담고 편집 표시는 넣지 않는다. 고르면
 * 아래에 마커 설명 표를 붙인다.
 */
import Konva from 'konva'
import { calloutFont } from './callout'
import { dimensionFont } from './dimension'
import {
  descriptionRows,
  drawTable,
  layoutTable,
  loadTableFont,
  TABLE_MIN_WIDTH,
} from './exportTable'
import {
  applyTheme,
  type ExportTheme,
  themeColor,
  themePaper,
} from './exportThemes'
import {
  CANVAS_RANGE,
  downloadFile,
  fileName,
  GRID_RANGE,
} from './files'
import type { Box } from './geometry'
import { exportNumbers, numberFontSize } from './markers'
import { routeLabelFont } from './route'
import { loadTextFont } from './text'
import { COLORS } from './theme'
import type {
  NumberedMarkerObject,
  PlanObject,
  Project,
  Version,
} from './types'
import { DEFAULT_VERSION, VERSIONS } from './versions'

export interface ExportOptions {
  /** 배경을 칠하지 않는다. 이때 격자도 넣지 않는다. */
  transparent: boolean
  grid: boolean
  scale: 1 | 2 | 3
  theme: ExportTheme
  /** 이 영역(도면 px)만 담는다. 없으면 도면 전체다. */
  region?: Box
  /** 설명이 있는 마커의 표를 그림 아래에 붙인다. */
  descriptions?: boolean
}

/** 그림에 긋는 격자선의 상한. 파일이 허용하는 가장 촘촘한 도면의 선 수다. */
const MAX_GRID_LINES = 2 * (CANVAS_RANGE.max / GRID_RANGE.min + 1)

const gridLineCount = ({ canvas, gridSize }: Project) =>
  Math.floor(canvas.width / gridSize) +
  Math.floor(canvas.height / gridSize) +
  2

/** 도면 안의 격자. 선이 번지지 않게 픽셀 가운데에 긋는다. */
function gridLines(
  { canvas, gridSize }: Project,
  theme: ExportTheme,
): Konva.Line[] {
  const stroke = themeColor(theme, COLORS.grid)
  const line = (points: number[]) =>
    new Konva.Line({ points, stroke, strokeWidth: 1 })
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
  {
    transparent,
    grid,
    scale,
    region,
    theme,
  }: Omit<ExportOptions, 'scale'> & { scale: number },
  /** 마커 id별로 그림에 적을 번호 */
  numbers: Map<string, NumberedMarkerObject>,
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
    layer.add(new Konva.Rect({ width, height, fill: themePaper(theme) }))
    if (grid) layer.add(...gridLines(project, theme))
  }
  // 화면의 객체 묶음과 연결 표기만 그리는 순서대로 복사한다. 선택 상자·손잡이·안내선·
  // 미리보기는 여기에 속하지 않는다.
  for (const onScreen of Konva.stages) {
    if (onScreen === stage) continue
    for (const node of onScreen.find<Konva.Group>(
      '.plan-object, .link-badge',
    )) {
      if (node.hasName('export-hidden')) continue
      const copy = node.clone({ x: 0, y: 0 }) as Konva.Group
      // 화면의 번호는 두고 옮겨 담은 그림의 번호만 바꾼다.
      const marker = numbers.get(node.id())
      if (marker) {
        copy.findOne<Konva.Text>('.marker-number')?.setAttrs({
          text: String(marker.number),
          fontSize: numberFontSize(marker, marker.number),
        })
      }
      applyTheme(theme, copy)
      layer.add(copy)
    }
  }
  const image = stage.toCanvas({ pixelRatio: scale, ...region })
  stage.destroy()
  return image
}

/** 글자의 글꼴이 실리고 화면이 그 글꼴로 다시 그려질 때까지 기다린다. */
async function fontsReady(project: Project, objects: PlanObject[]) {
  const texts = objects.flatMap<Parameters<typeof loadTextFont>[0]>((object) => {
    if (object.type === 'text') return [object]
    if (object.type === 'dimension') return [dimensionFont(object, project)]
    if (object.type === 'callout') return [calloutFont(object)]
    // 이동 경로와 시야 범위의 이름표, 치수선의 숫자도 글자다.
    return (object.type === 'route' || object.type === 'sight') && object.name
      ? [routeLabelFont(object.name)]
      : []
  })
  if (!texts.length) return
  await Promise.all(texts.map(loadTextFont))
  await new Promise((resolve) => setTimeout(resolve, 50))
}

/** 브라우저가 만들 수 있는 그림판의 한 변 길이(px) */
const MAX_IMAGE_SIDE = 16384
/**
 * 내보내는 그림의 픽셀 수 상한. 브라우저의 한계(데스크톱 크롬 약 2.7억)보다
 * 훨씬 낮게 잡아 메모리가 모자라지 않게 한다. 가장 큰 도면의 2배까지 들어간다.
 */
const MAX_IMAGE_PIXELS = 8192 * 8192

/** 도면 그림과 표를 가운데에 맞춰 위아래로 잇는다. */
function stack(
  drawing: HTMLCanvasElement,
  table: HTMLCanvasElement,
  /** 바탕색. 투명 배경이면 null이다. */
  paper: string | null,
): HTMLCanvasElement {
  const image = document.createElement('canvas')
  image.width = Math.max(drawing.width, table.width)
  image.height = drawing.height + table.height
  const context = image.getContext('2d')!
  if (paper) {
    context.fillStyle = paper
    context.fillRect(0, 0, image.width, image.height)
  }
  const center = (part: HTMLCanvasElement) =>
    Math.round((image.width - part.width) / 2)
  context.drawImage(drawing, center(drawing), 0)
  context.drawImage(table, center(table), drawing.height)
  return image
}

/**
 * 작은 미리보기 그림. 모노크롬이고 격자는 없다. 그림은 화면에 떠 있는 객체를
 * 옮겨 담아 만들므로, 미리볼 도면만 그려진 무대가 하나 있을 때 부른다.
 */
export async function renderPreview(
  project: Project,
  objects: PlanObject[],
  /** 그림의 긴 변(px). 도면이 이보다 작으면 줄이지 않는다. */
  maxSide: number,
): Promise<HTMLCanvasElement> {
  await fontsReady(project, objects)
  const numbers = exportNumbers(objects, DEFAULT_VERSION)
  const markers = new Map(
    objects.flatMap((o) => {
      const number = numbers.get(o.id)
      return number
        ? [[o.id, { ...o, number } as NumberedMarkerObject] as const]
        : []
    }),
  )
  const { width, height } = project.canvas
  return render(
    project,
    {
      transparent: false,
      // 미리보기도 도면의 격자 간격대로 긋는다.
      grid: true,
      scale: Math.min(1, maxSide / Math.max(width, height)),
      theme: 'mono',
    },
    markers,
  )
}

/** 내려받았으면 null, 아니면 사용자에게 알릴 말이다. */
export async function downloadImage(
  project: Project,
  objects: PlanObject[],
  options: ExportOptions,
  /** 편집 버전. 그림은 화면에서, 설명 표는 이 값으로 거른다. */
  version: Version,
  /** 마커 번호를 시간대와 상관없이 매기기 위한 시트의 모든 객체 */
  sheetObjects: PlanObject[],
  /** 파일 이름에 붙일 시트 이름 */
  sheetName?: string,
): Promise<string | null> {
  const drawsGrid = options.grid && !options.transparent
  if (drawsGrid && !(gridLineCount(project) <= MAX_GRID_LINES)) {
    return '격자선이 너무 많아 내보낼 수 없습니다. 격자를 끄고 내보내세요.'
  }
  await fontsReady(project, objects)
  const { scale, transparent, region, theme } = options
  const numbers = exportNumbers(sheetObjects, version)
  const renumbered = objects.map((o) => {
    const number = numbers.get(o.id)
    return number ? ({ ...o, number } as NumberedMarkerObject) : o
  })
  const markers = new Map(
    renumbered.flatMap((o) =>
      numbers.has(o.id) ? [[o.id, o as NumberedMarkerObject] as const] : [],
    ),
  )
  const rows = options.descriptions
    ? descriptionRows(renumbered, version, region)
    : []
  const size = region ?? project.canvas
  let table = null
  if (rows.length) {
    await loadTableFont(rows)
    table = layoutTable(
      rows,
      Math.max(size.width, TABLE_MIN_WIDTH),
      transparent,
    )
  }
  // 그리기 전에 표까지 붙인 그림의 크기를 잰다.
  const outputWidth = Math.max(size.width, table?.width ?? 0) * scale
  const outputHeight = (size.height + (table?.height ?? 0)) * scale
  if (
    Math.max(outputWidth, outputHeight) > MAX_IMAGE_SIDE ||
    outputWidth * outputHeight > MAX_IMAGE_PIXELS
  ) {
    return table
      ? '그림이 너무 커서 내보낼 수 없습니다. 배율을 낮추거나 설명 목록을 끄세요.'
      : '그림이 너무 커서 내보낼 수 없습니다. 배율을 낮추세요.'
  }
  const drawing = render(project, options, markers)
  const paper = transparent ? null : themePaper(theme)
  table?.shapes.forEach((shape) => applyTheme(theme, shape))
  const image = table
    ? stack(drawing, drawTable(table, scale, paper), paper)
    : drawing
  const blob = await new Promise<Blob | null>((resolve) =>
    image.toBlob(resolve, 'image/png'),
  )
  if (!blob) return '그림을 만들지 못했습니다.'
  downloadFile(blob, fileName(
      project.name,
      'png',
      sheetName,
      VERSIONS.find((v) => v.version === version)?.name,
    ))
  return null
}
