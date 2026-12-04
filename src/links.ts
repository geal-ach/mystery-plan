/**
 * 도면 간 연결. 서로 다른 시트의 두 물건을 id로 잇는 프로젝트의 관계
 * 데이터다. 한 물건은 연결을 하나만 가진다.
 */
import type { Box } from './geometry'
import { objectLabel, reach } from './objects'
import { textSize } from './text'
import type { Link, LinkKind, PlanObject, Sheet, Size } from './types'

export const LINK_KINDS: { kind: LinkKind; name: string }[] = [
  { kind: 'stairs', name: '계단' },
  { kind: 'elevator', name: '엘리베이터' },
  { kind: 'entrance', name: '출입구' },
  { kind: 'passage', name: '통로' },
]

export const linkOf = (links: Link[], id: string) =>
  links.find((link) => link.a === id || link.b === id)

export const partnerOf = (link: Link, id: string) =>
  link.a === id ? link.b : link.a

/** id인 물건과 그것이 놓인 시트 */
export function findObject(sheets: Sheet[], id: string) {
  for (const sheet of sheets) {
    const object = sheet.objects.find((o) => o.id === id)
    if (object) return { sheet, object }
  }
  return null
}

/**
 * 두 끝이 서로 다른 시트에 있고 다른 연결과 물건이 겹치지 않는 것만 남긴다.
 * 모두 남으면 받은 목록을 그대로 돌려준다.
 */
export function pruneLinks(links: Link[], sheets: Sheet[]): Link[] {
  if (!links.length) return links
  const sheetOf = new Map(
    sheets.flatMap((sheet) => sheet.objects.map((o) => [o.id, sheet.id])),
  )
  const used = new Set<string>()
  const kept = links.filter(({ a, b }) => {
    const from = sheetOf.get(a)
    const to = sheetOf.get(b)
    if (!from || !to || from === to || used.has(a) || used.has(b)) return false
    used.add(a).add(b)
    return true
  })
  return kept.length === links.length ? links : kept
}

/** 고르는 목록에 보일 이름. 글자는 내용으로 부르고, 겹치면 순번을 붙인다. */
export function candidateNames(objects: PlanObject[]) {
  const base = (o: PlanObject) =>
    o.type === 'text' && !o.name
      ? o.content.split('\n')[0].slice(0, 20) || objectLabel(o)
      : objectLabel(o)
  const total = new Map<string, number>()
  for (const o of objects) total.set(base(o), (total.get(base(o)) ?? 0) + 1)
  const seen = new Map<string, number>()
  return new Map(
    objects.map((o) => {
      const name = base(o)
      const at = (seen.get(name) ?? 0) + 1
      seen.set(name, at)
      return [o.id, total.get(name)! > 1 ? `${name} (${at})` : name]
    }),
  )
}

export const BADGE_PADDING = 4
/** 이름 앞 화살표의 길이. 글꼴의 화살표 글자는 꺾쇠처럼 보여 직접 그린다. */
export const BADGE_ARROW = 11
const BADGE_GAP = 4

export const badgeFont = (sheetName: string) => ({
  content: sheetName,
  font: 'suit' as const,
  fontSize: 12,
  bold: true,
  italic: false,
})

/** 표기를 붙일 영역 */
const anchorOf = (object: PlanObject): Box =>
  // 시야의 부채꼴은 넓어서 바라보는 위치에 붙인다.
  object.type === 'sight'
    ? { x: object.x - 8, y: object.y - 8, width: 16, height: 16 }
    : reach(object)

/** 물건 아래 가운데의 표기 자리. 도면 밖이 되면 위에 두고 안으로 민다. */
export function badgeBox(
  object: PlanObject,
  sheetName: string,
  canvas: Size,
): Box {
  const text = textSize(badgeFont(sheetName))
  const width = BADGE_ARROW + text.width + BADGE_PADDING * 3
  const height = text.height + BADGE_PADDING
  const box = anchorOf(object)
  const below = box.y + box.height + BADGE_GAP
  const y =
    below + height <= canvas.height ? below : box.y - BADGE_GAP - height
  const x = box.x + box.width / 2 - width / 2
  return {
    x: Math.max(0, Math.min(x, canvas.width - width)),
    y: Math.max(0, y),
    width,
    height,
  }
}
