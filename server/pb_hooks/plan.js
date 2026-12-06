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

module.exports = { FREE_LIMIT, tierOf, paid, describe }
