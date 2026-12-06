import { Settings } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../components/Button'
import { SettingsDialog } from './SettingsDialog'

/** 위쪽 바의 설정 진입점 */
export function SettingsButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="ghost" title="설정" onClick={() => setOpen(true)}>
        <Settings aria-hidden="true" />
        <span className="max-[85rem]:sr-only">설정</span>
      </Button>
      {open && <SettingsDialog onClose={() => setOpen(false)} />}
    </>
  )
}
