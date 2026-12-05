import { useCallback, useEffect, useState } from 'react'
import { fetchSession, pb, type Session, statusOf } from './client'

/** 서버 연결과 세션(다른 기기에서 해제했는지)을 다시 확인하는 간격 */
const CHECK_INTERVAL = 20_000
/** 토큰이 이 시간보다 오래되면 새로 받는다. 유효 기간은 5일이다. */
const REFRESH_AGE = 24 * 60 * 60

function tokenIsOld() {
  try {
    const { exp } = JSON.parse(atob(pb.authStore.token.split('.')[1]))
    return exp - Date.now() / 1000 < 5 * 24 * 60 * 60 - REFRESH_AGE
  } catch {
    return false
  }
}

export type State =
  | { status: 'checking' }
  | { status: 'guest' }
  /** 로그인했지만 기기 자리가 없다. */
  | { status: 'limit'; session: Session }
  | { status: 'ready'; session: Session; userId: string }

export function useSession() {
  const [state, setState] = useState<State>({ status: 'checking' })
  const [online, setOnline] = useState(true)

  const check = useCallback(async () => {
    if (!navigator.onLine) return setOnline(false)
    try {
      if (!pb.authStore.isValid) {
        await pb.health.check()
        if (pb.authStore.token) pb.authStore.clear()
        setState({ status: 'guest' })
      } else {
        if (tokenIsOld()) await pb.collection('users').authRefresh()
        const userId = pb.authStore.record!.id
        const session = await fetchSession()
        // 묻는 동안 계정이 바뀌었으면 버린다. 바뀐 계정으로 다시 확인한다.
        if (pb.authStore.record?.id !== userId) return
        setState(
          session.registered
            ? { status: 'ready', session, userId }
            : { status: 'limit', session },
        )
      }
      setOnline(true)
    } catch (error) {
      const status = statusOf(error)
      if (status === 401 || status === 403 || status === 404) {
        pb.authStore.clear()
        setOnline(true)
        setState({ status: 'guest' })
      } else if (status !== 429) {
        setOnline(false)
      }
    }
  }, [])

  useEffect(() => {
    const run = () => void check()
    const offline = () => setOnline(false)
    const first = setTimeout(run)
    const timer = setInterval(run, CHECK_INTERVAL)
    window.addEventListener('online', run)
    window.addEventListener('offline', offline)
    window.addEventListener('focus', run)
    // 로그인·로그아웃(다른 탭 포함)하면 바로 다시 본다. 토큰 갱신은 지나친다.
    let user = pb.authStore.record?.id
    const unsubscribe = pb.authStore.onChange(() => {
      const next = pb.authStore.record?.id
      if (next === user) return
      user = next
      // 다른 계정의 편집 화면이 남지 않게 바로 내린다.
      setState({ status: 'checking' })
      setTimeout(run)
    })
    return () => {
      clearTimeout(first)
      clearInterval(timer)
      window.removeEventListener('online', run)
      window.removeEventListener('offline', offline)
      window.removeEventListener('focus', run)
      unsubscribe()
    }
  }, [check])

  return { state, online, check }
}
