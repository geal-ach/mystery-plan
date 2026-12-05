/// <reference path="../pb_data/types.d.ts" />

// 메일 확인을 마친 계정만 로그인하고, 가입·로그인·메일 요청에 속도 제한을 건다.
// 기기 목록(devices)은 서버 훅만 읽고 쓴다.
migrate((app) => {
  const users = app.findCollectionByNameOrId('users')
  users.authRule = 'verified = true'
  app.save(users)

  app.save(
    new Collection({
      type: 'base',
      name: 'devices',
      fields: [
        { name: 'user', type: 'relation', required: true, maxSelect: 1, collectionId: users.id, cascadeDelete: true },
        { name: 'deviceId', type: 'text', required: true, max: 64 },
        { name: 'name', type: 'text', max: 100 },
        // 이 기기에 발급한 로그인 토큰의 해시. 비우면 그 토큰들은 쓸 수 없다.
        { name: 'tokens', type: 'json', maxSize: 4000 },
        // 3대 제한에 드는 등록 기기인지
        { name: 'active', type: 'bool' },
        { name: 'created', type: 'autodate', onCreate: true },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_devices_user_device ON devices (user, deviceId)'],
    }),
  )

  const settings = app.settings()
  settings.meta.appName = 'MYSTERY PLAN'
  settings.rateLimits.enabled = true
  settings.rateLimits.rules = [
    { label: 'users:auth', maxRequests: 10, duration: 60 },
    { label: '_superusers:auth', maxRequests: 5, duration: 60 },
    { label: 'users:create', maxRequests: 5, duration: 600 },
    { label: 'POST /api/collections/users/request-verification', maxRequests: 3, duration: 600 },
  ]
  app.save(settings)
})
