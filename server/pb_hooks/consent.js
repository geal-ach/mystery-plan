// 약관 동의. 훅마다 따로 실행되므로 require로 불러 쓴다.
// 약관이나 방침을 고쳐 다시 동의를 받으려면 이 값을 바꾼다. src/legal/*.md의 시행일과 맞춘다.
const TERMS_VERSION = '2026-12-08'

/** 이 계정이 지금 판의 약관에 동의했는지 */
function has(app, userId) {
  return (
    app.findRecordsByFilter('consents', 'user = {:user} && version = {:version}', '', 1, 0, {
      user: userId,
      version: TERMS_VERSION,
    }).length > 0
  )
}

/** 동의를 기록한다. 이미 했으면 그대로 둔다. */
function record(app, userId, source) {
  if (has(app, userId)) return
  const entry = new Record(app.findCollectionByNameOrId('consents'))
  entry.set('user', userId)
  entry.set('version', TERMS_VERSION)
  entry.set('source', source)
  app.save(entry)
}

/** 처음 하는 동의의 경로. 구글로 만든 계정이면 google, 이전부터 있던 계정이면 existing, 그다음부터는 renewal이다. */
function sourceOf(app, userId) {
  const before = app.findRecordsByFilter('consents', 'user = {:user}', '', 1, 0, { user: userId })
  if (before.length) return 'renewal'
  const linked = app.findRecordsByFilter('_externalAuths', 'recordRef = {:user}', '', 1, 0, { user: userId })
  return linked.length ? 'google' : 'existing'
}

module.exports = { TERMS_VERSION, has, record, sourceOf }
