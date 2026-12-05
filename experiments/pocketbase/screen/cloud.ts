import PocketBase, { ClientResponseError, type RecordModel } from 'pocketbase'
import {
  DEFAULT_PROJECT_NAME,
  fileName,
  serialize,
} from '../../../src/files'
import type { DocumentSnapshot } from '../../../src/types'

export const pb = new PocketBase(
  import.meta.env.VITE_PB_URL ?? 'http://127.0.0.1:8090',
)
pb.autoCancellation(false)

export interface CloudProject extends RecordModel {
  name: string
  owner: string
  version: number
  document: string
  updated: string
}

const projects = () => pb.collection<CloudProject>('projects')

export const login = (email: string, password: string) =>
  pb.collection('users').authWithPassword(email, password)

export const listProjects = () => projects().getFullList({ sort: '-updated' })

/** 도면을 파일 저장과 같은 JSON으로 올려 새 프로젝트를 만든다. */
export function uploadDocument(doc: DocumentSnapshot) {
  const data = new FormData()
  data.set('name', doc.project.name.slice(0, 200) || DEFAULT_PROJECT_NAME)
  data.set('owner', pb.authStore.record!.id)
  data.set(
    'document',
    new File([serialize(doc)], fileName(doc.project.name, 'json'), {
      type: 'application/json',
    }),
  )
  return projects().create(data)
}

/** 목록에서 고른 프로젝트의 파일 내용. 보호된 파일이라 짧은 토큰을 먼저 받는다. */
export async function downloadText(id: string) {
  const record = await projects().getOne(id)
  const token = await pb.files.getToken()
  const url = pb.files.getURL(record, record.document, { token })
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new Error(`파일 응답 ${response.status}`)
  return response.text()
}

/** 사용자에게 보일 오류 문구 */
export function describe(error: unknown, fallback: string) {
  const status = error instanceof ClientResponseError ? error.status : null
  if (status === 0 || error instanceof TypeError) {
    return '서버에 연결할 수 없습니다.'
  }
  if (status === 401 || status === 403) return '다시 로그인해 주세요.'
  return fallback
}
