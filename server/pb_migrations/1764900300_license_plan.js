/// <reference path="../pb_data/types.d.ts" />

// 이용 등급: free(무료), lifetime(평생 이용권), monthly(월 구독, planExpires까지).
// 비어 있으면 무료다. 등급은 관리자 화면에서만 바꾼다. 가입·수정 요청에
// 등급 값이 실려 오면 규칙이 거절한다.
const LOCK = '@request.body.plan:isset = false && @request.body.planExpires:isset = false'

const ruleOf = (rule) => (rule === null ? null : String(rule))
const unlock = (rule) => {
  const text = ruleOf(rule)
  if (text === null || text === LOCK) return text === LOCK ? '' : null
  return text.replace(` && ${LOCK}`, '').replace(/^\((.*)\)$/, '$1')
}

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    users.fields.add(
      new SelectField({ name: 'plan', values: ['free', 'lifetime', 'monthly'], maxSelect: 1 }),
      new DateField({ name: 'planExpires' }),
    )
    // 규칙은 문자열 포인터라 null(잠김)과 빈 문자열(누구나)을 구분해 읽는다.
    const create = ruleOf(users.createRule)
    const update = ruleOf(users.updateRule)
    users.createRule = create ? `(${create}) && ${LOCK}` : create === '' ? LOCK : null
    users.updateRule = update ? `(${update}) && ${LOCK}` : update === '' ? LOCK : null
    app.save(users)
    app.db().newQuery("UPDATE users SET plan = 'free' WHERE plan = '' OR plan IS NULL").execute()
  },
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    users.fields.removeByName('plan')
    users.fields.removeByName('planExpires')
    users.createRule = unlock(users.createRule)
    users.updateRule = unlock(users.updateRule)
    app.save(users)
  },
)
