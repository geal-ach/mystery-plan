/// <reference path="../pb_data/types.d.ts" />

// 계정 삭제 확인(비밀번호 입력)은 IP당 10분에 5번으로 제한한다.
const LABEL = 'POST /api/app/delete-account'

migrate(
  (app) => {
    const settings = app.settings()
    settings.rateLimits.rules = [
      ...settings.rateLimits.rules.filter((rule) => rule.label !== LABEL),
      { label: LABEL, maxRequests: 5, duration: 600 },
    ]
    app.save(settings)
  },
  (app) => {
    const settings = app.settings()
    settings.rateLimits.rules = settings.rateLimits.rules.filter((rule) => rule.label !== LABEL)
    app.save(settings)
  },
)
