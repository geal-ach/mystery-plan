import { useEffect, useRef, useState } from 'react'
import { downloadImage, type ExportOptions } from '../exportImage'
import { EXPORT_THEMES, type ExportTheme } from '../exportThemes'
import type { Box } from '../geometry'
import { selectObjects, selectSheet, useEditorStore } from '../store'
import { useSettings } from '../settings'
import { Button } from './Button'
import { RegionPicker } from './RegionPicker'

/**
 * 범위·테마·배경·격자·설명 목록·배율을 고르고 PNG로 내려받는다. 열 때마다 전체
 * 도면, 모노크롬, 흰 배경, 격자와 설명 목록 없이 1배다. '선택 영역'을 누르면 창을 잠시 치우고 도면에서
 * 영역을 고른 뒤 돌아온다.
 */
export function ExportDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [transparent, setTransparent] = useState(false)
  const [grid, setGrid] = useState(false)
  const [descriptions, setDescriptions] = useState(false)
  const [scale, setScale] = useState<ExportOptions['scale']>(1)
  const [theme, setTheme] = useState<ExportTheme>(
    () => useSettings.getState().exportTheme,
  )

  /** 고른 출력 영역. null이면 전체 도면이다. */
  const [region, setRegion] = useState<Box | null>(null)
  const [picking, setPicking] = useState(false)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [picking])

  const download = async () => {
    const state = useEditorStore.getState()
    const error = await downloadImage(
      state.project,
      selectObjects(state),
      {
        transparent,
        grid,
        scale,
        theme,
        region: region ?? undefined,
        descriptions,
      },
      state.version,
      selectSheet(state).objects,
      // 시트가 여러 장이면 파일 이름으로 어느 시트인지 가른다.
      state.sheets.length > 1 ? selectSheet(state).name : undefined,
    )
    if (error) window.alert(error)
    onClose()
  }

  // 영역을 고르는 동안에도 고른 옵션은 이 컴포넌트에 남는다.
  if (picking) {
    return (
      <RegionPicker
        onPick={(picked) => {
          setRegion(picked)
          setPicking(false)
        }}
        onCancel={() => setPicking(false)}
      />
    )
  }

  return (
    <dialog
      ref={ref}
      aria-label="PNG 내보내기"
      // Esc로 닫힐 때도 상태를 맞춘다.
      onClose={onClose}
      className="m-auto w-64 rounded-(--radius-lg) border border-edge bg-panel p-4 text-ink backdrop:bg-app/60"
    >
      <div className="flex flex-col gap-3">
        <h2 className="text-title font-semibold">PNG 내보내기</h2>
        <div className="flex gap-1" role="group" aria-label="범위">
          <Button
            className="flex-1"
            aria-pressed={region === null}
            onClick={() => setRegion(null)}
          >
            전체 도면
          </Button>
          <Button
            className="flex-1"
            aria-pressed={region !== null}
            onClick={() => setPicking(true)}
          >
            선택 영역
          </Button>
        </div>
        <select
          aria-label="테마"
          className="h-(--input-height) rounded-(--radius) border border-edge bg-input px-2 text-ink"
          value={theme}
          onChange={(e) => setTheme(e.target.value as ExportTheme)}
        >
          {EXPORT_THEMES.map(({ theme: id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <div className="flex gap-1" role="group" aria-label="배경">
          {[false, true].map((value) => (
            <Button
              key={String(value)}
              className="flex-1"
              aria-pressed={transparent === value}
              onClick={() => setTransparent(value)}
            >
              {value ? '투명 배경' : '흰 배경'}
            </Button>
          ))}
        </div>
        <label className="flex items-center gap-2 has-disabled:text-muted">
          <input
            type="checkbox"
            disabled={transparent}
            checked={grid && !transparent}
            onChange={(e) => setGrid(e.target.checked)}
          />
          격자
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={descriptions}
            onChange={(e) => setDescriptions(e.target.checked)}
          />
          설명 목록 포함
        </label>
        <div className="flex gap-1" role="group" aria-label="배율">
          {([1, 2, 3] as const).map((value) => (
            <Button
              key={value}
              className="flex-1"
              aria-pressed={scale === value}
              onClick={() => setScale(value)}
            >
              {value}배
            </Button>
          ))}
        </div>
        <div className="flex justify-end gap-1">
          <Button onClick={onClose}>취소</Button>
          <Button variant="primary" onClick={() => void download()}>
            내려받기
          </Button>
        </div>
      </div>
    </dialog>
  )
}
