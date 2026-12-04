import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import {
  activeScene,
  MAX_SCENE_NAME,
  MAX_SCENES,
  neighborOf,
  onlyIn,
  sceneList,
} from '../scenes'
import { useEditorStore } from '../store'
import type { Scene } from '../types'
import { Button } from './Button'

/** 입력 중이던 값을 먼저 확정해, 바꾼 시간대에 들어가지 않게 한다. */
const settle = () => {
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur()
  }
}

/** 탭 자리의 이름 칸. Enter나 칸을 벗어나면 확정하고 Esc는 취소한다. */
function NameInput({
  name,
  onDone,
}: {
  name: string
  onDone: (name: string | null) => void
}) {
  const [draft, setDraft] = useState(name)
  const cancelled = useRef(false)

  return (
    <input
      aria-label="시간대 이름"
      autoFocus
      maxLength={MAX_SCENE_NAME}
      className="h-7 w-32 shrink-0 rounded-(--radius) border border-edge bg-input px-2 text-ink"
      value={draft}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => onDone(cancelled.current ? null : draft)}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return
        if (e.key !== 'Enter' && e.key !== 'Escape') return
        e.preventDefault()
        cancelled.current = e.key === 'Escape'
        e.currentTarget.blur()
      }}
    />
  )
}

/** 도면 위의 시간대 탭. 지금 시간대의 이름·순서를 바꾸고 지운다. */
export function SceneBar() {
  const scenes = useEditorStore((s) => s.scenes)
  const sceneId = useEditorStore((s) => s.sceneId)
  const interacting = useEditorStore((s) => s.interacting)
  const showScene = useEditorStore((s) => s.showScene)
  const addScene = useEditorStore((s) => s.addScene)
  const renameScene = useEditorStore((s) => s.renameScene)
  const moveScene = useEditorStore((s) => s.moveScene)
  const removeScene = useEditorStore((s) => s.removeScene)
  const [renaming, setRenaming] = useState<string | null>(null)

  const list = sceneList(scenes)
  const current: Scene =
    list.find((s) => s.id === activeScene(scenes, sceneId)) ?? list[0]
  const index = list.indexOf(current)

  const rename = (scene: Scene) => {
    settle()
    setRenaming(scene.id)
  }

  const remove = () => {
    settle()
    const count = onlyIn(useEditorStore.getState().objects, current.id)
    // 지운 시간대에만 있던 객체가 옮겨 가는 것은 미리 알린다.
    if (
      count &&
      !window.confirm(
        `‘${current.name}’ 시간대에만 있는 물건 ${count}개는 ‘${neighborOf(scenes, current.id).name}’ 시간대에 숨김으로 남습니다. 지울까요?`,
      )
    ) {
      return
    }
    removeScene(current.id)
  }

  const actions = [
    {
      name: '이름 바꾸기',
      icon: Pencil,
      disabled: false,
      run: () => rename(current),
    },
    {
      name: '앞으로 옮기기',
      icon: ChevronLeft,
      disabled: index === 0,
      run: () => moveScene(current.id, -1),
    },
    {
      name: '뒤로 옮기기',
      icon: ChevronRight,
      disabled: index === list.length - 1,
      run: () => moveScene(current.id, 1),
    },
    {
      name: '시간대 삭제',
      icon: Trash2,
      disabled: list.length < 2,
      run: remove,
    },
  ]
  const icon = 'size-7 justify-center'

  return (
    <div className="flex h-10 shrink-0 items-center gap-2 overflow-x-auto overflow-y-hidden border-b border-edge bg-app px-2">
      <div role="tablist" aria-label="시간대" className="flex gap-1">
        {list.map((scene) =>
          renaming === scene.id ? (
            <NameInput
              key={scene.id}
              name={scene.name}
              onDone={(name) => {
                setRenaming(null)
                if (name !== null) renameScene(scene.id, name)
              }}
            />
          ) : (
            <Button
              key={scene.id}
              role="tab"
              aria-selected={scene === current}
              variant="toggle"
              size="custom"
              className="h-7 max-w-40 px-2.5 aria-selected:border-accent aria-selected:bg-accent-soft"
              disabled={interacting}
              onClick={() => {
                settle()
                showScene(scene.id)
              }}
              onDoubleClick={() => rename(scene)}
            >
              <span className="truncate">{scene.name}</span>
            </Button>
          ),
        )}
      </div>
      <Button
        variant="ghost"
        size="custom"
        className={icon}
        title="시간대 추가"
        aria-label="시간대 추가"
        disabled={interacting || list.length >= MAX_SCENES}
        onClick={() => {
          settle()
          addScene()
        }}
      >
        <Plus className="lucide" aria-hidden="true" />
      </Button>
      <div className="ml-auto flex gap-1">
        {actions.map(({ name, icon: Icon, disabled, run }) => (
          <Button
            key={name}
            variant="ghost"
            size="custom"
            className={icon}
            title={name}
            aria-label={name}
            disabled={interacting || disabled}
            onClick={run}
          >
            <Icon className="lucide" aria-hidden="true" />
          </Button>
        ))}
      </div>
    </div>
  )
}
