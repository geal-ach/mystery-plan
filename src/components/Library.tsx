import { useState } from "react";
import { LIBRARY, LIBRARY_CATEGORIES, type LibraryItem } from "../library";
import { useEditorStore } from "../store";
import { SYMBOLS, type SymbolPart } from "../symbols";
import { COLORS } from "../theme";
import { Button } from "./Button";

/** 썸네일의 선 굵기는 도면 선 굵기에 이 비율을 곱한 화면 px이다. */
const THUMBNAIL_STROKE_SCALE = 0.5;

function ThumbnailPart({ part }: { part: SymbolPart }) {
  const style = {
    stroke: COLORS.line,
    strokeWidth: part.strokeWidth * THUMBNAIL_STROKE_SCALE,
    fill: part.fill ?? "none",
    // 물건 크기가 달라도 선이 같은 굵기로 보이게 한다.
    vectorEffect: "non-scaling-stroke",
  };
  switch (part.shape) {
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
      return <line x1={x1} y1={y1} x2={x2} y2={y2} {...style} />;
    }
    case "polygon":
      return <polygon points={part.points.join(" ")} {...style} />;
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
  );
}

/** 접힘 표시. 펼쳐져 있으면 아래를, 접혀 있으면 오른쪽을 가리킨다. */
function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      className={`size-3 shrink-0 ${open ? "rotate-90" : ""}`}
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden="true"
    >
      <path d="M4 2l4 4-4 4" />
    </svg>
  );
}

/** 카테고리별 물건 목록. 고르면 object 도구가 된다. */
export function Library() {
  const selectedId = useEditorStore((s) => s.libraryItemId);
  const selectLibraryItem = useEditorStore((s) => s.selectLibraryItem);
  const collapsed = useEditorStore((s) => s.collapsedCategories);
  const toggleCategory = useEditorStore((s) => s.toggleCategory);

  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const searching = term !== "";
  const matches = (item: LibraryItem) => item.name.toLowerCase().includes(term);
  const found = LIBRARY.filter(matches).length;

  const sections = LIBRARY_CATEGORIES.map((category) => {
    const items = LIBRARY.filter(
      (item) => item.category === category && matches(item),
    );
    if (items.length === 0) return null;
    // 검색 중에는 접어 둔 분류도 펼쳐 보인다. 접기 상태 자체는 바꾸지 않는다.
    const open = searching || !collapsed.includes(category);
    return (
      <section key={category} className="flex flex-col gap-1.5">
        <h3 className="mt-1.5 text-title font-semibold">
          <button
            type="button"
            className="flex w-full cursor-pointer items-center justify-between rounded px-1 py-0.5 hover:bg-edge"
            aria-expanded={open}
            // 클릭 후 포커스가 남으면 스페이스·Enter가 버튼을 누르게 된다.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => toggleCategory(category)}
          >
            {category}
            <Chevron open={open} />
          </button>
        </h3>
        {open && (
          <div className="grid grid-cols-2 gap-1.5">
            {items.map((item) => (
              <Button
                key={item.id}
                title={item.name}
                // 칸보다 긴 이름은 띄어쓰기에서 줄을 바꾼다.
                  className="flex min-w-0 flex-col items-center gap-1 overflow-hidden whitespace-normal! break-keep wrap-break-word px-0.5! text-center text-title"
                aria-pressed={selectedId === item.id}
                onClick={() => selectLibraryItem(item.id)}
              >
                <Thumbnail item={item} />
                {item.name}
              </Button>
            ))}
          </div>
        )}
      </section>
    );
  });

  return (
    <>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="이름으로 검색"
        aria-label="라이브러리 검색"
        className="w-full rounded border border-edge bg-background px-2 py-1 text-title text-line placeholder:text-subline"
      />
      {searching && found === 0 ? (
        <p className="py-2 text-center">검색 결과 없음</p>
      ) : (
        sections
      )}
    </>
  );
}
