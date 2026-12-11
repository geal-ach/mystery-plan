import { Search, Star } from "lucide-react";
import { useState, type WheelEvent } from "react";
import { LIBRARY_CATEGORIES, LISTED, type LibraryItem } from "../library";
import { useEditorStore } from "../store";
import { symbolParts, type SymbolPart } from "../symbols";
import { COLORS } from "../theme";
import { Button } from "./Button";

/** 썸네일의 선 굵기는 도면 선 굵기에 이 비율을 곱한 화면 px이다. */
const THUMBNAIL_STROKE_SCALE = 0.5;

function ThumbnailPart({
  part,
  width,
}: {
  part: SymbolPart;
  width: number;
}) {
  const style = {
    stroke: COLORS.line,
    strokeWidth: part.strokeWidth * THUMBNAIL_STROKE_SCALE,
    fill: part.fill ?? "none",
    // 물건 크기가 달라도 선이 같은 굵기로 보이게 한다.
    vectorEffect: "non-scaling-stroke",
    // 선이 늘지 않으므로 점선 간격은 화면 px이다.
    strokeDasharray: part.dashed ? (part.fine || part.tight ? "1 1" : "2 2") : undefined,
    fillRule: part.evenOdd ? ("evenodd" as const) : undefined,
  };
  switch (part.shape) {
    case "text":
      return (
        <text
          x={part.x}
          y={part.y}
          // 썸네일에서도 읽히게 폭이 허락하는 만큼 크게 쓴다.
          fontSize={Math.min(
            part.size * 2.5,
            (width * 1.3) / part.text.length,
          )}
          textAnchor="middle"
          dominantBaseline="central"
          fill={COLORS.line}
        >
          {part.text}
        </text>
      );
    case "rect":
      return (
        <rect
          x={part.x}
          y={part.y}
          width={part.width}
          height={part.height}
          rx={part.radius}
          {...style}
        />
      );
    case "line": {
      const [x1, y1, x2, y2] = part.points;
      return (
        <line x1={x1} y1={y1} x2={x2} y2={y2} strokeLinecap={part.cap} {...style} />
      );
    }
    case "polygon":
      return <polygon points={part.points.join(" ")} {...style} />;
    case "path":
      return <path d={part.d} strokeLinejoin="round" {...style} />;
    case "circle":
      return <circle cx={part.x} cy={part.y} r={part.radius} {...style} />;
    case "ellipse":
      return (
        <ellipse
          cx={part.x}
          cy={part.y}
          rx={part.radiusX}
          ry={part.radiusY}
          {...style}
        />
      );
  }
}

/** 정해진 칸 안에 물건의 가로세로 비율을 지켜 그린다. */
export function Thumbnail({ item }: { item: LibraryItem }) {
  return (
    <svg
      // 기호는 종이 기준의 색이라 흰 타일 위에 그린다.
      className="size-12 shrink-0 overflow-visible rounded bg-paper p-1"
      viewBox={`0 0 ${item.width} ${item.height}`}
      aria-hidden="true"
    >
      {symbolParts(item.id)
        .filter((part) => !part.hit)
        .map((part, index) => (
          <ThumbnailPart key={index} part={part} width={item.width} />
        ))}
    </svg>
  );
}

/** 분류 하나를 고르는 캡슐 버튼 */
function Chip({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="h-8 shrink-0 cursor-pointer whitespace-nowrap rounded-(--radius) px-3 text-title bg-elevated text-ink not-aria-pressed:hover:bg-hover aria-pressed:bg-accent aria-pressed:text-on-accent"
      aria-pressed={selected}
      // 클릭 후 포커스가 남으면 스페이스·Enter가 버튼을 누르게 된다.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

/** 가로로만 넘치는 줄을 세로 휠로도 넘긴다. */
function scrollSideways(e: WheelEvent<HTMLDivElement>) {
  // deltaMode 1은 줄 단위다.
  e.currentTarget.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 16 : 1);
}

/**
 * 화면 아래의 가로 띠. 분류를 골라 보는 물건 목록이며, 물건을 고르면 object
 * 도구가 된다.
 */
export function Library() {
  const selectedId = useEditorStore((s) => s.libraryItemId);
  const selectLibraryItem = useEditorStore((s) => s.selectLibraryItem);
  const category = useEditorStore((s) => s.libraryCategory);
  const showCategory = useEditorStore((s) => s.showCategory);
  const favorites = useEditorStore((s) => s.favorites);
  const toggleFavorite = useEditorStore((s) => s.toggleFavorite);

  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const searching = term !== "";
  // 검색 중에는 고른 분류와 상관없이 전체에서 찾는다.
  const items = LIBRARY_CATEGORIES.flatMap((name) =>
    LISTED.filter((item) => item.category === name),
  ).filter((item) =>
    searching
      ? item.name.toLowerCase().includes(term)
      : category === null || item.category === category,
  );

  return (
    <section
      aria-label="오브젝트 라이브러리"
      className="flex max-h-(--library-max-height) shrink-0 flex-col gap-2 border-t border-edge bg-panel pt-2 pb-1"
    >
      <div className="flex shrink-0 items-center gap-2 px-3">
        <label className="flex h-(--input-height) w-56 shrink-0 items-center gap-1.5 rounded-(--radius) border border-edge bg-input pl-2 pr-1 focus-within:border-secondary">
          <Search className="text-secondary" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="이름으로 검색"
            aria-label="라이브러리 검색"
            className="min-w-0 flex-1 bg-transparent text-title text-ink outline-none placeholder:text-muted"
          />
        </label>
        <div
          className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto p-0.5 [scrollbar-width:none]"
          role="group"
          aria-label="분류"
          onWheel={scrollSideways}
        >
          {[null, ...LIBRARY_CATEGORIES].map((name) => (
            <Chip
              key={name ?? "전체"}
              label={name ?? "전체"}
              selected={category === name}
              onClick={() => showCategory(name)}
            />
          ))}
        </div>
      </div>
      <div
        className="strip-scroll flex min-h-0 gap-2 px-3"
        onWheel={scrollSideways}
      >
        {items.length === 0 ? (
          <p className="flex h-27 flex-1 items-center justify-center">
            검색 결과 없음
          </p>
        ) : (
          items.map((item) => {
            const favorite = favorites.includes(item.id);
            return (
              <div key={item.id} className="relative shrink-0">
                <Button
                  size="custom"
                  title={item.name}
                  // 칸보다 긴 이름은 띄어쓰기에서 줄을 바꾼다.
                  className="h-27 w-25 flex-col overflow-hidden break-keep wrap-break-word p-1 text-center text-title"
                  aria-pressed={selectedId === item.id}
                  onClick={() => selectLibraryItem(item.id)}
                >
                  <Thumbnail item={item} />
                  <span className="flex flex-1 items-center">{item.name}</span>
                </Button>
                <button
                  type="button"
                  title={favorite ? "즐겨찾기 해제" : "즐겨찾기"}
                  aria-label={`${item.name} ${favorite ? "즐겨찾기 해제" : "즐겨찾기"}`}
                  aria-pressed={favorite}
                  className="absolute top-0.5 right-0.5 flex size-6 cursor-pointer items-center justify-center rounded-(--radius) text-secondary hover:bg-hover aria-pressed:text-accent aria-pressed:[&_svg]:fill-current"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => toggleFavorite(item.id)}
                >
                  <Star size={14} aria-hidden="true" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
