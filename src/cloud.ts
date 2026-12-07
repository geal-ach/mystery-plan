/**
 * 서버(projects 컬렉션)에 도면을 올리고 받는다. 도면 본문은 JSON 파일이고, 이름과
 * 저장 시각은 기록에 남는다. 서버는 기록마다 version을 두어, 고치는 요청이 자기가
 * 받아 본 번호(baseVersion)를 함께 보내야만 받아 준다.
 *
 * 어느 쪽이 실패해도 지금 도면(스토어)은 건드리지 않는다. 호출하는 쪽이 결과를
 * 보고 정한다.
 */
import { ClientResponseError, type RecordModel } from 'pocketbase'
import { errorText, fetchSession, pb, statusOf } from './auth/client'
import { parseDocument, serialize } from './files'
import { settle } from './focus'
import { useEditorStore } from './store'
import type { CloudLink, DocumentSnapshot } from './types'

const COLLECTION = 'projects'
/** 충돌로 따로 올린 도면의 이름 뒤에 붙는 말 */
export const COPY_SUFFIX = ' (충돌 사본)'
/** 서버가 받는 도면 파일의 크기 상한 */
const MAX_BYTES = 20 * 1024 * 1024
export const PAGE_SIZE = 30
/** 서버의 무료 저장 한도. 서버에 닿지 못해 값을 못 받을 때만 쓴다. */
const FREE_LIMIT = 2

/** 목록에 보이는 서버의 도면 */
export interface CloudEntry {
  id: string
  name: string
  /** 마지막으로 저장한 시각(서버 기준 ISO 문자열) */
  updated: string
  version: number
}

const entryOf = (r: Record<string, unknown>): CloudEntry => ({
  id: String(r.id),
  name: String(r.name),
  updated: String(r.updated),
  version: Number(r.version),
})

/** 위쪽 바에 보일 짧은 시각. 오늘이면 시각만 보인다. */
export const formatShort = (updated: string) => {
  const date = new Date(updated.replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return updated
  const today = date.toDateString() === new Date().toDateString()
  return date.toLocaleString(
    'ko-KR',
    today
      ? { hour: 'numeric', minute: '2-digit' }
      : { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' },
  )
}

/** 서버 시각 문자열을 화면에 보일 모양으로 */
export const formatTime = (updated: string) => {
  const date = new Date(updated.replace(' ', 'T'))
  return Number.isNaN(date.getTime())
    ? updated
    : date.toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })
}

/** 연결이 끊긴 것(서버 응답이 없거나 파일을 받다 끊김)은 따로 알린다. */
export function failureText(error: unknown, fallback: string) {
  if (error instanceof TypeError) return '서버에 연결할 수 없습니다.'
  return errorText(error, fallback)
}

/** 내 도면 목록. 최근에 저장한 것부터다. */
export async function listCloud(page: number) {
  const result = await pb
    .collection(COLLECTION)
    .getList(page, PAGE_SIZE, {
      sort: '-updated',
      fields: 'id,name,updated,version',
    })
  return {
    items: result.items.map(entryOf),
    more: page < result.totalPages,
  }
}

/**
 * 서버의 도면을 지운다. 이미 없으면 지운 것으로 본다. 지금 도면이 그 항목과
 * 이어져 있으면 연결을 끊는다. 실패하면 오류 문구를, 성공하면 null을 돌려준다.
 */
export async function deleteFromCloud(id: string): Promise<string | null> {
  try {
    await pb.collection(COLLECTION).delete(id)
  } catch (error) {
    if (statusOf(error) !== 404) {
      return failureText(error, '도면을 지우지 못했습니다.')
    }
  }
  const state = useEditorStore.getState()
  if (state.cloud?.id === id) state.markCloudSaved(null, state.epoch)
  return null
}

export type LoadResult =
  | { status: 'ok'; doc: DocumentSnapshot; link: CloudLink }
  | { status: 'error'; message: string }

/** 서버의 도면을 내려받아 읽는다. */
export async function loadFromCloud(id: string): Promise<LoadResult> {
  try {
    const record = await pb.collection(COLLECTION).getOne(id)
    // 본문은 소유자의 짧은 파일 토큰이 있어야 받을 수 있다.
    const token = await pb.files.getToken()
    const response = await fetch(
      pb.files.getURL(record, String(record.document), { token }),
    )
    if (!response.ok) {
      throw new ClientResponseError({ status: response.status, response: {} })
    }
    let reason = ''
    const doc = parseDocument(await response.text(), (found) => (reason = found))
    if (!doc) {
      return {
        status: 'error',
        message: `서버의 도면을 읽을 수 없습니다.${reason ? `\n${reason}` : ''}`,
      }
    }
    return {
      status: 'ok',
      doc,
      link: {
        id,
        version: Number(record.version),
        updated: String(record.updated),
      },
    }
  } catch (error) {
    return {
      status: 'error',
      message: failureText(error, '도면을 내려받지 못했습니다.'),
    }
  }
}

/** 충돌 확인 창에서 고를 수 있는 것 */
export type Choice = 'overwrite' | 'copy' | 'cancel'
export interface Option {
  value: Exclude<Choice, 'cancel'>
  label: string
}
export type Asker = (message: string, options: Option[]) => Promise<Choice>

/** 확인 창을 그리는 쪽이 등록한다. 없으면 브라우저 확인 창으로 첫 선택지만 묻는다. */
let asker: Asker = async (message, options) =>
  window.confirm(message) ? options[0].value : 'cancel'

/** 확인 창을 등록한다. 돌려주는 함수를 부르면 등록을 푼다. */
export function registerAsker(next: Asker) {
  const before = asker
  asker = next
  return () => {
    if (asker === next) asker = before
  }
}

export type SaveResult =
  | {
      status: 'saved'
      doc: DocumentSnapshot
      link: CloudLink
      /** 원래 항목은 두고 이름을 바꿔 새 항목으로 올렸다. */
      copy?: boolean
    }
  /** 확인 창에서 그만뒀다. */
  | { status: 'cancelled' }
  | { status: 'error'; message: string }

/** 서버의 기록이 link보다 새것인지. 서버에 닿지 못하거나 기록이 없으면 null이다. */
export async function checkNewer(link: CloudLink) {
  try {
    const record = await pb
      .collection(COLLECTION)
      .getOne(link.id, { fields: 'id,name,updated,version' })
    return {
      newer: Number(record.version) > link.version,
      name: String(record.name),
      updated: String(record.updated),
    }
  } catch {
    return null
  }
}

const copyName = (name: string) =>
  (name.endsWith(COPY_SUFFIX) ? name : name + COPY_SUFFIX).slice(-200)

/** 도면 하나를 올릴 폼. 파일 이름과 형식은 서버가 정한 대로다. */
function formOf(doc: DocumentSnapshot, extra: Record<string, string> = {}) {
  const form = new FormData()
  form.append('name', doc.project.name)
  form.append(
    'document',
    new File([serialize(doc)], 'document.json', { type: 'application/json' }),
  )
  for (const [key, value] of Object.entries(extra)) form.append(key, value)
  return form
}

/**
 * doc을 서버에 올린다. link가 있으면 그 기록을 새 내용으로 덮는다. 서버의 번호가
 * link보다 높으면(마지막으로 연 뒤에 다른 곳에서 저장했으면) 덮기 전에 덮어쓸지,
 * 이름에 (충돌 사본)을 붙여 새 항목으로 올릴지 묻는다. 사본으로 올리면 원래 항목은
 * 그대로다. 기록이 지워졌으면 새 항목으로 올릴지 묻는다. 서버에 닿지 못하면
 * 충돌을 가릴 수 없으므로 올리지 않고 오류로 돌려준다.
 */
export async function saveToCloud(
  doc: DocumentSnapshot,
  link: CloudLink | null,
  ask: Asker = (message, options) => asker(message, options),
): Promise<SaveResult> {
  if (new Blob([serialize(doc)]).size > MAX_BYTES) {
    return { status: 'error', message: '도면이 너무 커서 서버에 올릴 수 없습니다.' }
  }
  const records = pb.collection(COLLECTION)
  const owner = () => ({ owner: pb.authStore.record!.id })
  const linkOf = (record: RecordModel) => ({
    id: record.id,
    version: Number(record.version),
    updated: String(record.updated),
  })

  try {
    let base: number | null = null
    if (link) {
      let current
      try {
        current = await records.getOne(link.id, {
          fields: 'id,name,updated,version',
        })
      } catch (error) {
        if (statusOf(error) !== 404) throw error
      }
      if (!current) {
        const choice = await ask('서버에서 지워진 도면입니다.', [
          { value: 'overwrite', label: '새 항목으로 저장' },
        ])
        if (choice === 'cancel') return { status: 'cancelled' }
      } else {
        if (Number(current.version) > link.version) {
          const choice = await ask(
            `서버의 도면이 마지막으로 연 뒤에 다른 곳에서 저장되었습니다(${formatTime(String(current.updated))}).`,
            [
              { value: 'overwrite', label: '덮어쓰기' },
              { value: 'copy', label: '사본으로 저장' },
            ],
          )
          if (choice === 'cancel') return { status: 'cancelled' }
          if (choice === 'copy') {
            const named: DocumentSnapshot = {
              ...doc,
              project: { ...doc.project, name: copyName(doc.project.name) },
            }
            const record = await records.create(formOf(named, owner()))
            return { status: 'saved', doc: named, link: linkOf(record), copy: true }
          }
        }
        base = Number(current.version)
      }
    }
    const record =
      link && base !== null
        ? await records.update(
            link.id,
            formOf(doc, { baseVersion: String(base) }),
          )
        : await records.create(formOf(doc, owner()))
    return { status: 'saved', doc, link: linkOf(record) }
  } catch (error) {
    // 무료 계정이 한도를 채운 채 새 도면을 올리면 서버가 거절한다.
    if (statusOf(error) === 403) {
      const limit = await fetchSession().then(
        (session) => session.plan.freeLimit,
        () => FREE_LIMIT,
      )
      return {
        status: 'error',
        message: `무료 계정은 도면을 ${limit}개까지 저장할 수 있습니다.`,
      }
    }
    // 확인한 뒤 저장하는 사이에 다른 저장이 끼어들면 서버가 거절한다.
    if (statusOf(error) === 409) {
      return {
        status: 'error',
        message: '그사이 다른 곳에서 먼저 저장했습니다. 다시 저장해 주세요.',
      }
    }
    return {
      status: 'error',
      message: failureText(error, '서버에 저장하지 못했습니다.'),
    }
  }
}

/**
 * 지금 도면을 서버에 올리고, 올렸으면 저장한 것으로 적는다. 사본으로 올렸으면 지금
 * 도면도 사본의 이름과 이어져, 다음 저장은 사본을 고친다.
 */
export async function saveCurrentToCloud(): Promise<SaveResult> {
  // 입력 중이던 값을 먼저 도면에 넣는다.
  settle()
  const state = useEditorStore.getState()
  const doc: DocumentSnapshot = {
    project: state.project,
    sheets: state.sheets,
    links: state.links,
  }
  const result = await saveToCloud(doc, state.cloud)
  if (result.status !== 'saved') return result

  const now = useEditorStore.getState()
  // 올리는 사이 다른 도면으로 바뀌었으면 아무것도 적지 않는다.
  if (now.epoch !== state.epoch) return result
  if (!result.copy) {
    now.markCloudSaved(result.link, state.epoch, result.doc)
    return result
  }
  const unchanged =
    now.project === doc.project &&
    now.sheets === doc.sheets &&
    now.links === doc.links
  now.renameProject(result.doc.project.name)
  const after = useEditorStore.getState()
  // 올리는 사이 고친 곳이 있으면 그것은 아직 저장되지 않았다.
  after.markCloudSaved(
    result.link,
    state.epoch,
    unchanged
      ? { project: after.project, sheets: after.sheets, links: after.links }
      : undefined,
  )
  return result
}
