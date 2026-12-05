# PocketBase 실험

9단계 백엔드 후보 검증용이다. 본 앱 코드(`src/`)는 고치지 않고 가져다 쓰기만 한다.
검증 결과와 운영에 필요한 것은 [REPORT.md](REPORT.md)에 있다.

## 준비

1. 저장소 루트에서 `npm install`, 이 폴더에서 `npm install`
2. [PocketBase v0.40.6](https://github.com/pocketbase/pocketbase/releases/tag/v0.40.6)
   `windows_amd64.zip`의 `pocketbase.exe`를 `bin/`에 둔다.

## 실행

이 폴더에서 터미널 두 개를 쓴다.

```
npm run server     # PocketBase  http://127.0.0.1:8090  (관리자 화면은 /_/)
npm run screen     # 실험 화면   http://localhost:5180/experiments/pocketbase/
```

처음 한 번은 서버가 뜬 상태에서 `npm run setup`을 돌린다. 관리자와 시험 사용자를
만들고 비밀번호를 `accounts.local`에 적는다(저장소 제외).

계정 없이 서버를 처음 띄우면 PocketBase가 기본 브라우저에 관리자 생성 화면을
연다. `npm run setup`을 쓸 것이면 그 탭은 닫는다.

```
npm test           # 서버 규칙 검사 (검사용 데이터는 끝나면 지운다)
npm run typecheck
```

## 구성

| 경로 | 내용 |
| --- | --- |
| `pb_migrations/` | `projects` 컬렉션 정의. `users`는 기본 인증 컬렉션 |
| `pb_hooks/` | `version` 관리와 저장 충돌 거절 |
| `screen/`, `page.tpl` | 본 앱 + 오른쪽 클라우드 패널 |
| `test/api.mjs` | 계정 격리·파일 보호·버전·크기 검사 |
| `bin/`, `pb_data/` | 실행 파일과 데이터 (저장소 제외) |

- 실험 화면은 포트가 달라 평소 앱(5173)의 자동 보관 도면과 섞이지 않는다.
  기존 도면을 시험하려면 앱에서 `저장`한 파일을 실험 화면에서 `열기` 한다.
- 화면 파일이 `index.html`이 아닌 이유는 `vite.config.ts` 주석에 있다.
- `eslint.config.js`는 PocketBase가 만드는 `pb_data/types.d.ts`를 검사에서 뺀다.
- 관리자 화면에서 컬렉션을 바꾸면 `pb_migrations/`에 파일이 자동으로 생긴다.

> 본 앱에 로그인이 붙은 뒤로 이 실험 화면은 그대로 돌지 않는다. 검증 당시 기록으로만 둔다.
