import { Trash2 } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { previewOf } from '../thumbnail'
import type { DocumentSnapshot } from '../types'
import { Button } from './Button'

/** 도면 카드의 갤러리 격자. 카드는 고정 너비이고, 남는 칸은 접어 가운데로 모은다. */
export const GALLERY =
  'grid w-full grid-cols-[repeat(auto-fit,10rem)] justify-center gap-4'

/** 카드 하나. 도면 미리보기 아래에 이름과, 있으면 덧붙임을 적는다. */
export function PlanCard({
  name,
  detail,
  preview,
  onClick,
  onRemove,
}: {
  name: string
  detail?: string
  preview: ReactNode
  onClick: () => void
  onRemove?: () => void
}) {
  return (
    <li className="group relative">
      <button
        type="button"
        className="flex w-full cursor-pointer flex-col overflow-hidden rounded-(--radius-lg) border border-edge bg-elevated text-left hover:bg-hover"
        onClick={onClick}
      >
        <span className="flex aspect-4/3 items-center justify-center border-b border-edge bg-paper p-2">
          {preview}
        </span>
        <span className="flex min-w-0 flex-col gap-1 px-3 py-2">
          <span className="truncate font-semibold">{name}</span>
          {detail && (
            <span className="text-secondary tabular-nums">{detail}</span>
          )}
        </span>
      </button>
      {onRemove && (
        <Button
          className="absolute top-2 right-2 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
          title="지우기"
          aria-label={`${name} 지우기`}
          onClick={onRemove}
        >
          <Trash2 aria-hidden="true" />
        </Button>
      )}
    </li>
  )
}

/** 도면의 미리보기. 그려질 때까지는 빈 종이다. */
export function PlanPreview({
  cacheKey,
  document,
  side,
  className = 'max-h-full max-w-full object-contain',
}: {
  cacheKey: string
  document: () => DocumentSnapshot | null
  /** 그림의 긴 변(px). 없으면 카드용 크기다. */
  side?: number
  className?: string
}) {
  const [url, setUrl] = useState<string | null>(null)
  const latest = useRef(document)
  useEffect(() => {
    latest.current = document
  })
  useEffect(() => {
    let live = true
    void previewOf(cacheKey, () => latest.current(), side).then((image) => {
      if (live) setUrl(image)
    })
    return () => {
      live = false
    }
  }, [cacheKey, side])
  return url ? <img src={url} alt="" className={className} /> : null
}
