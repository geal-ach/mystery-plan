import { BookOpen } from 'lucide-react'
import { Button } from './Button'

/** 사용 설명서 진입점. 연결할 웹페이지가 생기기 전까지는 준비 중이라고 알린다. */
export function ManualButton() {
  return (
    <Button
      variant="ghost"
      title="사용 설명서"
      onClick={() => window.alert('사용 설명서는 준비 중입니다.')}
    >
      <BookOpen aria-hidden="true" />
      <span className="max-[85rem]:sr-only">사용 설명서</span>
    </Button>
  )
}
