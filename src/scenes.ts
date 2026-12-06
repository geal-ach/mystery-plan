/**
 * 시간대(장면). 물건은 하나로 공유하고, 위치·회전·크기·표시 상태만 시간대마다
 * 따로 둔다. 시간대가 둘 이상일 때만 객체에 states가 있고, 그때 states에 없는
 * 시간대에는 그 객체가 없다. 하나 이하면 객체의 값이 그대로 도면이다.
 *
 * 화면과 편집은 지금 시간대의 값을 입힌 목록(sceneView)을 다루고, 고친 목록은
 * applyView가 저장된 객체에 되돌려 넣는다.
 */
import type { PlanObject, Scene, SceneState } from './types'

export const MAX_SCENES = 30
export const MAX_SCENE_NAME = 30

/** 시간대마다 따로 두는 위치·회전·크기. 점으로 그리는 객체는 점이 곧 모양이다. */
export const STATE_KEYS = [
  'x',
  'y',
  'width',
  'height',
  'rotation',
  'points',
  'start',
  'end',
  'anchor',
  'bends',
  'offset',
  'doorWidth',
] as const

/**
 * 종류가 type인 객체에서 시간대마다 두는 값의 이름. 콜아웃의 end는 연결선의
 * 끝 모양이라 모든 시간대가 공유한다.
 */
export const stateKeysOf = (type: unknown) =>
  type === 'callout' ? STATE_KEYS.filter((key) => key !== 'end') : STATE_KEYS

/** 시간대 안에서의 표시 상태. absent는 그 시간대에 없는 것이다. */
export type SceneStatus = 'shown' | 'hidden' | 'absent'

export const sceneName = (number: number) => `시간대 ${number}`

/** 시간대를 만든 적이 없는 도면에 보이는 하나 */
const ONLY: Scene[] = [{ id: '', name: sceneName(1) }]
export const sceneList = (scenes: Scene[]) => (scenes.length ? scenes : ONLY)

/** 지금 보는 시간대. 시간대가 둘 미만이면 null이다. */
export const activeScene = (scenes: Scene[], sceneId: string | null) =>
  scenes.length < 2
    ? null
    : (scenes.find((scene) => scene.id === sceneId) ?? scenes[0]).id

type Data = Record<string, unknown>

/** 객체에서 시간대마다 두는 값만 뽑는다. */
export function stateOf(object: PlanObject): SceneState {
  const data = object as unknown as Data
  const state: Data = {}
  for (const key of stateKeysOf(object.type)) {
    if (data[key] !== undefined) state[key] = data[key]
  }
  if (object.hidden) state.hidden = true
  return state as unknown as SceneState
}

/** 위치·회전·크기·표시와 states를 뺀, 전 시간대 공통인 값 */
export function commonOf(object: object): Data {
  const data: Data = { ...(object as Data) }
  for (const key of stateKeysOf(data.type)) delete data[key]
  delete data.hidden
  delete data.states
  return data
}

/** 공통 값에 한 시간대의 상태를 입힌다. */
function withState(object: PlanObject, state: SceneState): PlanObject {
  const { hidden, ...geometry } = state
  return {
    ...commonOf(object),
    ...geometry,
    // 마커의 숨김은 늘 있는 값이다.
    ...(object.type === 'marker'
      ? { hidden: hidden === true }
      : hidden && { hidden }),
  } as unknown as PlanObject
}

const shown = new WeakMap<PlanObject, Map<string, PlanObject | null>>()

/** 그 시간대에서의 객체. 없는 시간대면 null이다. 같은 입력에는 같은 객체다. */
function viewOf(object: PlanObject, sceneId: string): PlanObject | null {
  let cache = shown.get(object)
  if (!cache) shown.set(object, (cache = new Map()))
  let view = cache.get(sceneId)
  if (view === undefined) {
    const state = object.states?.[sceneId]
    view = state ? withState(object, state) : null
    cache.set(sceneId, view)
  }
  return view
}

const lists = new WeakMap<PlanObject[], Map<string, PlanObject[]>>()

/**
 * 그 시간대에 있는 객체들. sceneId가 null이면 objects 그대로다. 스토어
 * 선택자로 쓸 수 있게, 같은 입력에는 같은 배열을 돌려준다.
 */
export function sceneView(
  objects: PlanObject[],
  sceneId: string | null,
): PlanObject[] {
  if (sceneId === null) return objects
  let cache = lists.get(objects)
  if (!cache) lists.set(objects, (cache = new Map()))
  let view = cache.get(sceneId)
  if (!view) {
    view = objects.flatMap((object) => viewOf(object, sceneId) ?? [])
    cache.set(sceneId, view)
  }
  return view
}

/** 객체를 바꾸는 편집. 같은 편집을 다른 시간대에도 해 볼 때 쓴다. */
export type Replay = (object: PlanObject) => PlanObject | null

/**
 * 한 시간대에서 고친 객체를 저장된 객체에 넣는다. 위치·회전·크기·표시는 그
 * 시간대에만, 나머지는 공통 값에 들어간다. 공통 값이 바뀌면 크기가 따라
 * 바뀔 수 있어(발자국 종류 등), 같은 편집을 다른 시간대에도 해서 맞춘다.
 */
function writeBack(
  stored: PlanObject,
  sceneId: string,
  next: PlanObject,
  replay?: Replay,
): PlanObject {
  const states = { ...stored.states, [sceneId]: stateOf(next) }
  const common = commonOf(next)
  const changed =
    JSON.stringify(common) !== JSON.stringify(commonOf(stored))
  if (changed && replay) {
    for (const [id, state] of Object.entries(states)) {
      if (id === sceneId) continue
      const again = replay(viewOf(stored, id)!)
      if (again) states[id] = { ...stateOf(again), hidden: state.hidden }
    }
  }
  const base = stored as unknown as Data
  const kept: Data = {}
  for (const key of [...stateKeysOf(stored.type), 'hidden']) {
    if (base[key] !== undefined) kept[key] = base[key]
  }
  return { ...common, ...kept, states } as unknown as PlanObject
}

/**
 * sceneView를 고친 목록 next를 저장된 객체에 반영한다. 목록에서 빠진 객체는
 * 모든 시간대에서 지우고, 새 객체는 그 시간대에만 있는 것으로 더한다. 그
 * 시간대에 없는 객체는 자리를 지킨다.
 */
export function applyView(
  objects: PlanObject[],
  sceneId: string | null,
  next: PlanObject[],
  replay?: Replay,
): PlanObject[] {
  if (sceneId === null) return next
  const stored = new Map(objects.map((o) => [o.id, o]))
  const present = new Set(sceneView(objects, sceneId).map((o) => o.id))
  const kept = new Set(next.map((o) => o.id))

  const changed: PlanObject[] = []
  const added: PlanObject[] = []
  for (const object of next) {
    const old = stored.get(object.id)
    if (!old) {
      added.push({ ...object, states: { [sceneId]: stateOf(object) } })
    } else {
      changed.push(
        object === viewOf(old, sceneId)
          ? old
          : writeBack(old, sceneId, object, replay),
      )
    }
  }

  // 있는 객체들은 새 순서대로 자기들이 차지하던 자리에 다시 채운다.
  let at = 0
  const result = objects.flatMap((o) => {
    if (!present.has(o.id)) return [o]
    return kept.has(o.id) ? [changed[at++]] : []
  })
  return [...result, ...added]
}

interface Timeline {
  scenes: Scene[]
  objects: PlanObject[]
}

const unusedName = (scenes: Scene[]) => {
  let number = 1
  while (scenes.some((scene) => scene.name === sceneName(number))) number++
  return sceneName(number)
}

/** from 시간대의 상태를 그대로 옮긴 새 시간대를 끝에 더한다. */
export function addScene(
  { scenes, objects }: Timeline,
  from: string | null,
): Timeline & { id: string } {
  const first = scenes.length
    ? scenes
    : [{ id: crypto.randomUUID(), name: sceneName(1) }]
  const id = crypto.randomUUID()
  return {
    id,
    scenes: [...first, { id, name: unusedName(first) }],
    objects: objects.map((object) => {
      // 시간대가 하나였으면 지금 모습이 두 시간대의 상태가 된다.
      if (from === null) {
        const state = stateOf(object)
        return { ...object, states: { [first[0].id]: state, [id]: state } }
      }
      const state = object.states?.[from]
      return state
        ? { ...object, states: { ...object.states, [id]: state } }
        : object
    }),
  }
}

/** 지우면 어느 시간대에도 남지 않게 되는 객체의 수 */
export const onlyIn = (objects: PlanObject[], sceneId: string) =>
  objects.filter((o) => {
    const ids = Object.keys(o.states ?? {})
    return ids.length === 1 && ids[0] === sceneId
  }).length

/** 지운 자리를 이어받는 시간대: 앞 시간대, 첫 시간대를 지우면 그다음 */
export const neighborOf = (scenes: Scene[], sceneId: string) => {
  const index = scenes.findIndex((scene) => scene.id === sceneId)
  return scenes[index - 1] ?? scenes[index + 1]
}

/**
 * 시간대와 그 시간대의 상태를 지운다. 객체는 남기며, 그 시간대에만 있던
 * 객체는 이웃 시간대에 숨김으로 옮긴다. 하나만 남으면 그 시간대의 모습이 곧
 * 도면이 된다. 둘 미만이면 null이다.
 */
export function removeScene(
  { scenes, objects }: Timeline,
  sceneId: string,
): Timeline | null {
  if (scenes.length < 2 || !scenes.some((s) => s.id === sceneId)) return null
  const neighbor = neighborOf(scenes, sceneId).id
  const rest = scenes.filter((scene) => scene.id !== sceneId)
  const next = objects.map((object) => {
    const { [sceneId]: removed, ...states } = object.states ?? {}
    if (!removed) return object
    if (!Object.keys(states).length) {
      states[neighbor] = { ...removed, hidden: true }
    }
    return { ...object, states }
  })
  return {
    scenes: rest,
    objects:
      rest.length > 1
        ? next
        : next.map((object) => viewOf(object, rest[0].id)!),
  }
}

/** 이름을 바꾼다. 비우거나 같은 이름이면 null이다. */
export function renameScene(
  scenes: Scene[],
  sceneId: string,
  name: string,
): Scene[] | null {
  const next = name.trim().slice(0, MAX_SCENE_NAME)
  const target = sceneList(scenes).find((scene) => scene.id === sceneId)
  if (!target || !next || next === target.name) return null
  // 만든 적 없는 시간대에 이름을 주면 그때 만든다.
  if (!scenes.length) return [{ id: crypto.randomUUID(), name: next }]
  return scenes.map((s) => (s === target ? { ...s, name: next } : s))
}

/** 순서를 한 칸 옮긴다. 더 갈 수 없으면 null이다. */
export function moveScene(
  scenes: Scene[],
  sceneId: string,
  by: -1 | 1,
): Scene[] | null {
  const from = scenes.findIndex((scene) => scene.id === sceneId)
  const to = from + by
  if (from < 0 || to < 0 || to >= scenes.length) return null
  const next = [...scenes]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

export const statusOf = (object: PlanObject): SceneStatus =>
  object.hidden ? 'hidden' : 'shown'

export const isEverywhere = (object: PlanObject, scenes: Scene[]) =>
  scenes.every((scene) => object.states?.[scene.id])

/** 이 시간대에서만 존재하지 않게 할 수 있는지. 다른 시간대에는 있어야 한다. */
export const canBeAbsent = (object: PlanObject, sceneId: string) =>
  Object.keys(object.states ?? {}).some((id) => id !== sceneId)

/** 고른 객체의 이 시간대 표시 상태를 바꾼다. 바뀐 것이 없으면 null이다. */
export function setStatus(
  objects: PlanObject[],
  ids: string[],
  sceneId: string,
  status: SceneStatus,
): PlanObject[] | null {
  let changed = false
  const next = objects.map((object) => {
    const state = object.states?.[sceneId]
    if (!state || !ids.includes(object.id)) return object
    const states = { ...object.states }
    if (status === 'absent') {
      if (!canBeAbsent(object, sceneId)) return object
      delete states[sceneId]
    } else {
      const hidden = status === 'hidden' ? true : undefined
      if (state.hidden === hidden) return object
      states[sceneId] = { ...state, hidden }
    }
    changed = true
    return { ...object, states }
  })
  return changed ? next : null
}

/**
 * 고른 객체를 모든 시간대에 있게 하거나(없던 시간대에는 지금 상태를 옮긴다),
 * 지금 시간대에만 남긴다. 바뀐 것이 없으면 null이다.
 */
export function setEverywhere(
  objects: PlanObject[],
  ids: string[],
  scenes: Scene[],
  sceneId: string,
  everywhere: boolean,
): PlanObject[] | null {
  let changed = false
  const next = objects.map((object) => {
    const state = object.states?.[sceneId]
    if (!state || !ids.includes(object.id)) return object
    const states = everywhere
      ? Object.fromEntries(
          scenes.map(({ id }) => [id, object.states![id] ?? state]),
        )
      : { [sceneId]: state }
    const count = (s: object) => Object.keys(s).length
    if (count(states) === count(object.states!)) return object
    changed = true
    return { ...object, states }
  })
  return changed ? next : null
}
