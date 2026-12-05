// 본 앱을 고치지 않고 그대로 띄운 뒤, 옆에 클라우드 패널만 붙인다.
import '../../../src/main'
import { createRoot } from 'react-dom/client'
import { CloudPanel } from './CloudPanel'

createRoot(document.getElementById('cloud')!).render(<CloudPanel />)
