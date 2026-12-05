/// <reference path="../pb_data/types.d.ts" />

// users는 PocketBase가 처음부터 만드는 기본 인증 컬렉션을 그대로 쓴다.
// projects에는 메타데이터만 두고, 도면 JSON 본문은 보호된 파일로 둔다.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    const own = '@request.auth.id != "" && owner = @request.auth.id'

    app.save(
      new Collection({
        type: 'base',
        name: 'projects',
        listRule: own,
        viewRule: own,
        createRule:
          '@request.auth.id != "" && @request.body.owner = @request.auth.id',
        updateRule: `${own} && (@request.body.owner:isset = false || @request.body.owner = @request.auth.id)`,
        deleteRule: own,
        fields: [
          { name: 'name', type: 'text', required: true, max: 200 },
          {
            name: 'owner',
            type: 'relation',
            required: true,
            maxSelect: 1,
            collectionId: users.id,
            cascadeDelete: false,
          },
          // 값은 pb_hooks/projects.pb.js가 정한다.
          { name: 'version', type: 'number', onlyInt: true, min: 1 },
          {
            name: 'document',
            type: 'file',
            required: true,
            maxSelect: 1,
            maxSize: 20 * 1024 * 1024,
            mimeTypes: ['application/json'],
            // 주소를 알아도 소유자의 짧은 파일 토큰이 없으면 받을 수 없다.
            protected: true,
          },
          { name: 'created', type: 'autodate', onCreate: true },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_projects_owner ON projects (owner, updated)',
        ],
      }),
    )
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('projects'))
  },
)
