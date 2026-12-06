/// <reference path="../pb_data/types.d.ts" />

// 후원 코드를 만들고 쓰는 곳. 코드는 대문자로 저장하고, 비워 두고 만들면 무작위로 정한다.
// 월 구독 코드는 기간(months)이 있어야 한다.

onRecordCreate((e) => {
  const tier = e.record.getString('tier')
  if (tier === 'monthly' && e.record.getInt('months') < 1) {
    throw new BadRequestError('Monthly codes need months.')
  }
  if (tier === 'lifetime') e.record.set('months', 0)
  let code = e.record.getString('code').trim().toUpperCase()
  if (!code) {
    // 헷갈리는 글자(0 O 1 I)를 빼고 4자씩 세 묶음으로 만든다.
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    code = [0, 1, 2].map(() => $security.randomStringWithAlphabet(4, letters)).join('-')
  }
  e.record.set('code', code)
  e.next()
}, 'codes')

// 코드를 넣어 이 계정의 등급을 올린다. 이유는 응답의 reason으로 알린다.
//   404 unknown: 없는 코드, 409 used: 이미 쓴 코드, 409 already: 이미 그 등급 이상
routerAdd(
  'POST',
  '/api/app/redeem',
  (e) => {
    const plan = require(`${__hooks}/plan.js`)
    const body = e.requestInfo().body
    const code = String(body.code || '').trim().toUpperCase()
    if (!code) return e.json(400, { reason: 'empty' })

    let result
    e.app.runInTransaction((tx) => {
      let entry
      try {
        entry = tx.findFirstRecordByData('codes', 'code', code)
      } catch (_) {
        result = { status: 404, body: { reason: 'unknown' } }
        return
      }
      if (entry.getString('usedBy')) {
        result = { status: 409, body: { reason: 'used' } }
        return
      }
      const user = tx.findRecordById('users', e.auth.id)
      const tier = entry.getString('tier')
      // 이미 평생 이용권이거나, 유효한 월 구독이 월 구독 코드를 넣으면 올라가지 않는다.
      if (plan.tierOf(user) === 'lifetime' || (tier === 'monthly' && plan.paid(user))) {
        result = { status: 409, body: { reason: 'already' } }
        return
      }
      user.set('plan', tier)
      if (tier === 'monthly') {
        const until = new Date()
        until.setUTCMonth(until.getUTCMonth() + entry.getInt('months'))
        user.set('planExpires', until.toISOString().replace('T', ' '))
      } else {
        user.set('planExpires', '')
      }
      tx.save(user)
      entry.set('usedBy', user.id)
      entry.set('usedAt', new Date().toISOString().replace('T', ' '))
      tx.save(entry)
      result = { status: 200, body: { plan: plan.describe(user) } }
    })
    return e.json(result.status, result.body)
  },
  $apis.requireAuth('users'),
)
