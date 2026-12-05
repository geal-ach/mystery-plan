import { CanvasArea } from './components/CanvasArea'
import { LibraryDock } from './components/LibraryDock'
import { PropertiesPanel } from './components/PropertiesPanel'
import { SceneBar } from './components/SceneBar'
import { StatusBar } from './components/StatusBar'
import { ToolPanel } from './components/ToolPanel'
import { TopBar } from './components/TopBar'

function App() {
  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <ToolPanel />
        {/* 라이브러리 띠는 도면과 속성 단 아래에만 두어 왼쪽 단은 끝까지 간다. */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1" data-workspace>
            <div className="flex min-w-0 flex-1 flex-col">
              <SceneBar />
              <CanvasArea />
            </div>
            <PropertiesPanel />
          </div>
          <LibraryDock />
        </div>
      </div>
      <StatusBar />
    </div>
  )
}

export default App
