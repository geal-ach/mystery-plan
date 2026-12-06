// 이용 등급의 판정. 등급이 비어 있거나 모르는 값이면 무료다.
// 월 구독은 만료 시각이 지금보다 뒤일 때만 이용권이다.

function tierOf(user) {
  const tier = user.getString('plan')
  return tier === 'lifetime' || tier === 'monthly' ? tier : 'free'
}

function expiresOf(user) {
  const raw = String(user.get('planExpires') || '')
  return raw ? raw : null
}

function canSave(user) {
  const tier = tierOf(user)
  if (tier === 'lifetime') return true
  if (tier !== 'monthly') return false
  const raw = expiresOf(user)
  if (!raw) return false
  const at = Date.parse(raw.replace(' ', 'T'))
  return !isNaN(at) && at > Date.now()
}

function describe(user) {
  return { tier: tierOf(user), expires: expiresOf(user), canSave: canSave(user) }
}

module.exports = { tierOf, canSave, describe }
