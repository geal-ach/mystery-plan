/// <reference path="../pb_data/types.d.ts" />

// 본인 계정 삭제. 구글 등 외부 로그인 계정은 삭제 확인 문구(confirm)를, 이메일 계정은
// 비밀번호(password)를 다시 받는다. 클라우드 도면은 owner 관계가 연쇄 삭제가 아니라
// 여기서 직접 지우고, 기기 등록·동의 기록·외부 로그인 연결은 계정과 함께 지워진다.
// 후원 코드는 쓴 기록(usedAt)이 남아 있어 계정이 사라져도 다시 쓸 수 없다.
const CONFIRM_PHRASE = '계정 삭제'

routerAdd(
  'POST',
  '/api/app/delete-account',
  (e) => {
    const body = e.requestInfo().body
    const user = e.app.findRecordById('users', e.auth.id)
    const external =
      e.app.findRecordsByFilter('_externalAuths', 'recordRef = {:id}', '', 1, 0, { id: user.id }).length > 0
    if (external) {
      if (String(body.confirm || '') !== CONFIRM_PHRASE) return e.json(400, { reason: 'confirm' })
    } else if (!user.validatePassword(String(body.password || ''))) {
      return e.json(400, { reason: 'password' })
    }

    e.app.runInTransaction((tx) => {
      for (const project of tx.findRecordsByFilter('projects', 'owner = {:id}', '', 0, 0, { id: user.id })) {
        tx.delete(project)
      }
      tx.delete(tx.findRecordById('users', user.id))
    })
    return e.noContent(204)
  },
  $apis.requireAuth('users'),
)
