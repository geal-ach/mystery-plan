import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// 글자 도구의 글꼴. 쓰는 글자가 든 조각만 내려받는다.
import '@fontsource-variable/noto-sans-kr'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './index.css'
import App from './App.tsx'
import { AuthGate } from './auth/AuthGate'
import { loadAutosave, writeAutosave } from './files'
import { useEditorStore } from './store'

// 마지막 작업을 되살리고, 그 뒤로는 도면이 바뀔 때마다 보관한다.
const saved = loadAutosave()
if (saved.status === 'ok') {
  useEditorStore.setState({ ...saved.doc, sheetId: saved.doc.sheets[0].id })
}

// 백업하지 못한 보관 내용은 덮어쓰지 않도록 이번에는 자동 보관을 멈춘다.
const keeping = saved.status !== 'broken' || saved.backupKey !== null

if (saved.status === 'broken') {
  const message = saved.backupKey
    ? `보관된 작업을 읽지 못해 빈 도면으로 시작합니다. 읽지 못한 내용은 브라우저 저장소의 "${saved.backupKey}"에 백업했습니다.`
    : '보관된 작업을 읽지 못했고 백업도 하지 못했습니다. 이번에는 자동 보관을 하지 않으니 저장 단추로 파일을 받아 두세요.'
  // 화면이 그려진 뒤에 알린다.
  setTimeout(() => window.alert(message), 100)
}

let warned = false
useEditorStore.subscribe((state, previous) => {
  if (!keeping) return
  const same =
    state.project === previous.project &&
    state.sheets === previous.sheets &&
    state.links === previous.links
  if (same) return
  if (writeAutosave(state) || warned) return
  warned = true
  window.alert(
    '브라우저에 자동 보관하지 못했습니다. 저장 단추로 파일을 받아 두세요.',
  )
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthGate>
      <App />
    </AuthGate>
  </StrictMode>,
)
