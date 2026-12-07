/**
 * 홈 화면의 템플릿. 벽 구조만 잡은 기본형이며, 문과 창문은 벽에 틈으로만
 * 남겨 두고 가구는 놓지 않는다. 도면은 고를 때마다 새로 만들어 시트와 벽의
 * id가 겹치지 않는다.
 */
import { createWall } from './objects'
import { createSheet, sheetName } from './sheets'
import type { DocumentSnapshot, PlanObject, Size } from './types'

/** 격자 한 칸. 템플릿의 모든 좌표는 이 값의 배수다. */
const GRID = 40

type Segment = [number, number, number, number]

/** 가로 벽. 틈은 [시작, 끝] x 좌표의 목록이고, 그 사이는 벽을 세우지 않는다. */
function horizontal(y: number, from: number, to: number, gaps: [number, number][] = []): Segment[] {
  return spans(from, to, gaps).map(([a, b]) => [a, y, b, y])
}

/** 세로 벽. 틈은 [시작, 끝] y 좌표의 목록이다. */
function vertical(x: number, from: number, to: number, gaps: [number, number][] = []): Segment[] {
  return spans(from, to, gaps).map(([a, b]) => [x, a, x, b])
}

/** from~to에서 틈을 뺀 구간들 */
function spans(from: number, to: number, gaps: [number, number][]): [number, number][] {
  const result: [number, number][] = []
  let start = from
  for (const [gapStart, gapEnd] of [...gaps].sort((a, b) => a[0] - b[0])) {
    if (gapStart > start) result.push([start, gapStart])
    start = gapEnd
  }
  if (start < to) result.push([start, to])
  return result
}

export interface Template {
  id: string
  name: string
  canvas: Size
  walls: Segment[]
}

const STUDIO: Template = {
  id: 'studio',
  name: '원룸',
  canvas: { width: 1200, height: 900 },
  walls: [
    // 바깥벽. 아래쪽 벽에 현관 틈이 있다.
    ...horizontal(200, 240, 960),
    ...vertical(960, 200, 680),
    ...horizontal(680, 240, 960, [[760, 840]]),
    ...vertical(240, 200, 680),
    // 욕실
    ...vertical(440, 520, 680),
    ...horizontal(520, 240, 440, [[320, 400]]),
  ],
}

const TWO_BEDROOM: Template = {
  id: 'two-bedroom',
  name: '방 두 개 집',
  canvas: { width: 1200, height: 900 },
  walls: [
    ...horizontal(160, 160, 1040),
    ...vertical(1040, 160, 720),
    ...horizontal(720, 160, 1040, [[400, 480]]),
    ...vertical(160, 160, 720),
    // 위쪽의 방 둘과 욕실
    ...vertical(560, 160, 440),
    ...vertical(840, 160, 440),
    ...horizontal(440, 160, 1040, [
      [280, 360],
      [640, 720],
      [880, 960],
    ]),
  ],
}

const OFFICE: Template = {
  id: 'office',
  name: '사무실',
  canvas: { width: 1200, height: 900 },
  walls: [
    ...horizontal(160, 120, 1080),
    ...vertical(1080, 160, 740),
    ...horizontal(740, 120, 1080, [[520, 600]]),
    ...vertical(120, 160, 740),
    // 회의실
    ...vertical(440, 160, 360),
    ...horizontal(360, 120, 440, [[240, 320]]),
    // 임원실
    ...vertical(840, 160, 360),
    ...horizontal(360, 840, 1080, [[920, 1000]]),
    // 화장실
    ...vertical(880, 580, 740),
    ...horizontal(580, 880, 1080, [[960, 1040]]),
  ],
}

const MANSION: Template = {
  id: 'mansion',
  name: '사건 현장 저택',
  canvas: { width: 1600, height: 1200 },
  walls: [
    // 바깥벽. 아래쪽 가운데가 현관이다.
    ...horizontal(200, 200, 1400),
    ...vertical(1400, 200, 1000),
    ...horizontal(1000, 200, 1400, [[720, 880]]),
    ...vertical(200, 200, 1000),
    // 왼쪽 날개: 서재와 식당
    ...vertical(600, 200, 1000, [
      [360, 440],
      [760, 840],
    ]),
    ...horizontal(600, 200, 600, [[320, 400]]),
    // 오른쪽 날개: 침실과 응접실
    ...vertical(1000, 200, 1000, [
      [360, 440],
      [760, 840],
    ]),
    ...horizontal(600, 1000, 1400, [[1200, 1280]]),
    // 중앙 홀의 계단실
    ...vertical(720, 200, 360),
    ...vertical(880, 200, 360),
  ],
}

export const TEMPLATES: Template[] = [STUDIO, TWO_BEDROOM, OFFICE, MANSION]

/** 템플릿으로 새 도면을 만든다. 벽만 놓인 시트 한 장이다. */
export function buildTemplate({ name, canvas, walls }: Template): DocumentSnapshot {
  const sheet = createSheet(sheetName(1))
  sheet.objects = walls.flatMap(([x1, y1, x2, y2]): PlanObject[] => {
    const wall = createWall({ x: x1, y: y1 }, { x: x2, y: y2 })
    return wall ? [wall] : []
  })
  return {
    project: { name, canvas: { ...canvas }, gridSize: GRID },
    sheets: [sheet],
    links: [],
  }
}
