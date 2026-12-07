/// <reference path="../pb_data/types.d.ts" />

// 공지사항. 읽기는 로그인한 사용자 누구나, 쓰기(만들기·고치기·지우기)는 관리자
// 화면에서만 한다(규칙이 null이면 관리자만 된다). 홈 화면의 공지 단에 날짜 순으로 보인다.
migrate(
  (app) => {
    const signedIn = '@request.auth.id != ""'
    app.save(
      new Collection({
        type: 'base',
        name: 'notices',
        listRule: signedIn,
        viewRule: signedIn,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: 'title', type: 'text', required: true, max: 200 },
          { name: 'body', type: 'text', max: 5000 },
          { name: 'date', type: 'date', required: true },
          { name: 'created', type: 'autodate', onCreate: true },
        ],
        indexes: ['CREATE INDEX idx_notices_date ON notices (date)'],
      }),
    )
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('notices'))
  },
)
