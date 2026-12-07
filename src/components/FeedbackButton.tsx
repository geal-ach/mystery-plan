import { MessageSquare } from 'lucide-react'
import { openFeedback } from '../feedback'
import { Button } from './Button'

/** 피드백 진입점 */
export function FeedbackButton() {
  return (
    <Button variant="ghost" title="피드백" onClick={openFeedback}>
      <MessageSquare aria-hidden="true" />
      <span className="max-bar:sr-only">피드백</span>
    </Button>
  )
}
