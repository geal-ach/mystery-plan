import type { ReactNode } from 'react'
import { DeviceList } from './DeviceList'
import { LoginScreen } from './LoginScreen'
import { OfflineScreen } from './OfflineScreen'
import { useSession } from './session'
import { Workspace } from './Workspace'

/** 로그인하고 기기를 등록한 상태에서만 편집 화면(children)을 그린다. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { state, online, check } = useSession()
  const offline = !online && <OfflineScreen onRetry={() => void check()} />

  // 편집 중에 끊기면 화면 상태를 잃지 않게 편집 화면 위를 덮는다.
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
