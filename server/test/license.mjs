// 이용 등급·무료 저장 한도·후원 코드 검사. 서버를 띄운 뒤 관리자 계정을 환경 변수로 주고 돌린다.
//   PB_ADMIN_EMAIL=... PB_ADMIN_PASSWORD=... npm run server:test:license
// 검사 중에는 속도 제한을 잠시 끄고(마지막 항목에서 켜서 확인), 끝나면 되돌리며 검사 계정과 코드를 지운다.
import { randomBytes } from 'node:crypto'
import PocketBase from 'pocketbase'

const URL_BASE = process.env.PB_URL ?? 'http://127.0.0.1:8090'
const tag = randomBytes(4).toString('hex')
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
const reasonOf = (promise) =>
  promise.then(() => 'ok', (error) => `${error.status}:${error.response?.reason ?? ''}`)

const days = (n) => new Date(Date.now() + n * 864e5).toISOString().replace('T', ' ')
const created = { users: [], codes: [], projects: [] }

const makeUser = async (name) => {
  const email = `lic-${name}-${tag}@example.com`
  const password = randomBytes(12).toString('base64url')
  const record = await root
    .collection('users')
    .create({ email, password, passwordConfirm: password, verified: true, agree: true })
  created.users.push(record.id)
  const pb = new PocketBase(URL_BASE)
  pb.autoCancellation(false)
  pb.beforeSend = (url, options) => {
    options.headers = { ...options.headers, 'X-Device-Id': `device-${name}-${tag}`, 'X-Device-Name': name }
    return { url, options }
  }
  await pb.collection('users').authWithPassword(email, password)
  return { id: record.id, email, password, pb }
}
const plan = (user) => user.pb.send('/api/app/session', { method: 'POST' }).then((s) => s.plan)
const setPlan = (user, fields) => root.collection('users').update(user.id, { planExpires: '', ...fields })
const form = (owner, name = 'x') => {
  const f = new FormData()
  f.append('name', name)
  f.append('owner', owner)
  f.append('document', new File(['{}'], 'document.json', { type: 'application/json' }))
  return f
}
const save = async (user) => {
  const record = await user.pb.collection('projects').create(form(user.id))
  created.projects.push(record.id)
  return record
}
const makeCode = async (fields) => {
  const record = await root.collection('codes').create(fields)
  created.codes.push(record.id)
  return record
}

const { rateLimits } = await root.settings.getAll()
try {
  await root.settings.update({ rateLimits: { ...rateLimits, enabled: false } })

  // 등급
  const anon = new PocketBase(URL_BASE)
  const probe = `lic-probe-${tag}@example.com`
  check(
    '가입 때 등급 지정 거절',
    (await status(anon.collection('users').create({ email: probe, password: 'password-123', passwordConfirm: 'password-123', plan: 'lifetime', agree: true }))) === 400,
  )
  const free = await makeUser('free')
  check('새 계정은 무료', (await plan(free)).tier === 'free' && !(await plan(free)).paid)
  const self = await status(free.pb.collection('users').update(free.id, { plan: 'lifetime' }))
  check('본인이 등급을 고치는 요청 거절', self === 400 || self === 404, String(self))

  // 무료 저장 한도
  const first = await save(free)
  await save(free)
  check('무료: 2개까지 새로 저장', true)
  check('무료: 3번째 새 도면은 403', (await status(save(free))) === 403)
  check('무료: 한도에 닿아도 올린 도면 고치기', (await status(free.pb.collection('projects').update(first.id, { name: 'y', baseVersion: 1 }))) === 200)
  check('무료: 한도에 닿아도 열기', (await status(free.pb.collection('projects').getOne(first.id))) === 200)
  await free.pb.collection('projects').delete(first.id)
  check('무료: 지우면 다시 새로 저장', (await status(save(free))) === 200)

  // 유료는 개수 제한이 없다.
  await setPlan(free, { plan: 'lifetime' })
  check('평생 이용권 판정', (await plan(free)).paid)
  check('평생 이용권: 3개째 저장', (await status(save(free))) === 200)
  await setPlan(free, { plan: 'monthly', planExpires: days(1) })
  check('만료 전 월 구독 판정', (await plan(free)).paid)
  check('만료 전 월 구독: 4개째 저장', (await status(save(free))) === 200)
  // 만료된 구독은 무료와 같다.
  await setPlan(free, { plan: 'monthly', planExpires: days(-1) })
  check('만료된 월 구독은 유료 아님', !(await plan(free)).paid)
  check('만료된 구독: 새 도면은 403', (await status(save(free))) === 403)
  const mine = (await free.pb.collection('projects').getList(1, 1)).items[0]
  check('만료된 구독: 올린 도면 고치기', (await status(free.pb.collection('projects').update(mine.id, { name: 'z', baseVersion: mine.version }))) === 200)
  check('만료된 구독: 열기', (await status(free.pb.collection('projects').getOne(mine.id))) === 200)
  await setPlan(free, { plan: 'monthly' })
  check('만료일 없는 월 구독은 유료 아님', !(await plan(free)).paid)

  // 후원 코드
  check('일반 계정은 코드 목록을 못 읽음', (await status(free.pb.collection('codes').getList())) === 403)
  check('일반 계정은 코드를 못 만듦', (await status(free.pb.collection('codes').create({ tier: 'lifetime', code: `SELF-${tag}-0001` }))) === 403)
  check('월 구독 코드는 기간이 있어야 함', (await status(root.collection('codes').create({ tier: 'monthly' }))) === 400)
  const lifetimeCode = await makeCode({ tier: 'lifetime' })
  check('코드를 비워 두면 무작위로 정함', /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(lifetimeCode.code), lifetimeCode.code)
  const monthlyCode = await makeCode({ tier: 'monthly', months: 3, code: `m-${tag}-code1` })
  check('코드는 대문자로 저장', monthlyCode.code === `M-${tag}-CODE1`.toUpperCase(), monthlyCode.code)

  const a = await makeUser('a')
  const b = await makeUser('b')
  const redeem = (user, code) => reasonOf(user.pb.send('/api/app/redeem', { method: 'POST', body: { code } }))
  check('없는 코드 거절', (await redeem(a, 'NOPE-NOPE-NOPE')) === '404:unknown')
  check('빈 코드 거절', (await redeem(a, '  ')) === '400:empty')
  check('월 구독 코드 등록(소문자·공백 허용)', (await redeem(a, ` ${monthlyCode.code.toLowerCase()} `)) === 'ok')
  const upgraded = await plan(a)
  const months = (new Date(upgraded.expires.replace(' ', 'T')) - Date.now()) / 864e5
  check('월 구독 등급과 만료일(약 3개월)', upgraded.tier === 'monthly' && upgraded.paid && months > 85 && months < 95, `${months.toFixed(0)}일`)
  const used = await root.collection('codes').getOne(monthlyCode.id)
  check('쓴 코드에 계정과 시각 기록', used.usedBy === a.id && !!used.usedAt)
  check('쓴 코드는 다른 계정도 거절', (await redeem(b, monthlyCode.code)) === '409:used')
  check('쓴 코드는 같은 계정도 거절', (await redeem(a, monthlyCode.code)) === '409:used')
  // 월 구독 코드는 유효한 구독의 만료일에 달력 기준으로 더해 연장한다.
  const stampOf = (iso) => `${iso.replace('T', ' ')}`
  const expiryOf = async (user) => (await plan(user)).expires
  const extend = async (user, from, months) => {
    await setPlan(user, { plan: 'monthly', planExpires: stampOf(from) })
    const code = await makeCode({ tier: 'monthly', months })
    const result = await redeem(user, code.code)
    return `${result} ${(await expiryOf(user))?.slice(0, 19)}`
  }
  const before = upgraded.expires
  const another = await makeCode({ tier: 'monthly', months: 1 })
  check('유효한 월 구독이 월 구독 코드: 연장', (await redeem(a, another.code)) === 'ok')
  const extended = new Date((await expiryOf(a)).replace(' ', 'T'))
  const was = new Date(before.replace(' ', 'T'))
  check(
    '연장은 지금 만료일에 1개월을 더함(오늘부터가 아님)',
    extended.getUTCMonth() === (was.getUTCMonth() + 1) % 12 && extended.getUTCDate() <= was.getUTCDate(),
    `${before.slice(0, 10)} → ${extended.toISOString().slice(0, 10)}`,
  )
  check('12월 15일 + 1개월 = 1월 15일', (await extend(b, '2027-12-15T09:30:00.000Z', 1)) === 'ok 2028-01-15 09:30:00')
  check('1월 31일 + 1개월 = 2월 28일', (await extend(b, '2027-01-31T09:30:00.000Z', 1)) === 'ok 2027-02-28 09:30:00')
  check('윤년 1월 31일 + 1개월 = 2월 29일', (await extend(b, '2028-01-31T09:30:00.000Z', 1)) === 'ok 2028-02-29 09:30:00')
  check('3월 31일 + 1개월 = 4월 30일', (await extend(b, '2027-03-31T00:00:00.000Z', 1)) === 'ok 2027-04-30 00:00:00')
  check('10월 31일 + 4개월 = 2월 말', (await extend(b, '2027-10-31T00:00:00.000Z', 4)) === 'ok 2028-02-29 00:00:00')
  // 한국 시간으로 세므로 UTC 1월 31일 20시(한국 2월 1일 05시)의 한 달 뒤는 3월 1일 05시(UTC 2월 28일 20시)다.
  check('날짜는 한국 시간 기준', (await extend(b, '2027-01-31T20:00:00.000Z', 1)) === 'ok 2027-02-28 20:00:00')
  check('한국 시간 1월 31일 00시 + 1개월 = 2월 28일 00시', (await extend(b, '2027-01-30T15:00:00.000Z', 1)) === 'ok 2027-02-27 15:00:00')
  check('12개월 이상도 달력 기준', (await extend(b, '2027-02-28T00:00:00.000Z', 14)) === 'ok 2028-04-28 00:00:00')
  check('월 구독이 평생 이용권 코드: 올라감', (await redeem(a, lifetimeCode.code)) === 'ok' && (await plan(a)).tier === 'lifetime')
  const third = await makeCode({ tier: 'lifetime' })
  check('평생 이용권 계정이 월 구독 코드: 거절', (await redeem(a, (await makeCode({ tier: 'monthly', months: 1 })).code)) === '409:already')
  check('평생 이용권이 어떤 코드든: 거절', (await redeem(a, third.code)) === '409:already')
  // 만료된 구독은 무료와 같아 다시 올릴 수 있다.
  await setPlan(b, { plan: 'monthly', planExpires: days(-5) })
  // 만료됐거나 구독이 없으면 등록한 날부터 더한다.
  await setPlan(b, { plan: 'monthly', planExpires: days(-5) })
  const lapsed = await makeCode({ tier: 'monthly', months: 2 })
  const nowDay = new Date()
  check('만료된 구독이 월 구독 코드: 오늘부터 더함', (await redeem(b, lapsed.code)) === 'ok' && (await plan(b)).paid)
  const fromToday = new Date((await expiryOf(b)).replace(' ', 'T'))
  const monthGap = (fromToday.getUTCFullYear() - nowDay.getUTCFullYear()) * 12 + fromToday.getUTCMonth() - nowDay.getUTCMonth()
  check('만료 후 등록은 오늘 기준 2개월', monthGap === 2, fromToday.toISOString().slice(0, 10))
  await setPlan(b, { plan: 'free' })
  const fresh = await makeCode({ tier: 'monthly', months: 1 })
  check('무료 계정은 오늘부터 1개월', (await redeem(b, fresh.code)) === 'ok' && (await plan(b)).tier === 'monthly')

  // 동시에 들어와도 한도와 코드는 한 번만 통한다.
  const racer = await makeUser('racer')
  const burst = await Promise.all(Array.from({ length: 6 }, () => status(save(racer))))
  check('동시에 6개를 올려도 무료는 2개만', burst.filter((code) => code === 200).length === 2, burst.join(' '))
  const raceCode = await makeCode({ tier: 'lifetime' })
  const r1 = await makeUser('r1')
  const r2 = await makeUser('r2')
  const raced = await Promise.all([redeem(r1, raceCode.code), redeem(r2, raceCode.code)])
  check('같은 코드를 동시에 넣어도 한 계정만', raced.filter((r) => r === 'ok').length === 1, raced.join(' '))

  // 계정 삭제
  const gone = await makeUser('gone')
  const goneProject = await save(gone)
  const goneCode = await makeCode({ tier: 'lifetime' })
  await redeem(gone, goneCode.code)
  const bystander = await makeUser('bystander')
  const del = (user, body) => reasonOf(user.pb.send('/api/app/delete-account', { method: 'POST', body }))
  check('삭제: 비밀번호 없이 거절', (await del(gone, {})) === '400:password')
  check('삭제: 틀린 비밀번호 거절', (await del(gone, { password: 'wrong-password' })) === '400:password')
  check('삭제: 거절되면 계정이 그대로', (await status(root.collection('users').getOne(gone.id))) === 200)
  check('삭제: 다른 계정의 도면은 건드리지 않음', (await del(bystander, { password: bystander.password })) === 'ok' && (await status(root.collection('projects').getOne(goneProject.id))) === 200)
  check('삭제: 맞는 비밀번호로 삭제', (await del(gone, { password: gone.password })) === 'ok')
  check('삭제: 계정이 지워짐', (await status(root.collection('users').getOne(gone.id))) === 404)
  check('삭제: 클라우드 도면이 지워짐', (await status(root.collection('projects').getOne(goneProject.id))) === 404)
  check('삭제: 기기 등록이 지워짐', (await root.collection('devices').getFullList({ filter: root.filter('user = {:u}', { u: gone.id }) })).length === 0)
  check('삭제: 동의 기록이 지워짐', (await root.collection('consents').getFullList({ filter: root.filter('user = {:u}', { u: gone.id }) })).length === 0)
  check('삭제: 지운 계정의 토큰은 거절', (await status(gone.pb.send('/api/app/session', { method: 'POST' }))) === 401)
  const stranger = await makeUser('stranger')
  check('삭제: 쓴 코드는 계정이 지워져도 다시 못 씀', (await redeem(stranger, goneCode.code)) === '409:used')
  check('삭제: 로그인 안 한 요청은 거절', (await status(new PocketBase(URL_BASE).send('/api/app/delete-account', { method: 'POST', body: {} }))) === 401)

  // 속도 제한은 켜서 확인한다.
  await root.settings.update({ rateLimits: { ...rateLimits, enabled: true } })
  const c = await makeUser('c').catch(() => null)
  const target = c ?? b
  const results = []
  for (let i = 0; i < 8; i += 1) results.push(await redeem(target, `WRONG-${i}-CODE`))
  check('코드 입력 시도는 속도 제한', results.includes('429:') || results.some((r) => r.startsWith('429')), results.join(' '))
} finally {
  await root.settings.update({ rateLimits }).catch(() => {})
  for (const id of created.projects) await root.collection('projects').delete(id).catch(() => {})
  for (const id of created.codes) await root.collection('codes').delete(id).catch(() => {})
  for (const id of created.users) await root.collection('users').delete(id).catch(() => {})
}
process.exit(failed ? 1 : 0)
