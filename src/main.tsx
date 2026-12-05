import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// 글자 도구의 글꼴. 쓰는 글자가 든 조각만 내려받는다.
import '@fontsource-variable/noto-sans-kr'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './index.css'
import App from './App.tsx'
import { AuthGate } from './auth/AuthGate'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthGate>
      <App />
    </AuthGate>
  </StrictMode>,
)
