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

export type Tier = 'free' | 'lifetime' | 'monthly'

/** 이용 등급. paid(유료 이용권이 유효한지)는 서버가 지금 시각으로 판정한 값이다. */
export interface Plan {
  tier: Tier
  /** 월 구독의 만료 시각(서버 기준 문자열). 월 구독이 아니면 null */
  expires: string | null
  paid: boolean
  /** 무료 계정이 클라우드에 새로 저장할 수 있는 도면의 수 */
  freeLimit: number
}

export interface Session {
  registered: boolean
  /** 지금 판의 이용약관과 개인정보처리방침에 동의했는지 */
  consented: boolean
  plan: Plan
  limit: number
  devices: Device[]
}

export const fetchSession = () =>
  pb.send<Session>('/api/app/session', { method: 'POST' })

/** 이용약관과 개인정보처리방침에 동의한다. 서버에 기록이 남는다. */
export const agreeTerms = () =>
  pb.send('/api/app/consent', { method: 'POST', body: { agree: true } })

/** 계정을 서버에서 지운다. 이메일 계정은 password, 외부 로그인 계정은 confirm(확인 문구)을 보낸다. */
export async function deleteAccount(proof: { password?: string; confirm?: string }) {
  try {
    await pb.send('/api/app/delete-account', { method: 'POST', body: proof })
  } catch (error) {
    const reason = error instanceof ClientResponseError ? error.response.reason : null
    throw new Error(
      reason === 'password'
        ? '비밀번호가 맞지 않습니다.'
        : reason === 'confirm'
          ? '확인 문구가 맞지 않습니다.'
          : errorText(error, '계정을 삭제하지 못했습니다.'),
      { cause: error },
    )
  }
  pb.authStore.clear()
}

/** 삭제할 때 입력하게 하는 확인 문구(외부 로그인 계정) */
export const DELETE_PHRASE = '계정 삭제'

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

const REDEEM_REASONS: Record<string, string> = {
  empty: '코드를 입력해 주세요.',
  unknown: '없는 코드입니다.',
  used: '이미 사용된 코드입니다.',
  already: '이미 평생 이용권 계정입니다.',
}

/** 후원 코드를 등록한다. 올라간 등급을 돌려주고, 거절되면 이유를 담아 던진다. */
export async function redeemCode(code: string): Promise<Plan> {
  try {
    const result = await pb.send<{ plan: Plan }>('/api/app/redeem', {
      method: 'POST',
      body: { code },
    })
    return result.plan
  } catch (error) {
    const reason = error instanceof ClientResponseError ? error.response.reason : null
    throw new Error(
      REDEEM_REASONS[String(reason)] ??
        errorText(error, '코드를 등록하지 못했습니다.'),
      { cause: error },
    )
  }
}

export function errorText(error: unknown, fallback: string) {
  const status = statusOf(error)
  if (status === 0) return '서버에 연결할 수 없습니다.'
  if (status === 429) return '요청이 너무 많습니다. 잠시 뒤에 다시 시도해 주세요.'
  return fallback
}
