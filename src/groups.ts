/**
 * 물건 묶음. 같은 groupId를 가진 물건은 함께 고르고 함께 움직인다. 시간대와
 * 상관없는 공통 값이고, 묶음 안에 묶음은 만들지 않는다. 묶음이 없으면 저장하지 않는다.
 */
import type { PlanObject } from './types'

export const newGroupId = () => crypto.randomUUID() as string

/** ids와 같은 묶음에 있는 물건까지 더한 id. ids의 순서를 앞에 둔다. */
export function withGroupMates(objects: PlanObject[], ids: string[]) {
  const picked = new Set(ids)
  const groups = new Set<string>()
  for (const o of objects) {
    if (picked.has(o.id) && o.groupId) groups.add(o.groupId)
  }
  if (!groups.size) return ids
  const mates = objects
    .filter((o) => o.groupId && groups.has(o.groupId) && !picked.has(o.id))
    .map((o) => o.id)
  return mates.length ? [...ids, ...mates] : ids
}

/** 하나만 남은 묶음을 푼다. 바뀐 것이 없으면 같은 배열이다. */
export function pruneGroups(objects: PlanObject[]): PlanObject[] {
  const count = new Map<string, number>()
  for (const o of objects) {
    if (o.groupId) count.set(o.groupId, (count.get(o.groupId) ?? 0) + 1)
  }
  if (![...count.values()].some((n) => n < 2)) return objects
  return objects.map((o) =>
    o.groupId && count.get(o.groupId)! < 2 ? withoutGroup(o) : o,
  )
}

function withoutGroup(object: PlanObject): PlanObject {
  const { groupId, ...rest } = object
  void groupId
  return rest as PlanObject
}

/** 고른 물건이 하나의 묶음 전체이거나 아직 묶을 수 없는 한 개인지 */
export function isOneGroup(objects: PlanObject[]) {
  const [first] = objects
  return Boolean(first?.groupId) && objects.every((o) => o.groupId === first.groupId)
}

/**
 * ids를 새 묶음 하나로 묶는다. 고른 물건이 속해 있던 묶음은 풀린다. 둘보다 적게
 * 골랐거나 이미 그 묶음 하나뿐이면 null이다. objects는 모든 시간대의 저장된 물건이다.
 */
export function groupObjects(
  objects: PlanObject[],
  ids: string[],
): PlanObject[] | null {
  const picked = objects.filter((o) => ids.includes(o.id))
  if (picked.length < 2 || isOneGroup(picked)) return null
  const old = new Set(picked.flatMap((o) => (o.groupId ? [o.groupId] : [])))
  const groupId = newGroupId()
  return pruneGroups(
    objects.map((o) =>
      ids.includes(o.id)
        ? { ...o, groupId }
        : o.groupId && old.has(o.groupId)
          ? withoutGroup(o)
          : o,
    ),
  )
}

/** 고른 물건이 속한 묶음을 푼다. 풀 것이 없으면 null이다. */
export function ungroupObjects(
  objects: PlanObject[],
  ids: string[],
): PlanObject[] | null {
  const groups = new Set(
    objects.flatMap((o) => (ids.includes(o.id) && o.groupId ? [o.groupId] : [])),
  )
  if (!groups.size) return null
  return objects.map((o) =>
    o.groupId && groups.has(o.groupId) ? withoutGroup(o) : o,
  )
}

/** 묶음마다 새 id를 매긴 복사본의 groupId. 같은 묶음은 같은 새 id를 받는다. */
export function regroup(objects: PlanObject[]): PlanObject[] {
  const ids = new Map<string, string>()
  return objects.map((o) => {
    if (!o.groupId) return o
    let id = ids.get(o.groupId)
    if (!id) ids.set(o.groupId, (id = newGroupId()))
    return { ...o, groupId: id }
  })
}
