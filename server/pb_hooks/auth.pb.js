/// <reference path="../pb_data/types.d.ts" />

// PocketBase 토큰은 서버에 기록이 없어 로그아웃해도 살아 있다. 발급한 토큰을
// 기기에 적어 두고, 적혀 있지 않은 사용자 토큰은 모든 요청에서 거절한다.

onRecordAuthRequest((e) => {
  const headers = e.requestInfo().headers
  const deviceId = String(headers['x_device_id'] || '')
  if (!/^[A-Za-z0-9-]{8,64}$/.test(deviceId)) {
    throw new BadRequestError('Device id is required.')
  }
  // 같은 초에 발급한 토큰은 내용이 같아 기기를 구분할 수 없다. 고유값(jti)을 넣어
  // PocketBase와 같은 열쇠로 다시 서명한다.
  const claims = $security.parseUnverifiedJWT(e.token)
  claims.jti = $security.randomString(24)
  e.token = $security.createJWT(
    claims,
    e.record.tokenKey() + e.record.collection().authToken.secret,
    e.record.collection().authToken.duration,
  )
  require(`${__hooks}/devices.js`).issue(
    e.app,
    e.record.id,
    deviceId,
    String(headers['x_device_name'] || '').slice(0, 100),
    e.token,
  )
  e.next()
}, 'users')

routerUse((e) => {
  if (!e.auth || e.auth.collection().name !== 'users') return e.next()

  const path = e.request.url.path
  const devices = require(`${__hooks}/devices.js`)
  const session = devices.sessionOf(e.app, e.auth.id, e.request.header.get('Authorization'))
  if (!session) throw new UnauthorizedError('Session ended.')
  // 자리가 없어 등록하지 못한 기기는 세션 확인, 기기 해제(자리를 비워 복구하는 길),
  // 로그아웃만 할 수 있다. /api/app/ 아래라도 그 밖의 경로(후원 코드 등록 등)는 막는다.
  const method = e.request.method
  const recovery =
    (method === 'POST' && (path === '/api/app/session' || path === '/api/app/logout')) ||
    (method === 'DELETE' && /^\/api\/app\/devices\/[^/]+$/.test(path))
  if (!session.getBool('active') && !recovery) {
    throw new ForbiddenError('Device is not registered.')
  }
  // 약관에 동의하지 않은 계정은 세션 확인, 동의, 로그아웃, 기기 해제만 할 수 있다.
  const open =
    recovery ||
    (method === 'POST' && path === '/api/app/consent')
  if (!open && !require(`${__hooks}/consent.js`).has(e.app, e.auth.id)) {
    throw new ForbiddenError('Terms must be agreed.')
  }
  e.set('session', session)
  return e.next()
})

// 지금 세션과 등록 기기 목록. 자리가 났으면 이 기기를 등록한다.
routerAdd(
  'POST',
  '/api/app/session',
  (e) => {
    const devices = require(`${__hooks}/devices.js`)
    const current = e.get('session')
    e.app.runInTransaction((tx) => {
      const mine = tx.findRecordById('devices', current.id)
      if (mine.getBool('active') || devices.activeCount(tx, e.auth.id) >= devices.MAX_DEVICES) return
      mine.set('active', true)
      tx.save(mine)
    })
    const list = e.app.findRecordsByFilter('devices', 'user = {:user} && active = true', '-updated', 0, 0, {
      user: e.auth.id,
    })
    return e.json(200, {
      registered: e.app.findRecordById('devices', current.id).getBool('active'),
      consented: require(`${__hooks}/consent.js`).has(e.app, e.auth.id),
      limit: devices.MAX_DEVICES,
      // 등급은 요청마다 서버가 판정한다. 클라이언트가 가진 값은 믿지 않는다.
      plan: require(`${__hooks}/plan.js`).describe(e.app.findRecordById('users', e.auth.id)),
      devices: list.map((d) => ({
        id: d.id,
        name: d.getString('name'),
        updated: d.getString('updated'),
        current: d.id === current.id,
      })),
    })
  },
  $apis.requireAuth('users'),
)

routerAdd(
  'DELETE',
  '/api/app/devices/{id}',
  (e) => {
    const device = e.app.findRecordById('devices', e.request.pathValue('id'))
    if (device.getString('user') !== e.auth.id) throw new NotFoundError()
    e.app.delete(device)
    return e.noContent(204)
  },
  $apis.requireAuth('users'),
)

// 이 기기의 토큰을 모두 무효로 한다. 기기 등록 자리는 남는다.
routerAdd(
  'POST',
  '/api/app/logout',
  (e) => {
    const device = e.get('session')
    if (device.getBool('active')) {
      device.set('tokens', [])
      e.app.save(device)
    } else {
      e.app.delete(device)
    }
    return e.noContent(204)
  },
  $apis.requireAuth('users'),
)

// 새 계정의 이용 등급은 무료다. 등급은 관리자 화면에서만 바꾼다.
onRecordCreate((e) => {
  if (!e.record.getString('plan')) e.record.set('plan', 'free')
  e.next()
}, 'users')
