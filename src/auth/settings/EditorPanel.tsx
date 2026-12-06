import { Button } from '../../components/Button'
import { CanvasSize } from '../../components/CanvasSize'
import { SNAP_NAMES } from '../../objects'
import { changeSettings, useSettings } from '../../settings'
import type { SnapMode } from '../../types'

const SNAPS = Object.keys(SNAP_NAMES) as SnapMode[]

/** 도면 편집 환경: 새 도면의 기본값. 이미 있는 도면은 바뀌지 않는다. */
export function EditorPanel() {
  const { canvas, grid, snap } = useSettings()
  return (
    <div className="flex flex-col gap-4">
      <CanvasSize size={canvas} onChange={(next) => changeSettings({ canvas: next })} />
      <div className="flex flex-col gap-1.5" role="group" aria-label="격자">
        <span className="text-secondary">격자</span>
        <div className="grid grid-cols-2 gap-1">
          <Button
            aria-pressed={grid}
            onClick={() => changeSettings({ grid: true })}
          >
            켜짐
          </Button>
          <Button
            aria-pressed={!grid}
            onClick={() => changeSettings({ grid: false })}
          >
            꺼짐
          </Button>
        </div>
      </div>
      <div className="flex flex-col gap-1.5" role="group" aria-label="스냅">
        <span className="text-secondary">스냅</span>
        <div className="grid grid-cols-4 gap-1">
          {SNAPS.map((mode) => (
            <Button
              key={mode}
              className="px-0!"
              aria-pressed={snap === mode}
              onClick={() => changeSettings({ snap: mode })}
            >
              {SNAP_NAMES[mode]}
            </Button>
          ))}
        </div>
      </div>
    </div>
  )
}
