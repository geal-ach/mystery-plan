// 서버 규칙 검사. 서버를 띄우고 setup을 한 뒤 `npm test`로 돌린다.
// 검사용 계정과 기록은 끝날 때 지운다.
import { randomBytes } from 'node:crypto'
import PocketBase from 'pocketbase'
import { readAccounts, URL_BASE } from '../accounts.mjs'

const { admin } = readAccounts()
const root = new PocketBase(URL_BASE)
await root
  .collection('_superusers')
  .authWithPassword(admin.email, admin.password)

let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && `  (${detail})`}`)
}
const status = (promise) =>
  promise.then(
    () => 200,
    (error) => error.status,
  )

const run = randomBytes(4).toString('hex')
const created = []

async function account(tag) {
  const email = `check-${tag}-${run}@example.com`
  const password = randomBytes(12).toString('base64url')
  const record = await root
    .collection('users')
    .create({ email, password, passwordConfirm: password })
  const pb = new PocketBase(URL_BASE)
  pb.autoCancellation(false)
  await pb.collection('users').authWithPassword(email, password)
  created.push(record.id)
  return pb
}

const form = (owner, text, extra = {}) => {
  const data = new FormData()
  data.set('name', '검사 도면')
  if (owner) data.set('owner', owner)
  data.set('document', new File([text], 'plan.json', { type: 'application/json' }))
  for (const [key, value] of Object.entries(extra)) data.set(key, value)
  return data
}

const fetchFile = async (record, token) => {
  const url = root.files.getURL(record, record.document, token ? { token } : {})
  const response = await fetch(url)
  return { status: response.status, text: await response.text() }
}

try {
  const a = await account('a')
  const b = await account('b')
  const anon = new PocketBase(URL_BASE)
  const aId = a.authStore.record.id
  const bId = b.authStore.record.id
  const body = JSON.stringify({ format: 'mystery-plan', note: '한글 본문' }, null, 2)

  const mine = await a.collection('projects').create(form(aId, body, { version: '99' }))
  check('새 기록의 버전은 클라이언트 값과 무관하게 1', mine.version === 1, `v${mine.version}`)

  const own = await fetchFile(mine, await a.files.getToken())
  check('소유자는 파일을 받고 내용이 같다', own.status === 200 && own.text === body)

  check('토큰 없는 파일 주소는 거절', (await fetchFile(mine)).status === 404)
  check(
    '다른 계정의 파일 토큰은 거절',
    (await fetchFile(mine, await b.files.getToken())).status === 404,
  )
  check('다른 계정 목록에 보이지 않음', (await b.collection('projects').getFullList()).length === 0)
  check('비로그인 목록은 비어 있음', (await anon.collection('projects').getFullList()).length === 0)
  check('다른 계정의 조회 거절', (await status(b.collection('projects').getOne(mine.id))) === 404)
  check(
    '다른 계정의 수정 거절',
    (await status(b.collection('projects').update(mine.id, { name: 'x', baseVersion: 1 }))) === 404,
  )
  check('다른 계정의 삭제 거절', (await status(b.collection('projects').delete(mine.id))) === 404)
  check('비로그인 업로드 거절', (await status(anon.collection('projects').create(form(aId, body)))) === 400)
  check('남의 이름으로 업로드 거절', (await status(b.collection('projects').create(form(aId, body)))) === 400)
  check(
    '소유자 넘기기 거절',
    (await status(a.collection('projects').update(mine.id, { owner: bId, baseVersion: 1 }))) === 404,
  )

  const second = await a.collection('projects').update(mine.id, form(null, body, { baseVersion: '1' }))
  check('최신 번호로 저장하면 버전 2', second.version === 2, `v${second.version}`)
  check(
    '옛 번호로 저장하면 409',
    (await status(a.collection('projects').update(mine.id, { name: '덮어쓰기', baseVersion: 1 }))) === 409,
  )
  check(
    '번호 없이 저장하면 409',
    (await status(a.collection('projects').update(mine.id, { name: '덮어쓰기' }))) === 409,
  )
  check(
    '버전 값 직접 조작은 무시',
    (await a.collection('projects').update(mine.id, { version: 50, baseVersion: 2 })).version === 3,
  )

  const race = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      status(a.collection('projects').update(mine.id, { name: `동시 ${i}`, baseVersion: 3 })),
    ),
  )
  const won = race.filter((s) => s === 200).length
  const lost = race.filter((s) => s === 409).length
  check('같은 번호의 동시 저장 8건 중 하나만 통과', won === 1 && lost === 7, race.join(','))

  check(
    'JSON이 아닌 파일 거절',
    (await status(a.collection('projects').create(form(aId, '\x89PNG\r\n\x1a\n\0\0\0\rIHDR')))) === 400,
  )

  // 5,000개 물건에 해당하는 큰 본문. 형식 판별이 파일 앞부분만 보고도 통하는지 본다.
  const big = JSON.stringify(
    {
      format: 'mystery-plan',
      objects: Array.from({ length: 60000 }, (_, i) => ({ id: `o${i}`, name: '물건', x: i, y: i })),
    },
    null,
    2,
  )
  const bigMb = (new Blob([big]).size / 1024 / 1024).toFixed(1)
  const large = await a.collection('projects').create(form(aId, big))
  const back = await fetchFile(large, await a.files.getToken())
  check('큰 JSON 올리고 그대로 받기', back.text === big, `${bigMb} MB`)

  const over = `{"pad":"${'x'.repeat(21 * 1024 * 1024)}"}`
  check('20MB 초과 거절', (await status(a.collection('projects').create(form(aId, over)))) === 400)

  check(
    '기록이 남은 사용자는 지워지지 않음',
    (await status(root.collection('users').delete(aId))) === 400,
  )

  console.log('\n--- 기본 설정(참고) ---')
  const users = await root.collections.getOne('users')
  console.log('users.createRule (""이면 누구나 가입):', JSON.stringify(users.createRule))
  console.log('users.authRule (""이면 미인증 메일도 로그인):', JSON.stringify(users.authRule))
  console.log('비밀번호 최소 길이:', users.fields.find((f) => f.name === 'password').min)
  console.log('로그인 토큰 유효 시간(초):', users.authToken.duration)
  console.log('구글 등 OAuth2 사용:', users.oauth2.enabled)
  const settings = await root.settings.getAll()
  console.log('요청 속도 제한 사용:', settings.rateLimits.enabled)
  console.log('SMTP 사용:', settings.smtp.enabled)
  console.log('S3 저장소 사용:', settings.s3.enabled)
  console.log('자동 백업 일정:', JSON.stringify(settings.backups.cron))
} finally {
  for (const id of created) {
    const filter = root.filter('owner = {:id}', { id })
    for (const record of await root.collection('projects').getFullList({ filter })) {
      await root.collection('projects').delete(record.id)
    }
    await root.collection('users').delete(id)
  }
}

console.log(failed ? `\n실패 ${failed}건` : '\n모두 통과')
process.exit(failed ? 1 : 0)
