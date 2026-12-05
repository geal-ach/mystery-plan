// 기기와 로그인 세션. 훅마다 따로 실행되므로 require로 불러 쓴다.
const MAX_DEVICES = 3
// 같은 기기의 탭들이 동시에 토큰을 갱신해도 끊기지 않게 몇 개를 함께 인정한다.
const KEPT_TOKENS = 5

const hash = (token) => $security.sha256(String(token).replace(/^bearer\s+/i, ''))

const tokensOf = (device) => JSON.parse(device.getString('tokens') || '[]') || []

const activeCount = (app, userId) =>
  app.findRecordsByFilter('devices', 'user = {:user} && active = true', '', 0, 0, { user: userId }).length

/** 요청의 토큰이 속한 기기. 로그아웃했거나 해제했으면 null이다. */
function sessionOf(app, userId, token) {
  const found = app.findRecordsByFilter(
    'devices',
    'user = {:user} && tokens ~ {:hash}',
    '',
    1,
    0,
    { user: userId, hash: hash(token) },
  )
  return found.length ? found[0] : null
}

/** 로그인·갱신으로 발급한 토큰을 기기에 묶는다. 자리가 있으면 등록한다. */
function issue(app, userId, deviceId, name, token) {
  app.runInTransaction((tx) => {
    const found = tx.findRecordsByFilter('devices', 'user = {:user} && deviceId = {:device}', '', 1, 0, {
      user: userId,
      device: deviceId,
    })
    let device = found[0]
    if (!device) {
      device = new Record(tx.findCollectionByNameOrId('devices'))
      device.set('user', userId)
      device.set('deviceId', deviceId)
    }
    if (!device.getBool('active')) {
      device.set('active', activeCount(tx, userId) < MAX_DEVICES)
    }
    device.set('name', name)
    const next = tokensOf(device).filter((h) => h !== hash(token))
    next.push(hash(token))
    device.set('tokens', next.slice(-KEPT_TOKENS))
    tx.save(device)
  })
}

module.exports = { MAX_DEVICES, activeCount, sessionOf, issue }
