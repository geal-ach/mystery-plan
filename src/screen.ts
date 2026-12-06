import { create } from 'zustand'

/** 로그인한 뒤 보는 화면. 로그인할 때마다 홈에서 시작한다. */
export type Screen = 'home' | 'editor'

export const useScreen = create<{ screen: Screen }>(() => ({ screen: 'home' }))

export const showHome = () => useScreen.setState({ screen: 'home' })
export const showEditor = () => useScreen.setState({ screen: 'editor' })
