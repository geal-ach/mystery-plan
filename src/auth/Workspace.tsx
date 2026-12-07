import { type ReactNode, useLayoutEffect, useState } from 'react'
import { openAutosave } from '../autosave'
import { HomeScreen } from '../components/HomeScreen'
import { trackScreenHistory, useScreen } from '../screen'

/** 이 계정의 보관본을 불러온 뒤 홈 화면으로 시작하고, 고르면 편집 화면(children)을 그린다. */
export function Workspace({
  userId,
  children,
}: {
  userId: string
  children: ReactNode
}) {
  const [opened, setOpened] = useState(false)
  const screen = useScreen((s) => s.screen)

  useLayoutEffect(() => {
    const close = openAutosave(userId)
    // 로그인할 때마다 홈에서 시작하고, 화면 이동을 브라우저 기록과 맞춘다.
    const untrack = trackScreenHistory()
    // 저장소를 채운 것을 알아야 그릴 수 있다. 화면에 칠하기 전에 한 번 더 그린다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpened(true)
    return () => {
      untrack()
      close()
    }
  }, [userId])

  if (!opened) return null
  return screen === 'home' ? <HomeScreen userId={userId} /> : children
}
