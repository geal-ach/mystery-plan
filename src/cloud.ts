/**
 * 서버(projects 컬렉션)에 도면을 올리고 받는다. 도면 본문은 JSON 파일이고, 이름과
 * 저장 시각은 기록에 남는다. 서버는 기록마다 version을 두어, 고치는 요청이 자기가
 * 받아 본 번호(baseVersion)를 함께 보내야만 받아 준다.
 *
 * 어느 쪽이 실패해도 지금 도면(스토어)은 건드리지 않는다. 호출하는 쪽이 결과를
 * 보고 정한다.
 */
import { ClientResponseError } from 'pocketbase'
import { errorText, pb, statusOf } from './auth/client'
import { parseDocument, serialize } from './files'
import { settle } from './focus'
import { useEditorStore } from './store'
import type { CloudLink, DocumentSnapshot } from './types'

const COLLECTION = 'projects'
/** 서버가 받는 도면 파일의 크기 상한 */
const MAX_BYTES = 20 * 1024 * 1024
export const PAGE_SIZE = 30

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
    return { status: 'ok', doc, link: { id, version: Number(record.version) } }
  } catch (error) {
    return {
      status: 'error',
      message: failureText(error, '도면을 내려받지 못했습니다.'),
    }
  }
}

export type SaveResult =
  | { status: 'saved'; doc: DocumentSnapshot; link: CloudLink }
  /** 덮어쓰기 확인에서 그만뒀다. */
  | { status: 'cancelled' }
  | { status: 'error'; message: string }

/**
 * doc을 서버에 올린다. link가 있으면 그 기록을 새 내용으로 덮는데, 서버의 번호가
 * link보다 높으면(마지막으로 연 뒤에 다른 곳에서 저장했으면) 덮기 전에 confirm으로
 * 묻는다. 기록이 지워졌으면 새 항목으로 올릴지 묻는다.
 */
export async function saveToCloud(
  doc: DocumentSnapshot,
  link: CloudLink | null,
  serialized: string,
  confirm: (message: string) => boolean = (m) => window.confirm(m),
): Promise<SaveResult> {
  const file = new File([serialized], 'document.json', {
    type: 'application/json',
  })
  if (file.size > MAX_BYTES) {
    return { status: 'error', message: '도면이 너무 커서 서버에 올릴 수 없습니다.' }
  }
  const form = new FormData()
  form.append('name', doc.project.name)
  form.append('document', file)
  const records = pb.collection(COLLECTION)

  try {
    let record
    let target = link
    if (target) {
      try {
        const current = await records.getOne(target.id, {
          fields: 'id,name,updated,version',
        })
        const newer = Number(current.version) > target.version
        if (
          newer &&
          !confirm(
            `서버의 도면이 마지막으로 연 뒤에 바뀌었습니다(${formatTime(String(current.updated))} 저장). 덮어쓸까요?`,
          )
        ) {
          return { status: 'cancelled' }
        }
        form.append('baseVersion', String(current.version))
        record = await records.update(target.id, form)
      } catch (error) {
        if (statusOf(error) !== 404) throw error
        // 읽을 때와 고칠 때 모두 기록이 없으면 지워진 것이다.
        if (!confirm('서버에서 지워진 도면입니다. 새 항목으로 저장할까요?')) {
          return { status: 'cancelled' }
        }
        target = null
        form.delete('baseVersion')
      }
    }
    if (!target) {
      form.append('owner', pb.authStore.record!.id)
      record = await records.create(form)
    }
    return {
      status: 'saved',
      doc,
      link: { id: record!.id, version: Number(record!.version) },
    }
  } catch (error) {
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

/** 지금 도면을 서버에 올리고, 올렸으면 저장한 것으로 적는다. */
export async function saveCurrentToCloud(): Promise<SaveResult> {
  // 입력 중이던 값을 먼저 도면에 넣는다.
  settle()
  const state = useEditorStore.getState()
  const doc: DocumentSnapshot = {
    project: state.project,
    sheets: state.sheets,
    links: state.links,
  }
  const result = await saveToCloud(doc, state.cloud, serialize(doc))
  if (result.status === 'saved') {
    useEditorStore
      .getState()
      .markCloudSaved(result.doc, result.link, state.epoch)
  }
  return result
}
