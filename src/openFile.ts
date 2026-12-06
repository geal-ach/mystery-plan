import { parseDocument } from './files'
import { useEditorStore } from './store'

const OPEN_ERROR = '열 수 없는 파일입니다. 지금 도면은 그대로 둡니다.'

/**
 * 파일 입력 칸에서 고른 도면 파일을 연다. 열었으면 true이고, 열 수 없으면 이유를
 * 알리고 false다. 지금 도면은 건드리지 않는다.
 */
export async function openFromInput(input: HTMLInputElement) {
  const file = input.files?.[0]
  // 같은 파일을 다시 골라도 열리도록 비운다.
  input.value = ''
  if (!file) return false
  let reason = ''
  const doc = await file
    .text()
    .then((text) => parseDocument(text, (found) => (reason = found)))
    .catch(() => null)
  if (!doc) {
    window.alert(reason ? `${OPEN_ERROR}\n${reason}` : OPEN_ERROR)
    return false
  }
  useEditorStore.getState().openDocument(doc)
  return true
}
