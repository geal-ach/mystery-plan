import { Link2, Unlink } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import {
  candidateNames,
  findObject,
  LINK_KINDS,
  linkOf,
  partnerOf,
} from '../links'
import { selectSheet, useEditorStore } from '../store'
import type { LinkKind } from '../types'
import { Button } from './Button'

const SELECT_CLASS =
  'h-(--input-height) min-w-0 flex-1 truncate rounded-(--radius) border border-edge bg-input px-2 text-ink disabled:text-muted'

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex items-center gap-3">
      <span className="w-12 shrink-0 text-secondary">{label}</span>
      {children}
    </label>
  )
}

/** 고른 물건 하나의 연결. 시트가 한 장이면 이을 곳이 없어 보이지 않는다. */
export function LinkFields({ id }: { id: string }) {
  const sheets = useEditorStore((s) => s.sheets)
  const links = useEditorStore((s) => s.links)
  const current = useEditorStore(selectSheet)
  const linkObjects = useEditorStore((s) => s.linkObjects)
  const unlinkObject = useEditorStore((s) => s.unlinkObject)
  const [kind, setKind] = useState<LinkKind>('stairs')
  const [sheetId, setSheetId] = useState('')
  const [targetId, setTargetId] = useState('')
  const link = linkOf(links, id)
  const others = sheets.filter((sheet) => sheet.id !== current.id)
  if (!link && !others.length) return null

  const partner = link && findObject(sheets, partnerOf(link, id))
  // 고른 시트나 물건이 없어졌으면 첫 후보를 쓴다.
  const sheet = others.find((s) => s.id === sheetId) ?? others[0]
  const names = candidateNames(sheet?.objects ?? [])
  const candidates = (sheet?.objects ?? []).filter(
    (o) => !linkOf(links, o.id),
  )
  const target = candidates.find((o) => o.id === targetId) ?? candidates[0]

  return (
    <div
      className="flex flex-col gap-2 border-t border-edge pt-2.5"
      role="group"
      aria-label="연결"
    >
      <span>연결</span>
      {link && partner ? (
        <>
          <dl className="flex flex-col gap-1">
            {[
              ['종류', LINK_KINDS.find((k) => k.kind === link.kind)!.name],
              ['시트', partner.sheet.name],
              [
                '물건',
                candidateNames(partner.sheet.objects).get(partner.object.id),
              ],
            ].map(([label, value]) => (
              <div key={label} className="flex gap-3">
                <dt className="w-12 shrink-0 text-secondary">{label}</dt>
                <dd className="min-w-0 wrap-break-word">{value}</dd>
              </div>
            ))}
          </dl>
          <Button onClick={() => unlinkObject(id)}>
            <Unlink aria-hidden="true" />
            연결 해제
          </Button>
        </>
      ) : (
        <>
          <Row label="종류">
            <select
              aria-label="연결 종류"
              className={SELECT_CLASS}
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as LinkKind)
                e.target.blur()
              }}
            >
              {LINK_KINDS.map(({ kind, name }) => (
                <option key={kind} value={kind}>
                  {name}
                </option>
              ))}
            </select>
          </Row>
          <Row label="시트">
            <select
              aria-label="상대 시트"
              className={SELECT_CLASS}
              value={sheet.id}
              onChange={(e) => {
                setSheetId(e.target.value)
                e.target.blur()
              }}
            >
              {others.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Row>
          <Row label="물건">
            <select
              aria-label="상대 물건"
              className={SELECT_CLASS}
              value={target?.id ?? ''}
              disabled={!target}
              onChange={(e) => {
                setTargetId(e.target.value)
                e.target.blur()
              }}
            >
              {candidates.map((o) => (
                <option key={o.id} value={o.id}>
                  {names.get(o.id)}
                </option>
              ))}
            </select>
          </Row>
          <Button
            disabled={!target}
            onClick={() => target && linkObjects(id, target.id, kind)}
          >
            <Link2 aria-hidden="true" />
            연결
          </Button>
        </>
      )}
    </div>
  )
}
