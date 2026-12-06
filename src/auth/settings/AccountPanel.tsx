import { useEffect, useState } from 'react'
import { Button } from '../../components/Button'
import {
  type Device,
  errorText,
  fetchSession,
  logout,
  type Plan,
  pb,
} from '../client'
import { DeviceList } from '../DeviceList'
import { RedeemForm } from '../RedeemForm'

/** 서버 시각 문자열의 날짜. 해석할 수 없으면 빈 문자열이다. */
const formatDate = (stamp: string) => {
  const date = new Date(stamp.replace(' ', 'T'))
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString('ko-KR', { dateStyle: 'medium' })
}

const TIER_NAMES = { free: '무료', lifetime: '평생 이용권', monthly: '월 구독' }

/** 내 등급. 월 구독이면 만료 날짜를 함께 보인다. */
function planText({ tier, expires, paid }: Plan) {
  if (tier !== 'monthly') return TIER_NAMES[tier]
  const date = expires ? formatDate(expires) : ''
  return date
    ? `${TIER_NAMES.monthly} (${paid ? `${date}까지` : `${date} 만료됨`})`
    : `${TIER_NAMES.monthly} (만료됨)`
}

const PROVIDER_NAMES: Record<string, string> = { google: '구글' }

/** 이 계정으로 로그인하는 방법들. 연결한 외부 로그인이 없으면 이메일이다. */
async function loginMethods(userId: string) {
  const linked = await pb.collection('users').listExternalAuths(userId)
  const names = linked.map((a) => PROVIDER_NAMES[a.provider] ?? a.provider)
  return names.length ? names.join(', ') : '이메일'
}

/** 계정 및 라이선스: 계정 정보, 이용 등급, 후원 코드, 기기, 로그아웃, 계정 삭제 */
export function AccountPanel() {
  const [devices, setDevices] = useState<Device[]>([])
  const [method, setMethod] = useState('')
  const [plan, setPlan] = useState<Plan | null>(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const user = pb.authStore.record

  useEffect(() => {
    fetchSession().then(
      (session) => {
        setDevices(session.devices)
        setPlan(session.plan)
      },
      (cause) => setError(errorText(cause, '기기 목록을 가져오지 못했습니다.')),
    )
  }, [reload])

  useEffect(() => {
    if (!user) return
    loginMethods(user.id).then(setMethod, () => setMethod('확인할 수 없음'))
  }, [user])

  const signOut = async () => {
    setBusy(true)
    setError('')
    try {
      await logout()
    } catch (cause) {
      setError(errorText(cause, '로그아웃하지 못했습니다.'))
    }
    setBusy(false)
  }

  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-secondary">이메일</dt>
        <dd className="min-w-0 truncate">{user?.email}</dd>
        <dt className="text-secondary">로그인 방식</dt>
        <dd>{method}</dd>
        <dt className="text-secondary">이용 등급</dt>
        <dd>{plan && planText(plan)}</dd>
      </dl>
      <RedeemForm onRedeemed={setPlan} />
      <h4 className="text-secondary">기기</h4>
      <DeviceList
        devices={devices}
        withLogout={false}
        onChange={() => setReload((n) => n + 1)}
      />
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <Button disabled={busy} onClick={() => void signOut()}>
        로그아웃
      </Button>
      <div className="flex flex-col gap-2 border-t border-edge pt-3">
        <Button variant="danger" onClick={() => setDeleting(!deleting)}>
          계정 삭제
        </Button>
        {deleting && (
          <p role="status">
            계정 삭제는 아직 앱에서 할 수 없습니다. 삭제하면 클라우드의 도면도 함께
            지워지므로, 필요한 도면은 먼저 파일로 내려받아 두세요. 삭제를 원하시면
            관리자에게 요청해 주세요.
          </p>
        )}
      </div>
    </div>
  )
}
