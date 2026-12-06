import { BookOpen } from 'lucide-react'
import { openManual } from '../manual'
import { Button } from './Button'

/** 사용 설명서 진입점 */
export function ManualButton() {
  return (
    <Button
      variant="ghost"
      title="사용 설명서"
      onClick={openManual}
    >
      <BookOpen aria-hidden="true" />
      <span className="max-[1850px]:sr-only">사용 설명서</span>
    </Button>
  )
}
