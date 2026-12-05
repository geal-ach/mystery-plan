import { WifiOff } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Button } from '../components/Button'

/**
 * 화면 전체를 덮는 대화 상자. 대화 상자 안의 키는 도면 단축키가 되지 않아
 * 아래의 편집 화면을 조작할 수 없다.
 */
export function OfflineScreen({ onRetry }: { onRetry: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label="연결 끊김"
      // Esc로 닫히지 않게 한다. 브라우저가 그래도 닫으면 다시 연다.
      onCancel={(e) => e.preventDefault()}
      onClose={(e) => {
        if (e.currentTarget.isConnected) e.currentTarget.showModal()
      }}
      className="m-0 h-full max-h-none w-full max-w-none bg-app text-ink open:flex open:flex-col open:items-center open:justify-center open:gap-4"
    >
      <WifiOff aria-hidden="true" />
      <p role="alert">인터넷에 연결되어 있지 않아 사용할 수 없습니다.</p>
      <Button onClick={onRetry}>다시 시도</Button>
    </dialog>
  )
}
