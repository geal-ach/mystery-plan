import {
  clearAutosave,
  loadAutosave,
  parseDocument,
  peekAutosave,
  serialize,
  writeAutosave,
} from './files'
import { replaceListeners, useEditorStore } from './store'
import { LIBRARY, type LibraryItemId } from './library'
import type { CloudLink, DocumentSnapshot } from './types'

/** 계정별로 들고 있는 최근 도면의 수. 지금 도면을 포함한다. */
const MAX_RECENT = 5

/** 지금 도면을 뺀 최근 도면. 본문은 직렬화한 도면 파일이다. */
interface RecentEntry {
  id: string
  name: string
  at: number
  text: string
  cloud?: CloudLink
}

const recentKey = (userId: string) => `mystery-plan:recent:${userId}`
const metaKey = (userId: string) => `mystery-plan:current-meta:${userId}`

function readRecents(userId: string): RecentEntry[] {
  try {
    const list = JSON.parse(localStorage.getItem(recentKey(userId)) ?? '[]')
    if (!Array.isArray(list)) return []
    return list.filter(
      (e): e is RecentEntry =>
        typeof e?.id === 'string' &&
        typeof e.name === 'string' &&
        typeof e.at === 'number' &&
        typeof e.text === 'string',
    )
  } catch {
    return []
  }
}

/** 저장 공간이 모자라면 가장 오래된 것부터 버리며 담는다. */
function writeRecents(userId: string, list: RecentEntry[]) {
  for (let keep = list.length; keep >= 0; keep--) {
    try {
      if (keep === 0) localStorage.removeItem(recentKey(userId))
      else localStorage.setItem(recentKey(userId), JSON.stringify(list.slice(0, keep)))
      return
    } catch {
      // 하나 줄여 다시 시도한다.
    }
  }
}

/** 지금 편집 중인 도면이 최근 목록에서 가진 이름표 */
interface Session {
  userId: string
  id: string
  at: number
  /** 이 도면을 한 번이라도 보관했는지. 안 했으면 목록에 올리지 않는다. */
  touched: boolean
}
let session: Session | null = null
/** 다음에 도면이 바뀔 때 새 도면이 이어받을 이름표 */
let pendingId: string | null = null

function readMeta(userId: string): { id: string; at: number } | null {
  try {
    const meta = JSON.parse(localStorage.getItem(metaKey(userId)) ?? 'null')
    return typeof meta?.id === 'string' && typeof meta.at === 'number'
      ? meta
      : null
  } catch {
    return null
  }
}

function writeMeta(s: Session) {
  try {
    localStorage.setItem(metaKey(s.userId), JSON.stringify({ id: s.id, at: s.at }))
  } catch {
    // 시각을 남기지 못하면 목록에서 순서만 어긋날 수 있다.
  }
}

/** 지금 도면을 최근 목록으로 넘긴다. 도면이 바뀌기 직전에 부른다. */
function archiveCurrent() {
  if (!session?.touched) return
  const state = useEditorStore.getState()
  const entry: RecentEntry = {
    id: session.id,
    name: state.project.name,
    at: session.at,
    text: serialize({
      project: state.project,
      sheets: state.sheets,
      links: state.links,
    }),
    ...(state.cloud && { cloud: state.cloud }),
  }
  const rest = readRecents(session.userId).filter((e) => e.id !== entry.id)
  writeRecents(session.userId, [entry, ...rest].slice(0, MAX_RECENT - 1))
}

const newSession = (
  userId: string,
  id: string = crypto.randomUUID(),
): Session => ({
  userId,
  id,
  at: Date.now(),
  touched: false,
})

export interface RecentItem {
  id: string
  name: string
  at: number
  /** 마지막 작업. 목록의 첫 항목이다. */
  current: boolean
}

/** 이 계정의 최근 도면. 마지막 작업이 맨 앞이다. */
export function listRecent(userId: string): RecentItem[] {
  const items: RecentItem[] = []
  const name = peekAutosave(userId)
  if (name !== null && session?.userId === userId) {
    items.push({ id: session.id, name, at: session.at, current: true })
  }
  for (const e of readRecents(userId)) {
    items.push({ id: e.id, name: e.name, at: e.at, current: false })
  }
  return items.slice(0, MAX_RECENT)
}

/** 목록 도면의 내용. 마지막 작업은 지금 도면이다. 읽지 못하면 null이다. */
export function recentDocument(
  userId: string,
  id: string,
): DocumentSnapshot | null {
  if (session?.id === id) {
    const { project, sheets, links } = useEditorStore.getState()
    return { project, sheets, links }
  }
  const entry = readRecents(userId).find((e) => e.id === id)
  return entry ? parseDocument(entry.text) : null
}

/** 목록의 도면을 연다. 지금 도면은 목록으로 넘어간다. 열지 못하면 false다. */
export function resumeRecent(userId: string, id: string): boolean {
  if (session?.id === id) return true
  const list = readRecents(userId)
  const entry = list.find((e) => e.id === id)
  if (!entry) return false
  writeRecents(userId, list.filter((e) => e.id !== id))
  const doc = parseDocument(entry.text)
  if (!doc) return false
  pendingId = id
  useEditorStore.getState().openDocument(doc)
  if (entry.cloud) {
    const now = useEditorStore.getState()
    now.markCloudSaved(entry.cloud, now.epoch)
  }
  return true
}

/** 목록에서 도면을 지운다. 마지막 작업을 지우면 편집 중이던 도면도 비운다. */
export function removeRecent(userId: string, id: string) {
  if (session?.id !== id) {
    writeRecents(userId, readRecents(userId).filter((e) => e.id !== id))
    return
  }
  const { favorites, palette, epoch } = useEditorStore.getState()
  useEditorStore.setState(
    {
      ...useEditorStore.getInitialState(),
      favorites,
      palette,
      epoch: epoch + 1,
    },
    true,
  )
  clearAutosave(userId)
  try {
    localStorage.removeItem(metaKey(userId))
  } catch {
    // 남아 있어도 다음 보관 때 덮어쓴다.
  }
  session = newSession(userId)
}

const favoritesKey = (userId: string) => `mystery-plan:favorites:${userId}`

/** 이 계정의 즐겨찾기. 없어진 물건은 걸러낸다. */
function loadFavorites(userId: string): LibraryItemId[] {
  try {
    const list = JSON.parse(localStorage.getItem(favoritesKey(userId)) ?? '[]')
    if (!Array.isArray(list)) return []
    const known = new Set<string>(LIBRARY.map((item) => item.id))
    return [...new Set(list)].filter((id): id is LibraryItemId =>
      known.has(id),
    )
  } catch {
    return []
  }
}

const paletteKey = (userId: string) => `mystery-plan:palette:${userId}`

/** 이 계정의 내 색상. '#RRGGBB'가 아닌 값은 걸러낸다. */
function loadPalette(userId: string): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(paletteKey(userId)) ?? '[]')
    if (!Array.isArray(list)) return []
    return [
      ...new Set(
        list
          .filter((c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c))
          .map((c: string) => c.toUpperCase()),
      ),
    ]
  } catch {
    return []
  }
}

function writePalette(userId: string, palette: string[]) {
  try {
    localStorage.setItem(paletteKey(userId), JSON.stringify(palette))
  } catch {
    // 보관하지 못하면 다음에 열었을 때 내 색상이 비어 있을 뿐이다.
  }
}

function writeFavorites(userId: string, favorites: LibraryItemId[]) {
  try {
    localStorage.setItem(favoritesKey(userId), JSON.stringify(favorites))
  } catch {
    // 보관하지 못하면 다음에 열었을 때 즐겨찾기가 비어 있을 뿐이다.
  }
}

const linkKey = (userId: string) => `mystery-plan:cloud:${userId}`

/** 이 계정으로 보관해 둔, 지금 도면과 이어진 서버의 도면 */
function loadLink(userId: string): CloudLink | null {
  try {
    const link = JSON.parse(localStorage.getItem(linkKey(userId)) ?? 'null')
    return typeof link?.id === 'string' && Number.isInteger(link.version)
      ? {
          id: link.id,
          version: link.version,
          ...(typeof link.updated === 'string' && { updated: link.updated }),
        }
      : null
  } catch {
    return null
  }
}

function writeLink(userId: string, link: CloudLink | null) {
  try {
    if (link) localStorage.setItem(linkKey(userId), JSON.stringify(link))
    else localStorage.removeItem(linkKey(userId))
  } catch {
    // 보관하지 못하면 다음에 열었을 때 이어진 도면을 모를 뿐이다.
  }
}

/**
 * 편집 상태를 비우고 이 계정의 마지막 작업을 되살린 뒤, 도면이 바뀔 때마다
 * 이 계정의 키에 보관한다. 돌려주는 함수를 부르면 보관을 멈춘다.
 */
export function openAutosave(userId: string): () => void {
  // 이전 계정의 도면, 실행 취소 이력, 복사판이 남지 않게 모두 버린다.
  useEditorStore.setState(useEditorStore.getInitialState(), true)

  useEditorStore.setState({
    favorites: loadFavorites(userId),
    palette: loadPalette(userId),
  })
  const saved = loadAutosave(userId)
  if (saved.status === 'ok') {
    useEditorStore.setState({
      ...saved.doc,
      sheetId: saved.doc.sheets[0].id,
      cloud: loadLink(userId),
    })
  }

  const meta = readMeta(userId)
  session = {
    ...newSession(userId, meta?.id),
    ...(meta && { at: meta.at }),
    touched: saved.status === 'ok',
  }

  if (saved.status === 'broken') {
    const message = saved.backupKey
      ? `보관된 작업을 읽지 못해 빈 도면으로 시작합니다. 읽지 못한 내용은 브라우저 저장소의 "${saved.backupKey}"에 백업했습니다.`
      : '보관된 작업을 읽지 못했고 백업도 하지 못했습니다. 이번에는 자동 보관을 하지 않으니 저장 단추로 파일을 받아 두세요.'
    // 화면이 그려진 뒤에 알린다.
    setTimeout(() => window.alert(message), 100)
    // 백업하지 못한 보관 내용은 덮어쓰지 않도록 이번에는 자동 보관을 멈춘다.
    if (!saved.backupKey) {
      session = null
      return () => {}
    }
  }

  // 이어진 서버 도면은 도면과 따로 바뀌므로 따로 보관한다.
  const unlink = useEditorStore.subscribe((state, previous) => {
    if (state.cloud !== previous.cloud) writeLink(userId, state.cloud)
  })
  const unfavorite = useEditorStore.subscribe((state, previous) => {
    if (state.favorites !== previous.favorites) {
      writeFavorites(userId, state.favorites)
    }
  })
  const unpalette = useEditorStore.subscribe((state, previous) => {
    if (state.palette !== previous.palette) writePalette(userId, state.palette)
  })
  // 보관본이 없는 채로 시작하면 이어진 도면도 없다.
  if (saved.status !== 'ok') writeLink(userId, null)

  // 도면이 바뀌면 바뀌기 전 도면을 최근 목록으로 넘기고 새 이름표를 단다.
  const onReplace = () => {
    archiveCurrent()
    session = newSession(userId, pendingId ?? undefined)
    pendingId = null
  }
  replaceListeners.add(onReplace)

  let warned = false
  const stop = useEditorStore.subscribe((state, previous) => {
    const same =
      state.project === previous.project &&
      state.sheets === previous.sheets &&
      state.links === previous.links
    if (same) return
    if (writeAutosave(userId, state)) {
      if (session) {
        session.touched = true
        session.at = Date.now()
        writeMeta(session)
      }
      return
    }
    if (warned) return
    warned = true
    window.alert(
      '브라우저에 자동 보관하지 못했습니다. 저장 단추로 파일을 받아 두세요.',
    )
  })
  return () => {
    replaceListeners.delete(onReplace)
    session = null
    unlink()
    unfavorite()
    unpalette()
    stop()
  }
}
