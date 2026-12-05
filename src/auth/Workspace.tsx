import { type ReactNode, useLayoutEffect, useState } from 'react'
import { openAutosave } from '../autosave'

/** 이 계정의 보관본을 불러온 뒤에 편집 화면을 그린다. */
export function Workspace({
  userId,
  children,
}: {
  userId: string
  children: ReactNode
}) {
  const [opened, setOpened] = useState(false)

  useLayoutEffect(() => {
    const close = openAutosave(userId)
    // 저장소를 채운 것을 알아야 그릴 수 있다. 화면에 칠하기 전에 한 번 더 그린다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpened(true)
    return close
  }, [userId])

  return opened && children
}
