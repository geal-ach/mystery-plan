// 인증·기기·세션 검사. 서버를 띄운 뒤 관리자 계정을 환경 변수로 주고 돌린다.
//   PB_ADMIN_EMAIL=... PB_ADMIN_PASSWORD=... npm run server:test
// 검사 중에는 속도 제한을 잠시 끄고, 끝나면 되돌리며 검사 계정을 지운다.
import { randomBytes } from 'node:crypto'
import PocketBase from 'pocketbase'

const URL_BASE = process.env.PB_URL ?? 'http://127.0.0.1:8090'
const root = new PocketBase(URL_BASE)
await root
  .collection('_superusers')
  .authWithPassword(process.env.PB_ADMIN_EMAIL, process.env.PB_ADMIN_PASSWORD)

let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && `  (${detail})`}`)
}
const status = (promise) => promise.then(() => 200, (error) => error.status)

const email = `check-${randomBytes(4).toString('hex')}@example.com`
const password = randomBytes(12).toString('base64url')

const client = (device) => {
  const pb = new PocketBase(URL_BASE)
  pb.autoCancellation(false)
  pb.beforeSend = (url, options) => {
    if (device) options.headers = { ...options.headers, 'X-Device-Id': device, 'X-Device-Name': device }
    return { url, options }
  }
  return pb
}
const login = async (device) => {
  const pb = client(device)
  await pb.collection('users').authWithPassword(email, password)
  return pb
}
const session = (pb) => pb.send('/api/app/session', { method: 'POST' })
const projects = (pb) => status(pb.collection('projects').getList())
const withToken = (token) => {
  const pb = client()
  pb.authStore.save(token, null)
  return pb
}

const { rateLimits } = await root.settings.getAll()
check('속도 제한이 켜져 있음', rateLimits.enabled)
let userId
try {
  await root.settings.update({ rateLimits: { ...rateLimits, enabled: false } })
  userId = (await client().collection('users').create({ email, password, passwordConfirm: password, verified: false, agree: true })).id
  check('메일 미확인 계정은 로그인 거절', (await status(login('device-aaaa'))) === 403)
  check(
    '스스로 확인 처리하는 가입 거절',
    (await status(client().collection('users').create({ email: `x${email}`, password, passwordConfirm: password, verified: true, agree: true }))) === 400,
  )
  await root.collection('users').update(userId, { verified: true })
  check('기기 식별값 없는 로그인 거절', (await status(login())) === 400)

  const [a, b, c] = [await login('device-aaaa'), await login('device-bbbb'), await login('device-cccc')]
  check('세 대까지 등록', (await session(c)).devices.length === 3)
  check('이메일 가입은 동의가 있어야 함', (await status(client().collection('users').create({ email: `y${email}`, password, passwordConfirm: password }))) === 400)
  check('이메일 가입의 동의가 서버에 남음', (await session(a)).consented && (await root.collection('consents').getFullList({ filter: root.filter('user = {:u}', { u: userId }) })).some((r) => r.source === 'email'))
  for (const record of await root.collection('consents').getFullList({ filter: root.filter('user = {:u}', { u: userId }) })) {
    await root.collection('consents').delete(record.id)
  }
  check('동의 전에는 동의 여부만 보임', (await session(a)).consented === false)
  check('동의 전에는 서비스 요청이 막힘', (await projects(a)) === 403)
  check('동의 없이 동의 요청은 거절', (await status(a.send('/api/app/consent', { method: 'POST', body: {} }))) === 400)
  check('동의하면 기록이 남고 열림', (await status(a.send('/api/app/consent', { method: 'POST', body: { agree: true } }))) === 200 && (await projects(a)) === 200 && (await session(a)).consented)
  check('동의를 두 번 보내도 기록은 하나', (await status(a.send('/api/app/consent', { method: 'POST', body: { agree: true } }))) === 200 && (await root.collection('consents').getFullList({ filter: root.filter('user = {:u}', { u: userId }) })).length === 1)
  const d = await login('device-dddd')
  const blocked = await session(d)
  check('네 번째 기기는 등록되지 않음', !blocked.registered && blocked.devices.length === 3)
  check('미등록 기기는 데이터에 접근 불가', (await projects(d)) === 403)
  check('등록 기기는 접근 가능', (await projects(a)) === 200)
  check('미등록 기기는 후원 코드를 등록할 수 없음', (await status(d.send('/api/app/redeem', { method: 'POST', body: { code: 'NOPE-NOPE' } }))) === 403)
  check('등록 기기는 후원 코드 요청이 통함(없는 코드는 404)', (await status(a.send('/api/app/redeem', { method: 'POST', body: { code: 'NOPE-NOPE' } }))) === 404)
  check('devices 컬렉션 직접 접근 불가', (await status(a.collection('devices').getList())) === 403)

  const target = blocked.devices.find((x) => x.name === 'device-bbbb')
  await d.send(`/api/app/devices/${target.id}`, { method: 'DELETE' })
  check('해제된 기기의 토큰은 즉시 거절', (await projects(b)) === 401)
  check('해제된 토큰은 갱신도 불가', (await status(b.collection('users').authRefresh())) === 401)
  check('자리가 나면 대기 기기가 등록', (await session(d)).registered && (await projects(d)) === 200)

  const old = a.authStore.token
  await new Promise((r) => setTimeout(r, 1100))
  await a.collection('users').authRefresh()
  check('갱신 뒤 이전 토큰도 로그아웃 전에는 유효', (await projects(withToken(old))) === 200)
  const latest = a.authStore.token
  await a.send('/api/app/logout', { method: 'POST' })
  check('로그아웃한 토큰 거절', (await projects(withToken(latest))) === 401)
  check('같은 기기의 이전 토큰도 거절', (await projects(withToken(old))) === 401)
  check('로그아웃한 토큰으로 파일 토큰 발급 불가', (await status(withToken(latest).files.getToken())) !== 200 || !(await withToken(latest).files.getToken()))
  check('다른 기기의 세션은 유지', (await projects(c)) === 200)
  check('같은 기기는 다시 로그인 가능', (await session(await login('device-aaaa'))).registered)
} finally {
  await root.settings.update({ rateLimits })
  for (const record of await root.collection('users').getFullList({ filter: root.filter('email ~ {:e}', { e: email }) })) {
    await root.collection('users').delete(record.id)
  }
}

const codes = []
for (let i = 0; i < 12; i += 1) codes.push(await status(client('device-rate').collection('users').authWithPassword(email, 'wrong-password')))
check('로그인 반복은 429', codes.includes(429), codes.join(','))
const signups = []
for (let i = 0; i < 7; i += 1) signups.push(await status(client().collection('users').create({ email: 'bad' })))
check('가입 반복은 429', signups.includes(429), signups.join(','))

console.log(failed ? `\n실패 ${failed}건` : '\n모두 통과')
process.exit(failed ? 1 : 0)
