import { Button } from '../../components/Button'
import { EXPORT_THEMES } from '../../exportThemes'
import { changeSettings, useSettings } from '../../settings'

/** 화면 및 외관: PNG 내보내기 테마의 기본값 */
export function AppearancePanel() {
  const current = useSettings((s) => s.exportTheme)
  return (
    <div className="flex flex-col gap-1.5" role="group" aria-label="PNG 내보내기 테마">
      <span className="text-secondary">PNG 내보내기 테마</span>
      <div className="grid grid-cols-1 gap-1">
        {EXPORT_THEMES.map(({ theme, name }) => (
          <Button
            key={theme}
            aria-pressed={current === theme}
            onClick={() => changeSettings({ exportTheme: theme })}
          >
            {name}
          </Button>
        ))}
      </div>
    </div>
  )
}
