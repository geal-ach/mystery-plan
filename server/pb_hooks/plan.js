// 이용 등급의 판정. 등급이 비어 있거나 모르는 값이면 무료다.
// 월 구독은 만료 시각이 지금보다 뒤일 때만 유료다. 만료된 구독은 무료와 같다.

// 무료 계정이 클라우드에 새로 저장할 수 있는 도면의 수
const FREE_LIMIT = 2

function tierOf(user) {
  const tier = user.getString('plan')
  return tier === 'lifetime' || tier === 'monthly' ? tier : 'free'
}

function expiresOf(user) {
  const raw = String(user.get('planExpires') || '')
  return raw ? raw : null
}

// 평생 이용권이거나 만료 전의 월 구독이다.
function paid(user) {
  const tier = tierOf(user)
  if (tier === 'lifetime') return true
  if (tier !== 'monthly') return false
  const raw = expiresOf(user)
  if (!raw) return false
  const at = Date.parse(raw.replace(' ', 'T'))
  return !isNaN(at) && at > Date.now()
}

function describe(user) {
  return { tier: tierOf(user), expires: expiresOf(user), paid: paid(user), freeLimit: FREE_LIMIT }
}

// 달력 기준으로 months개월을 더한다. 날짜는 한국 시간(Asia/Seoul, UTC+9, 서머타임 없음)으로
// 세고 시각은 그대로 둔다. 더한 달에 없는 날이면 그 달의 마지막 날로 맞춘다.
// 예: 1월 31일 + 1개월 = 2월 28일(윤년은 29일).
const KST_MS = 9 * 60 * 60 * 1000

function addMonths(date, months) {
  // 한국 시간의 달력 값을 UTC getter로 읽도록 9시간 밀어서 계산하고 되돌린다.
  const kst = new Date(date.getTime() + KST_MS)
  const index = kst.getUTCFullYear() * 12 + kst.getUTCMonth() + months
  const year = Math.floor(index / 12)
  const month = index % 12
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const moved = Date.UTC(
    year,
    month,
    Math.min(kst.getUTCDate(), last),
    kst.getUTCHours(),
    kst.getUTCMinutes(),
    kst.getUTCSeconds(),
    kst.getUTCMilliseconds(),
  )
  return new Date(moved - KST_MS)
}

module.exports = { FREE_LIMIT, tierOf, paid, describe, addMonths, expiresOf }
