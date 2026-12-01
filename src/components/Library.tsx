import { LIBRARY, LIBRARY_CATEGORIES, type LibraryItem } from '../library'
import { useEditorStore } from '../store'
import { SYMBOLS, type SymbolPart } from '../symbols'
import { COLORS } from '../theme'
import { Button } from './Button'

/** 썸네일의 선 굵기는 도면 선 굵기에 이 비율을 곱한 화면 px이다. */
const THUMBNAIL_STROKE_SCALE = 0.5

function ThumbnailPart({ part }: { part: SymbolPart }) {
  const style = {
    stroke: COLORS.line,
    strokeWidth: part.strokeWidth * THUMBNAIL_STROKE_SCALE,
    fill: part.fill ?? 'none',
    // 물건 크기가 달라도 선이 같은 굵기로 보이게 한다.
    vectorEffect: 'non-scaling-stroke',
  }
  switch (part.shape) {
    case 'rect':
      return (
        <rect
          x={part.x}
          y={part.y}
          width={part.width}
          height={part.height}
          rx={part.radius}
          {...style}
        />
      )
    case 'line': {
      const [x1, y1, x2, y2] = part.points
      return <line x1={x1} y1={y1} x2={x2} y2={y2} {...style} />
    }
    case 'polygon':
      return <polygon points={part.points.join(' ')} {...style} />
    case 'circle':
      return <circle cx={part.x} cy={part.y} r={part.radius} {...style} />
    case 'ellipse':
      return (
        <ellipse
          cx={part.x}
          cy={part.y}
          rx={part.radiusX}
          ry={part.radiusY}
          {...style}
        />
      )
  }
}

/** 정해진 칸 안에 물건의 가로세로 비율을 지켜 그린다. */
function Thumbnail({ item }: { item: LibraryItem }) {
  return (
    <svg
      // 기호는 종이 기준의 색이라 흰 타일 위에 그린다.
      className="size-12 shrink-0 overflow-visible rounded bg-background p-1"
      viewBox={`0 0 ${item.width} ${item.height}`}
      aria-hidden="true"
    >
      {SYMBOLS[item.id].map((part, index) => (
        <ThumbnailPart key={index} part={part} />
      ))}
    </svg>
  )
}

/** 카테고리별 물건 목록. 고르면 object 도구가 된다. */
export function Library() {
  const selectedId = useEditorStore((s) => s.libraryItemId)
  const selectLibraryItem = useEditorStore((s) => s.selectLibraryItem)

  return LIBRARY_CATEGORIES.map((category) => (
    <section key={category} className="flex flex-col gap-1.5">
      <h3 className="mt-1.5 text-title font-semibold">{category}</h3>
      {LIBRARY.filter((item) => item.category === category).map((item) => (
        <Button
          key={item.id}
          title={item.name}
          className="flex items-center gap-3 text-left"
          aria-pressed={selectedId === item.id}
          onClick={() => selectLibraryItem(item.id)}
        >
          <Thumbnail item={item} />
          {item.name}
        </Button>
      ))}
    </section>
  ))
}
