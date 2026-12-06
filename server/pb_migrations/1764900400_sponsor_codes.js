/// <reference path="../pb_data/types.d.ts" />

// 후원 코드. 관리자 화면에서만 만들고 읽는다(모든 규칙이 잠김). 앱은
// POST /api/app/redeem으로만 쓴다. 코드는 한 번 쓰면 잠기고 쓴 계정과 시각이 남는다.
const LABEL = 'POST /api/app/redeem'

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    app.save(
      new Collection({
        type: 'base',
        name: 'codes',
        fields: [
          // 비워 두고 만들면 pb_hooks/codes.pb.js가 무작위로 정한다.
          { name: 'code', type: 'text', required: true, min: 8, max: 64 },
          { name: 'tier', type: 'select', required: true, maxSelect: 1, values: ['lifetime', 'monthly'] },
          // 월 구독일 때의 기간(개월)
          { name: 'months', type: 'number', onlyInt: true, min: 1, max: 120 },
          { name: 'usedBy', type: 'relation', maxSelect: 1, collectionId: users.id, cascadeDelete: false },
          { name: 'usedAt', type: 'date' },
          { name: 'created', type: 'autodate', onCreate: true },
        ],
        indexes: ['CREATE UNIQUE INDEX idx_codes_code ON codes (code)'],
      }),
    )

    const settings = app.settings()
    settings.rateLimits.rules = [
      ...settings.rateLimits.rules.filter((rule) => rule.label !== LABEL),
      { label: LABEL, maxRequests: 5, duration: 600 },
    ]
    app.save(settings)
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('codes'))
    const settings = app.settings()
    settings.rateLimits.rules = settings.rateLimits.rules.filter((rule) => rule.label !== LABEL)
    app.save(settings)
  },
)
