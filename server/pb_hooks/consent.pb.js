/// <reference path="../pb_data/types.d.ts" />

// 이메일로 가입할 때는 동의(agree)가 실려 와야 하고, 만든 계정에 동의를 기록한다.
// 구글 로그인으로 만든 계정은 이 요청을 거치지 않으므로 동의가 비어 있고,
// 앱이 동의 화면을 띄워 아래 /api/app/consent로 받는다.
onRecordCreateRequest((e) => {
  const agree = e.requestInfo().body.agree
  if (agree !== true && agree !== 'true') {
    throw new BadRequestError('Consent is required.')
  }
  e.next()
  require(`${__hooks}/consent.js`).record(e.app, e.record.id, 'email')
}, 'users')

// 약관과 개인정보처리방침에 동의한다. 동의하기 전의 계정은 이 경로와 세션 확인,
// 로그아웃 말고는 어떤 요청도 할 수 없다(auth.pb.js).
routerAdd(
  'POST',
  '/api/app/consent',
  (e) => {
    const consent = require(`${__hooks}/consent.js`)
    const agree = e.requestInfo().body.agree
    if (agree !== true && agree !== 'true') return e.json(400, { reason: 'empty' })
    consent.record(e.app, e.auth.id, consent.sourceOf(e.app, e.auth.id))
    return e.noContent(204)
  },
  $apis.requireAuth('users'),
)
