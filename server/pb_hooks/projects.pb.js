/// <reference path="../pb_data/types.d.ts" />

// version은 서버만 정한다. 새 기록은 1이고, 고칠 때마다 1씩 오른다.
// 고치는 요청은 자기가 받아 본 번호(baseVersion)를 함께 보내야 하며,
// 그사이에 다른 저장이 있었으면 409로 거절해 덮어쓰지 않는다.
// 관리자 화면에서의 수정은 막지 않는다.

// 올리기(만들기·고치기)는 평생 이용권이거나 만료 전의 월 구독일 때만 된다.
// 읽기와 지우기는 등급과 상관없다. 관리자는 가리지 않는다.
// (핸들러는 서로 격리되어 바깥 변수를 쓸 수 없어 판정을 각각 불러온다.)

onRecordCreateRequest((e) => {
  if (!e.hasSuperuserAuth()) {
    const user = e.app.findRecordById('users', e.auth.id)
    if (!require(`${__hooks}/plan.js`).canSave(user)) {
      throw new ForbiddenError('License required.')
    }
  }
  e.record.set('version', 1)
  e.next()
}, 'projects')

onRecordUpdateRequest((e) => {
  if (e.hasSuperuserAuth()) return e.next()
  const user = e.app.findRecordById('users', e.auth.id)
  if (!require(`${__hooks}/plan.js`).canSave(user)) {
    throw new ForbiddenError('License required.')
  }

  const base = Number(e.requestInfo().body.baseVersion)
  const app = e.app
  // 확인과 저장을 한 트랜잭션에 묶어, 동시에 온 두 저장이 모두 통과하지 못하게 한다.
  app.runInTransaction((txApp) => {
    const current = txApp.findRecordById('projects', e.record.id).getInt('version')
    if (current !== base) {
      throw new ApiError(409, 'Version conflict.', {})
    }
    e.record.set('version', current + 1)
    e.app = txApp
    e.next()
  })
  e.app = app
}, 'projects')
