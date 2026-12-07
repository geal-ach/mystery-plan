/**
 * 시트. 프로젝트 하나에 도면 여러 장을 두며, 시트마다 객체와 시간대가 따로다.
 * 시트·객체·시간대는 이름과 상관없는 id로 가리킨다.
 */
import { regroup } from './groups'
import type { Sheet } from './types'

export const MAX_SHEETS = 50
export const MAX_SHEET_NAME = 40

export const sheetName = (number: number) => `시트 ${number}`

export const createSheet = (name: string): Sheet => ({
  id: crypto.randomUUID(),
  name,
  objects: [],
  scenes: [],
})

export const unusedSheetName = (sheets: Sheet[]) => {
  let number = 1
  while (sheets.some((sheet) => sheet.name === sheetName(number))) number++
  return sheetName(number)
}

/** 모든 시트의 객체 수 */
export const countObjects = (sheets: Sheet[]) =>
  sheets.reduce((sum, sheet) => sum + sheet.objects.length, 0)

/**
 * 객체·시간대·시간대별 상태를 모두 옮긴 새 시트. id를 모두 새로 만들어 원본과
 * 얽히지 않는다. sceneIds는 원본 시간대 id에서 새 id를 찾는다.
 */
export function copySheet(sheet: Sheet) {
  const sceneIds = new Map(
    sheet.scenes.map((scene) => [scene.id, crypto.randomUUID() as string]),
  )
  const copy: Sheet = {
    id: crypto.randomUUID(),
    name: `${sheet.name} 복사본`.slice(0, MAX_SHEET_NAME),
    scenes: sheet.scenes.map((scene) => ({
      ...scene,
      id: sceneIds.get(scene.id)!,
    })),
    objects: regroup(
      sheet.objects.map((object) => ({
        ...object,
        id: crypto.randomUUID(),
        ...(object.states && {
          states: Object.fromEntries(
            Object.entries(object.states).map(([id, state]) => [
              sceneIds.get(id)!,
              state,
            ]),
          ),
        }),
      })),
    ),
  }
  return { copy, sceneIds }
}

/** 이름을 바꾼다. 비우거나 같은 이름이면 null이다. */
export function renameSheet(
  sheets: Sheet[],
  id: string,
  name: string,
): Sheet[] | null {
  const next = name.trim().slice(0, MAX_SHEET_NAME)
  const target = sheets.find((sheet) => sheet.id === id)
  if (!target || !next || next === target.name) return null
  return sheets.map((s) => (s === target ? { ...s, name: next } : s))
}

/** 순서를 한 칸 옮긴다. 더 갈 수 없으면 null이다. */
export function moveSheet(
  sheets: Sheet[],
  id: string,
  by: -1 | 1,
): Sheet[] | null {
  const from = sheets.findIndex((sheet) => sheet.id === id)
  const to = from + by
  if (from < 0 || to < 0 || to >= sheets.length) return null
  const next = [...sheets]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

/**
 * id인 시트가 없어질 때 대신 볼 시트. before에서의 자리 바로 앞이고, 첫
 * 시트였으면 남은 첫 시트다.
 */
export function sheetAfter(before: Sheet[], after: Sheet[], id: string) {
  const index = before.findIndex((sheet) => sheet.id === id)
  const at = Math.min(Math.max(index - 1, 0), after.length - 1)
  return after[at].id
}
