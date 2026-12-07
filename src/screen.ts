import { create } from 'zustand'

/** 로그인한 뒤 보는 화면. 로그인할 때마다 홈에서 시작한다. */
export type Screen = 'home' | 'editor'

export const useScreen = create<{ screen: Screen }>(() => ({ screen: 'home' }))

const set = (screen: Screen) => useScreen.setState({ screen })
const historyScreen = (): Screen =>
  history.state?.screen === 'editor' ? 'editor' : 'home'

/** 편집 화면으로 들어간다. 브라우저 기록에 쌓아 뒤로 가기로 홈에 돌아올 수 있다. */
export const showEditor = () => {
  if (useScreen.getState().screen === 'editor') return
  history.pushState({ screen: 'editor' }, '')
  set('editor')
}

/** 홈으로 간다. 편집 화면으로 들어온 기록이 있으면 그 기록을 되감는다. */
export const showHome = () => {
  if (historyScreen() === 'editor') history.back()
  else set('home')
}

/**
 * 화면 이동을 브라우저 기록과 맞춘다. 시작은 홈 기록이고, 뒤로·앞으로 가기는
 * 기록에 적힌 화면을 그대로 보여 준다. 도면은 자동 보관되므로 묻지 않는다.
 */
export function trackScreenHistory() {
  history.replaceState({ screen: 'home' }, '')
  set('home')
  const onPop = () => set(historyScreen())
  window.addEventListener('popstate', onPop)
  return () => window.removeEventListener('popstate', onPop)
}
