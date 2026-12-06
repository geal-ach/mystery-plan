import { BookOpen } from 'lucide-react'
import { Button } from '../../components/Button'
import { openManual } from '../../manual'
import { version } from '../../../package.json'

const NOTICES = [
  {
    name: 'SUIT',
    detail: 'SIL Open Font License 1.1 · SUNN',
    file: '/licenses/SUIT-LICENSE.txt',
  },
  {
    name: 'Mephisto',
    detail: 'CC BY 4.0 · Daniel Ripli',
    file: '/licenses/MEPHISTO-LICENSE.txt',
  },
]

/** 도움말 및 정보: 사용 설명서, 앱 버전, 오픈소스 라이선스 고지 */
export function HelpPanel() {
  return (
    <div className="flex flex-col gap-4">
      <Button onClick={openManual}>
        <BookOpen aria-hidden="true" />
        사용 설명서
      </Button>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-secondary">앱 버전</dt>
        <dd>{version}</dd>
      </dl>
      <section aria-label="오픈소스 라이선스" className="flex flex-col gap-1.5">
        <h4 className="text-secondary">오픈소스 라이선스</h4>
        <ul className="flex flex-col gap-1">
          {NOTICES.map(({ name, detail, file }) => (
            <li key={name}>
              <a
                href={file}
                target="_blank"
                rel="noreferrer"
                className="flex flex-col rounded-(--radius) border border-edge bg-elevated px-3 py-2 hover:bg-hover"
              >
                <span className="font-semibold">{name}</span>
                <span className="text-secondary">{detail}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
