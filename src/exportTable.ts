import { isDimmed } from './versions'
/**
 * 내보내는 그림 아래에 붙이는 마커 설명 표. 번호·이름·설명을 흑백으로
 * 그리며, 번호는 도면처럼 증거는 사각, 시신은 원 안에 적는다.
 */
import Konva from 'konva'
import type { Box } from './geometry'
import { listedMarkers } from './markers'
import { boundsOf, objectLabel } from './objects'
import { fontFamily, LINE_HEIGHT, loadTextFont } from './text'
import { COLORS } from './theme'
import type { MarkerKind, PlanObject, Version } from './types'

/** 도면이 좁아도 표가 읽히는 가장 좁은 폭(도면 px) */
export const TABLE_MIN_WIDTH = 480
/** 표 둘레의 여백 */
const MARGIN = 16
/** 칸 안쪽 여백 */
const PAD = 8
const FONT_SIZE = 16
const NUMBER_WIDTH = 64
const NAME_RANGE = { min: 112, max: 240 }
/** 번호를 두르는 사각과 원의 크기 */
const BADGE = 24

export interface DescriptionRow {
  kind: MarkerKind
  number: number
  name: string
  description: string
}

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width &&
  a.x + a.width > b.x &&
  a.y < b.y + b.height &&
  a.y + a.height > b.y

/**
 * 표에 담을 줄. 설명이 있고 그림에 나오는 마커만이다. 숨긴 마커, version에
 * 없는 마커, 영역을 골랐을 때 그 밖에 있는 마커는 뺀다.
 */
export const descriptionRows = (
  objects: PlanObject[],
  version: Version,
  region?: Box,
): DescriptionRow[] =>
  listedMarkers(objects)
    .filter(
      (marker) =>
        !isDimmed(marker, version) &&
        marker.description?.trim() &&
        (!region || overlaps(boundsOf(marker), region)),
    )
    .map((marker) => ({
      kind: marker.kind,
      number: marker.number,
      name: objectLabel(marker),
      description: marker.description!.trim(),
    }))

const HEADINGS = ['번호', '이름', '설명']

const textStyle = (bold: boolean) => ({
  font: 'suit' as const,
  fontSize: FONT_SIZE,
  bold,
  italic: false,
})

/** 표의 글을 재기 전에 글꼴을 싣는다. */
export const loadTableFont = (rows: DescriptionRow[]) =>
  Promise.all(
    [true, false].map((bold) =>
      loadTextFont({
        ...textStyle(bold),
        content: [
          ...HEADINGS,
          ...rows.map((row) => `${row.number}${row.name}${row.description}`),
        ].join(''),
      }),
    ),
  )

const cellText = (text: string, width: number, bold = false) =>
  new Konva.Text({
    text,
    width: width - PAD * 2,
    fontFamily: fontFamily('suit'),
    fontSize: FONT_SIZE,
    fontStyle: bold ? 'bold' : 'normal',
    lineHeight: LINE_HEIGHT,
    wrap: 'word',
    fill: COLORS.line,
  })

/** 번호 칸 가운데에 놓는 표시 */
function badge(row: DescriptionRow, x: number, y: number): Konva.Shape[] {
  const outline = { stroke: COLORS.line, strokeWidth: 1.5 }
  const frame =
    row.kind === 'evidence'
      ? new Konva.Rect({ x, y, width: BADGE, height: BADGE, ...outline })
      : new Konva.Circle({
          x: x + BADGE / 2,
          y: y + BADGE / 2,
          radius: BADGE / 2,
          ...outline,
        })
  const number = new Konva.Text({
    x,
    y,
    width: BADGE,
    height: BADGE,
    text: String(row.number),
    fontFamily: fontFamily('suit'),
    fontSize: row.number > 99 ? 11 : 14,
    fontStyle: 'bold',
    align: 'center',
    verticalAlign: 'middle',
    fill: COLORS.line,
  })
  return [frame, number]
}

/** width 폭의 표를 짠다. height는 여백을 더한 전체 높이다. */
export function layoutTable(
  rows: DescriptionRow[],
  width: number,
  transparent: boolean,
) {
  const tableWidth = width - MARGIN * 2
  const nameWidth = Math.round(
    Math.min(NAME_RANGE.max, Math.max(NAME_RANGE.min, tableWidth * 0.24)),
  )
  const widths = [
    NUMBER_WIDTH,
    nameWidth,
    tableWidth - NUMBER_WIDTH - nameWidth,
  ]
  const lefts = [
    MARGIN,
    MARGIN + NUMBER_WIDTH,
    MARGIN + NUMBER_WIDTH + nameWidth,
  ]
  const shapes: (Konva.Shape | Konva.Group)[] = []
  const line = (points: number[]) =>
    new Konva.Line({ points, stroke: COLORS.line, strokeWidth: 1 })
  /** 선이 번지지 않게 픽셀 가운데에 긋는다. */
  const crisp = (value: number) => Math.round(value) + 0.5

  const headerHeight = Math.ceil(FONT_SIZE * LINE_HEIGHT) + PAD * 2
  if (!transparent) {
    shapes.push(
      new Konva.Rect({
        x: MARGIN,
        y: MARGIN,
        width: tableWidth,
        height: headerHeight,
        fill: COLORS.fill,
      }),
    )
  }
  HEADINGS.forEach((heading, i) => {
    const text = cellText(heading, widths[i], true)
    text.position({ x: lefts[i] + PAD, y: MARGIN + PAD })
    if (i === 0) text.align('center')
    shapes.push(text)
  })

  const edges = [MARGIN, MARGIN + headerHeight]
  let top = MARGIN + headerHeight
  for (const row of rows) {
    const name = cellText(row.name, widths[1])
    const description = cellText(row.description, widths[2])
    name.position({ x: lefts[1] + PAD, y: top + PAD })
    description.position({ x: lefts[2] + PAD, y: top + PAD })
    const height =
      Math.ceil(Math.max(name.height(), description.height(), BADGE)) + PAD * 2
    shapes.push(
      ...badge(row, lefts[0] + (NUMBER_WIDTH - BADGE) / 2, top + PAD - 2),
      name,
      description,
    )
    top += height
    edges.push(top)
  }

  // 선이 모서리에서 끊기지 않게 바깥 선의 두께만큼 끝을 늘린다.
  const right = MARGIN + tableWidth
  for (const y of edges) {
    shapes.push(line([MARGIN, crisp(y), right + 1, crisp(y)]))
  }
  for (const x of [...lefts, right]) {
    shapes.push(line([crisp(x), MARGIN, crisp(x), top + 1]))
  }
  return { shapes, width, height: top + MARGIN }
}

/** 짠 표를 그림판에 그린다. */
export function drawTable(
  { shapes, width, height }: ReturnType<typeof layoutTable>,
  scale: number,
  /** 바탕색. 투명 배경이면 null이다. */
  paper: string | null,
): HTMLCanvasElement {
  const stage = new Konva.Stage({
    container: document.createElement('div'),
    width,
    height,
  })
  const layer = new Konva.Layer({ listening: false })
  stage.add(layer)
  if (paper) {
    layer.add(new Konva.Rect({ width, height, fill: paper }))
  }
  layer.add(...shapes)
  const image = stage.toCanvas({ pixelRatio: scale })
  stage.destroy()
  return image
}
