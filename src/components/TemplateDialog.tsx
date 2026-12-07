import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { buildTemplate, type Template, TEMPLATES } from '../templates'
import { Button } from './Button'
import { PlanCard, PlanPreview } from './PlanCard'

/** 템플릿 카드를 스크롤되는 격자로 보여 주고, 고르면 onPick을 부른다. */
export function TemplateDialog({
  onPick,
  onClose,
}: {
  onPick: (template: Template) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label="템플릿"
      onClose={onClose}
      className="m-auto max-h-[85vh] w-[min(30rem,92vw)] flex-col gap-3 rounded-(--radius-lg) border border-edge bg-panel p-4 text-ink backdrop:bg-app/60 open:flex"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-title font-semibold">템플릿</h2>
        <Button
          variant="ghost"
          title="닫기"
          aria-label="닫기"
          onClick={() => ref.current?.close()}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
      <ul className="panel-scroll grid min-h-0 grid-cols-[repeat(auto-fit,12rem)] justify-center gap-4">
        {TEMPLATES.map((template) => (
          <PlanCard
            key={template.id}
            name={template.name}
            preview={
              <PlanPreview
                cacheKey={`template:${template.id}`}
                document={() => buildTemplate(template)}
              />
            }
            onClick={() => onPick(template)}
          />
        ))}
      </ul>
    </dialog>
  )
}
