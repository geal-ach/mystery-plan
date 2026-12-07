import { loadAutosave, writeAutosave } from './files'
import { useEditorStore } from './store'
import { LIBRARY, type LibraryItemId } from './library'
import type { CloudLink } from './types'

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

  if (saved.status === 'broken') {
    const message = saved.backupKey
      ? `보관된 작업을 읽지 못해 빈 도면으로 시작합니다. 읽지 못한 내용은 브라우저 저장소의 "${saved.backupKey}"에 백업했습니다.`
      : '보관된 작업을 읽지 못했고 백업도 하지 못했습니다. 이번에는 자동 보관을 하지 않으니 저장 단추로 파일을 받아 두세요.'
    // 화면이 그려진 뒤에 알린다.
    setTimeout(() => window.alert(message), 100)
    // 백업하지 못한 보관 내용은 덮어쓰지 않도록 이번에는 자동 보관을 멈춘다.
    if (!saved.backupKey) return () => {}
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

  let warned = false
  const stop = useEditorStore.subscribe((state, previous) => {
    const same =
      state.project === previous.project &&
      state.sheets === previous.sheets &&
      state.links === previous.links
    if (same) return
    if (writeAutosave(userId, state) || warned) return
    warned = true
    window.alert(
      '브라우저에 자동 보관하지 못했습니다. 저장 단추로 파일을 받아 두세요.',
    )
  })
  return () => {
    unlink()
    unfavorite()
    unpalette()
    stop()
  }
}
