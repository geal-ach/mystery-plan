export interface Section {
  title: string
  lines: string[]
}

export interface DocTab {
  id: string
  label: string
}

/** "# 제목"은 쪽 제목이라 버리고, "## 제목"마다 한 구획으로 나눈다. 구획 앞의 글은 제목 없는 구획이 된다. HTML 주석 줄은 버린다. */
export function sectionsOf(source: string): Section[] {
  const sections: Section[] = [{ title: '', lines: [] }]
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('# ') || line.startsWith('<!--')) continue
    if (line.startsWith('## ')) sections.push({ title: line.slice(3), lines: [] })
    else sections[sections.length - 1].lines.push(line)
  }
  return sections.filter((s) => s.title || s.lines.length)
}

/** 문서 페이지를 떠날 때 되돌리는 앱의 탭 제목 */
export const APP_TITLE = '미스터리 플랜'
