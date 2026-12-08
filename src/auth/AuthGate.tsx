import { type ReactNode, useEffect, useState } from 'react'
import { legalTabOf } from '../legal'
import { LegalPage } from '../legal/LegalPage'
import { manualTabOf } from '../manual'
import { ManualPage } from '../manual/ManualPage'
import { ConsentScreen } from './ConsentScreen'
import { DeviceList } from './DeviceList'
import { LoginScreen } from './LoginScreen'
import { OfflineScreen } from './OfflineScreen'
import { ResetPasswordScreen } from './ResetPasswordScreen'
import { clearResetToken, resetTokenOf } from './resetToken'
import { useSession } from './session'
import { Workspace } from './Workspace'

/** 로그인하고 기기를 등록한 상태에서만 편집 화면(children)을 그린다. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { state, online, check } = useSession()
  const offline = !online && <OfflineScreen onRetry={() => void check()} />
  // 메일의 링크(#/reset-password/토큰)로 들어오면 로그인 상태와 상관없이 먼저 보인다.
  const [resetToken, setResetToken] = useState(() => resetTokenOf(location.hash))
  // 사용 설명서(#/manual)도 로그인 없이, 끊긴 상태에서도 열린다.
  const [manual, setManual] = useState(() => manualTabOf(location.hash) !== null)
  // 이용약관과 개인정보처리방침(#/legal/...)도 같다.
  const [legal, setLegal] = useState(() => legalTabOf(location.hash) !== null)
  useEffect(() => {
    const onHash = () => {
      setResetToken(resetTokenOf(location.hash))
      setManual(manualTabOf(location.hash) !== null)
      setLegal(legalTabOf(location.hash) !== null)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  if (manual) return <ManualPage />
  if (legal) return <LegalPage />

  if (resetToken) {
    return (
      <>
        <ResetPasswordScreen
          token={resetToken}
          onDone={() => {
            clearResetToken()
            setResetToken(null)
            void check()
          }}
        />
        {offline}
      </>
    )
  }

  // 편집 중에 끊기면 화면 상태를 잃지 않게 편집 화면 위를 덮는다.
  if (state.status === 'ready' && !state.session.consented) {
    return (
      <>
        <ConsentScreen onDone={() => void check()} />
        {offline}
      </>
    )
  }
  if (state.status === 'ready') {
    return (
      <>
        {/* 계정이 바뀌면 편집 화면을 새로 만든다. */}
        <Workspace key={state.userId} userId={state.userId}>
          {children}
        </Workspace>
        {offline}
      </>
    )
  }
  if (offline) return offline
  if (state.status === 'guest') return <LoginScreen />
  if (state.status === 'limit') {
    return (
      <main className="flex h-full items-center justify-center">
        <div className="flex w-80 flex-col gap-3">
          <h1 className="text-title font-semibold">
            기기는 {state.session.limit}대까지 등록할 수 있습니다.
          </h1>
          <DeviceList
            devices={state.session.devices}
            onChange={() => void check()}
          />
        </div>
      </main>
    )
  }
  return null
}
