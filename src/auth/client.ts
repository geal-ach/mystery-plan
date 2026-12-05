import PocketBase, { ClientResponseError } from 'pocketbase'

export const pb = new PocketBase(
  import.meta.env.VITE_PB_URL ?? 'http://127.0.0.1:8090',
)
pb.autoCancellation(false)

const DEVICE_KEY = 'mystery-plan:device'

/** 이 브라우저의 기기 식별값. 로그아웃해도 남는다. */
function deviceId() {
  let id = localStorage.getItem(DEVICE_KEY)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(DEVICE_KEY, id)
  }
  return id
}

/** 기기 목록에 보일 이름. 헤더에 싣기 때문에 영문만 쓴다. */
function deviceName() {
  const agent = navigator.userAgent
  const browser =
    [
      ['Edg/', 'Edge'],
      ['Firefox/', 'Firefox'],
      ['Chrome/', 'Chrome'],
      ['Safari/', 'Safari'],
    ].find(([mark]) => agent.includes(mark))?.[1] ?? 'Browser'
  const system =
    ['Windows', 'Android', 'iPhone', 'iPad', 'Mac', 'Linux'].find((name) =>
      agent.includes(name),
    ) ?? ''
  return system ? `${browser}, ${system}` : browser
}

pb.beforeSend = (url, options) => {
  options.headers = {
    ...options.headers,
    'X-Device-Id': deviceId(),
    'X-Device-Name': deviceName(),
  }
  return { url, options }
}

export interface Device {
  id: string
  name: string
  updated: string
  current: boolean
}

export interface Session {
  registered: boolean
  limit: number
  devices: Device[]
}

export const fetchSession = () =>
  pb.send<Session>('/api/app/session', { method: 'POST' })

export const removeDevice = (id: string) =>
  pb.send(`/api/app/devices/${id}`, { method: 'DELETE' })

export const statusOf = (error: unknown) =>
  error instanceof ClientResponseError ? error.status : null

/** 서버에서 이 기기의 토큰을 무효로 한 뒤에 지운다. 실패하면 로그인 상태로 남는다. */
export async function logout() {
  try {
    await pb.send('/api/app/logout', { method: 'POST' })
  } catch (error) {
    // 이미 무효인 세션이면 지우기만 하면 된다.
    if (statusOf(error) !== 401) throw error
  }
  pb.authStore.clear()
}

export function errorText(error: unknown, fallback: string) {
  const status = statusOf(error)
  if (status === 0) return '서버에 연결할 수 없습니다.'
  if (status === 429) return '요청이 너무 많습니다. 잠시 뒤에 다시 시도해 주세요.'
  return fallback
}
