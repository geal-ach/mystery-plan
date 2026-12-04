import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { settle } from '../focus'
import { MAX_SHEET_NAME, MAX_SHEETS } from '../sheets'
import { selectSheet, useEditorStore } from '../store'
import { Button } from './Button'
import { NameInput } from './NameInput'

/** 접을 수 있는 시트 목록. 단추들은 지금 시트를 다룬다. */
export function SheetList() {
  const sheets = useEditorStore((s) => s.sheets)
  const current = useEditorStore(selectSheet)
  const interacting = useEditorStore((s) => s.interacting)
  const showSheet = useEditorStore((s) => s.showSheet)
  const addSheet = useEditorStore((s) => s.addSheet)
  const duplicateSheet = useEditorStore((s) => s.duplicateSheet)
  const renameSheet = useEditorStore((s) => s.renameSheet)
  const moveSheet = useEditorStore((s) => s.moveSheet)
  const removeSheet = useEditorStore((s) => s.removeSheet)
  const [open, setOpen] = useState(true)
  const [renaming, setRenaming] = useState<string | null>(null)
  const index = sheets.indexOf(current)
  const full = sheets.length >= MAX_SHEETS
  const listRef = useRef<HTMLUListElement>(null)

  // 지금 시트의 줄이 목록 밖에 있으면 보이게 옮긴다.
  useEffect(() => {
    listRef.current
      ?.querySelector('[aria-current=true]')
      ?.scrollIntoView({ block: 'nearest' })
  }, [current.id, index, open])

  const remove = () => {
    const count = current.objects.length
    if (
      count &&
      !window.confirm(
        `‘${current.name}’ 시트를 지우면 시간대와 물건 ${count}개가 함께 지워집니다. 지울까요?`,
      )
    ) {
      return
    }
    removeSheet(current.id)
  }

  const actions = [
    { name: '시트 추가', icon: Plus, disabled: full, run: addSheet },
    {
      name: '시트 복제',
      icon: Copy,
      disabled: full,
      run: () => duplicateSheet(current.id),
    },
    {
      name: '시트 이름 바꾸기',
      icon: Pencil,
      disabled: false,
      run: () => setRenaming(current.id),
    },
    {
      name: '시트 위로',
      icon: ChevronUp,
      disabled: index === 0,
      run: () => moveSheet(current.id, -1),
    },
    {
      name: '시트 아래로',
      icon: ChevronDown,
      disabled: index === sheets.length - 1,
      run: () => moveSheet(current.id, 1),
    },
    {
      name: '시트 삭제',
      icon: Trash2,
      disabled: sheets.length < 2,
      run: remove,
    },
  ]

  return (
    <div
      className="flex shrink-0 flex-col gap-1 border-b border-edge pb-2"
      role="group"
      aria-label="시트"
    >
      <div className="flex items-center">
        <Button
          variant="ghost"
          size="custom"
          className="mr-auto h-7 pr-2"
          aria-expanded={open}
          onClick={() => {
            settle()
            setOpen((value) => !value)
          }}
        >
          {open ? (
            <ChevronDown className="lucide" aria-hidden="true" />
          ) : (
            <ChevronRight className="lucide" aria-hidden="true" />
          )}
          시트
        </Button>
        {open &&
          actions.map(({ name, icon: Icon, disabled, run }) => (
            <Button
              key={name}
              variant="ghost"
              size="custom"
              className="size-7 justify-center"
              title={name}
              aria-label={name}
              disabled={interacting || disabled}
              onClick={() => {
                settle()
                run()
              }}
            >
              <Icon className="lucide" aria-hidden="true" />
            </Button>
          ))}
      </div>
      {open && (
        <ul ref={listRef} className="panel-scroll flex max-h-31 flex-col gap-0.5">
          {sheets.map((sheet) => (
            <li key={sheet.id} className="flex shrink-0">
              {renaming === sheet.id ? (
                <NameInput
                  label="시트 이름"
                  name={sheet.name}
                  maxLength={MAX_SHEET_NAME}
                  className="min-w-0 flex-1"
                  onDone={(name) => {
                    setRenaming(null)
                    if (name !== null) renameSheet(sheet.id, name)
                  }}
                />
              ) : (
                <Button
                  variant="toggle"
                  size="custom"
                  className="h-7 min-w-0 flex-1 px-2 text-left aria-current:border-accent aria-current:bg-accent-soft"
                  aria-current={sheet === current}
                  disabled={interacting}
                  onClick={() => {
                    settle()
                    showSheet(sheet.id)
                  }}
                  onDoubleClick={() => setRenaming(sheet.id)}
                >
                  <span className="truncate">{sheet.name}</span>
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
