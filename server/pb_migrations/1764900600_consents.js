/// <reference path="../pb_data/types.d.ts" />

// 약관과 개인정보처리방침 동의 기록. 동의한 판(version)과 시각, 경로(source)를 남긴다.
// 서버 훅만 읽고 쓴다(모든 규칙이 잠김). 계정을 지우면 함께 지운다.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    app.save(
      new Collection({
        type: 'base',
        name: 'consents',
        fields: [
          { name: 'user', type: 'relation', required: true, maxSelect: 1, collectionId: users.id, cascadeDelete: true },
          // 동의한 약관의 판. pb_hooks/consent.js의 TERMS_VERSION과 같은 값이다.
          { name: 'version', type: 'text', required: true, max: 20 },
          // email(이메일 가입), google(구글 첫 로그인), existing(이전부터 있던 계정), renewal(약관 개정 뒤)
          { name: 'source', type: 'text', required: true, max: 20 },
          { name: 'created', type: 'autodate', onCreate: true },
        ],
        indexes: ['CREATE UNIQUE INDEX idx_consents_user_version ON consents (user, version)'],
      }),
    )
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('consents'))
  },
)
