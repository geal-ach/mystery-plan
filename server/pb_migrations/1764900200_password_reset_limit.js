/// <reference path="../pb_data/types.d.ts" />

// 재설정 메일 요청과 새 비밀번호 확정에 속도 제한을 건다.
const RULES = [
  { label: 'POST /api/collections/users/request-password-reset', maxRequests: 3, duration: 600 },
  { label: 'POST /api/collections/users/confirm-password-reset', maxRequests: 10, duration: 600 },
]

migrate(
  (app) => {
    const settings = app.settings()
    const labels = RULES.map((rule) => rule.label)
    settings.rateLimits.rules = [
      ...settings.rateLimits.rules.filter((rule) => !labels.includes(rule.label)),
      ...RULES,
    ]
    app.save(settings)
  },
  (app) => {
    const settings = app.settings()
    const labels = RULES.map((rule) => rule.label)
    settings.rateLimits.rules = settings.rateLimits.rules.filter((rule) => !labels.includes(rule.label))
    app.save(settings)
  },
)
