import { loadAutosave, writeAutosave } from './files'
import { useEditorStore } from './store'

/**
 * 편집 상태를 비우고 이 계정의 마지막 작업을 되살린 뒤, 도면이 바뀔 때마다
 * 이 계정의 키에 보관한다. 돌려주는 함수를 부르면 보관을 멈춘다.
 */
export function openAutosave(userId: string): () => void {
  // 이전 계정의 도면, 실행 취소 이력, 복사판이 남지 않게 모두 버린다.
  useEditorStore.setState(useEditorStore.getInitialState(), true)

  const saved = loadAutosave(userId)
  if (saved.status === 'ok') {
    useEditorStore.setState({ ...saved.doc, sheetId: saved.doc.sheets[0].id })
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

  let warned = false
  return useEditorStore.subscribe((state, previous) => {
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
}
