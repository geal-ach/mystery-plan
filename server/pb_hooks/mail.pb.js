/// <reference path="../pb_data/types.d.ts" />

// PocketBase의 재설정 메일은 관리자 화면 주소를 가리킨다. 링크를 앱의
// 비밀번호 재설정 화면으로 바꾼다. 앱 주소는 환경 변수 APP_ORIGIN으로 주며,
// 없으면 개발 서버 주소다. 토큰은 # 뒤에 둬서 앱 서버 기록에 남지 않는다.
onMailerRecordPasswordResetSend((e) => {
  const origin = String($os.getenv('APP_ORIGIN') || 'http://localhost:5173').replace(/\/+$/, '')
  const link = origin + '/#/reset-password/' + e.meta.token
  e.message.subject = '[MYSTERY PLAN] 비밀번호 재설정'
  e.message.html =
    '<p>안녕하세요,</p>' +
    '<p>아래 링크에서 새 비밀번호를 정할 수 있습니다.</p>' +
    '<p><a href="' + link + '">비밀번호 재설정</a></p>' +
    '<p>직접 요청하지 않았다면 이 메일을 무시해 주세요. 비밀번호는 바뀌지 않습니다.</p>'
  e.next()
}, 'users')
