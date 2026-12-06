# 서버 (PocketBase v0.40.6)

앱은 로그인과 서버 연결이 있어야 열린다.

## 처음 한 번

1. [v0.40.6](https://github.com/pocketbase/pocketbase/releases/tag/v0.40.6)의 `pocketbase.exe`를 `server/bin/`에 둔다.
2. `npm run server:admin -- 이메일 비밀번호`로 관리자를 만든다.
3. `npm run server`와 `npm run dev`를 각각 띄운다.
4. 관리자 화면(http://127.0.0.1:8090/_/) → Settings → Mail settings에 SMTP를 넣는다.
   없으면 확인 메일이 가지 않아 가입한 계정이 로그인하지 못한다. 개발 중에는
   `users`에서 해당 계정의 `verified`를 직접 켤 수 있다.

## 비밀번호 재설정

로그인 화면의 "비밀번호 재설정"이 서버에 메일을 요청하고, 메일의 링크
(`APP_ORIGIN/#/reset-password/토큰`)가 새 비밀번호 화면을 연다. 링크의 앱 주소는
서버를 띄울 때 환경 변수 `APP_ORIGIN`으로 준다(없으면 `http://localhost:5173`).
메일을 보내려면 SMTP가 필요하다. 개발 중에는 로컬 SMTP 수신기를 관리자 화면의
Mail settings에 연결해 확인한다.

## 이용 등급

`users`의 `plan`(free·lifetime·monthly)과 `planExpires`(월 구독 만료 시각)로 정한다.
비어 있거나 모르는 값은 무료다. 새 계정은 무료로 시작한다. 클라우드 저장(`projects`
만들기·고치기)은 평생 이용권이거나 만료 전의 월 구독일 때만 서버가 받는다. 열기,
다운로드, 지우기는 등급과 상관없다. 등급은 결제 수단이 생기기 전까지 관리자 화면 →
`users` → 해당 계정에서 `plan`과 `planExpires`를 바꿔 준다. 가입·수정 요청으로는 바꿀 수
없다. `PB_ADMIN_EMAIL=... PB_ADMIN_PASSWORD=... npm run server:test:license`로 확인한다.

## 구글 로그인

Google에서 Web application 클라이언트를 만들고 리디렉션 URI에
`http://127.0.0.1:8090/api/oauth2-redirect`(운영은 `https://도메인/api/oauth2-redirect`)를
넣는다. 관리자 화면 → `users` → 설정 → Options → OAuth2 → Enable → Add provider →
Google에 ID와 비밀을 저장하면 코드 수정 없이 동작한다.

## 구조

- 로그인 토큰의 해시를 `devices`에 적고, 적혀 있지 않은 사용자 토큰은 거절한다.
  로그아웃은 이 기기의 해시를 비우고, 기기 해제는 기록을 지운다.
- 계정당 3대. 로그아웃해도 자리는 남고, 목록에서 해제해야 빈다.
- 속도 제한(IP 기준): 로그인 1분 10회, 가입 10분 5회, 확인 메일 10분 3회, 재설정 메일 10분 3회, 새 비밀번호 확정 10분 10회.
- 검사: `PB_ADMIN_EMAIL`, `PB_ADMIN_PASSWORD`를 주고 `npm run server:test`.
  검사 중 속도 제한을 잠시 끄므로 운영 서버에는 돌리지 않는다.

## 운영 전에

- `VITE_PB_URL`(앱 빌드), `APP_ORIGIN`(재설정 메일의 링크), `--origins`, 관리자 화면의 Application URL(메일 링크)을 실제 주소로 바꾼다.
- 프록시를 쓰면 실제 IP 헤더를 지정한다. 빼면 모두가 한 속도 제한을 나눠 쓴다.
- 관리자 MFA, 백업 일정은 아직 켜지 않았다. `experiments/pocketbase/REPORT.md` 참고.
