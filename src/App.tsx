import { CanvasArea } from './components/CanvasArea'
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
        <div className="flex min-w-0 flex-1" data-workspace>
          <div className="flex min-w-0 flex-1 flex-col">
            <SceneBar />
            <CanvasArea />
          </div>
          <PropertiesPanel />
        </div>
      </div>
      <StatusBar />
    </div>
  )
}

export default App
