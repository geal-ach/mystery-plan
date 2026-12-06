/// <reference path="../pb_data/types.d.ts" />

// version은 서버만 정한다. 새 기록은 1이고, 고칠 때마다 1씩 오른다.
// 고치는 요청은 자기가 받아 본 번호(baseVersion)를 함께 보내야 하며,
// 그사이에 다른 저장이 있었으면 409로 거절해 덮어쓰지 않는다.
// 관리자 화면에서의 수정은 막지 않는다.

// 무료 계정(만료된 구독 포함)은 도면을 FREE_LIMIT개까지만 새로 만들 수 있다.
// 이미 있는 도면을 고치는 것과 읽기·지우기는 등급과 개수에 상관없다. 개수를 센 뒤 만드는
// 사이에 다른 요청이 끼어들지 못하도록 한 트랜잭션에 묶는다. 관리자는 가리지 않는다.
// (핸들러는 서로 격리되어 바깥 변수를 쓸 수 없어 판정을 각각 불러온다.)

onRecordCreateRequest((e) => {
  if (e.hasSuperuserAuth()) {
    e.record.set('version', 1)
    return e.next()
  }
  const plan = require(`${__hooks}/plan.js`)
  const app = e.app
  app.runInTransaction((txApp) => {
    const user = txApp.findRecordById('users', e.auth.id)
    const count = txApp.countRecords('projects', $dbx.hashExp({ owner: e.auth.id }))
    if (!plan.paid(user) && count >= plan.FREE_LIMIT) {
      throw new ForbiddenError('Free limit reached.')
    }
    e.record.set('version', 1)
    e.app = txApp
    e.next()
  })
  e.app = app
}, 'projects')

onRecordUpdateRequest((e) => {
  if (e.hasSuperuserAuth()) return e.next()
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
