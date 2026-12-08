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

## 이용 등급과 저장 한도

`users`의 `plan`(free·lifetime·monthly)과 `planExpires`(월 구독 만료 시각)로 정한다.
비어 있거나 모르는 값은 무료다. 새 계정은 무료로 시작하고, 만료된 월 구독도 무료와 같다.
등급은 가입·수정 요청으로 바꿀 수 없다. 관리자 화면 → `users`에서 바꾸거나 후원 코드로 올린다.

- 무료: 클라우드(`projects`)에 도면을 2개까지 새로 저장한다(`pb_hooks/plan.js`의
  `FREE_LIMIT`). 한도에 닿아도 이미 올린 도면을 고쳐 저장하고 여는 것은 된다. 지우면 다시
  새로 저장할 수 있다.
- 평생 이용권, 만료 전의 월 구독: 개수 제한이 없다.
- 열기와 다운로드는 등급과 상관없다. 로컬 편집도 막지 않는다.

## 후원 코드

관리자 화면 → `codes` → New record에서 만든다. `tier`는 평생 이용권(lifetime) 또는 월
구독(monthly)이고, 월 구독은 `months`(기간, 개월)가 필요하다. `code`를 비워 두면 서버가
`XXXX-XXXX-XXXX` 꼴로 무작위로 정한다. 코드는 관리자만 읽고 만들 수 있다.

사용자는 설정 화면의 계정 항목(무료 계정은 홈 화면 카드도)에 코드를 넣는다
(`POST /api/app/redeem`, 등록된 기기 세션에서만). 코드는 잠기고 쓴 계정(`usedBy`)과
시각(`usedAt`)이 남는다.

- 월 구독 코드: 유효한 월 구독이 있으면 지금 만료일에 `months`개월을 달력 기준으로 더해
  연장한다(12월 15일 + 1개월 = 1월 15일). 더한 달에 없는 날이면 그 달 마지막 날로
  맞춘다(1월 31일 + 1개월 = 2월 28일, 윤년은 29일). 구독이 없거나 만료됐으면 등록한
  날부터 더한다. 날짜는 한국 시간(Asia/Seoul) 기준으로 세고 시각은 그대로 둔다.
- 평생 이용권 코드: 월 구독 계정도 평생 이용권으로 올라간다.
- 거절: 없는 코드(404), 이미 쓴 코드(409), 평생 이용권 계정(409). 입력 시도는 IP당
  10분에 5번으로 제한한다.

`PB_ADMIN_EMAIL=... PB_ADMIN_PASSWORD=... npm run server:test:license`로 등급·한도·코드를
확인한다.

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

## 약관 동의

이메일 가입은 요청에 `agree: true`가 있어야 하고(없으면 400), 만든 계정의 동의가 `consents`에
남는다(동의한 판 `version`, 경로 `source`, 시각). 구글 로그인으로 만든 계정은 동의가 비어 있어서
앱이 동의 화면을 띄우고 `POST /api/app/consent`로 받는다. 동의 전의 계정은 세션 확인·동의·로그아웃·
기기 해제 말고는 모든 요청이 403이다. 약관을 고쳐 다시 동의를 받으려면
`pb_hooks/consent.js`의 `TERMS_VERSION`을 바꾼다. 이 기능 전에 있던 계정도 다음 접속에서 한 번 동의한다.

## 계정 삭제

`POST /api/app/delete-account`가 로그인한 본인 계정만 지운다. 이메일 계정은 `password`를, 구글 등
외부 로그인 계정은 `confirm`(`계정 삭제`)을 다시 받는다(틀리면 400, IP당 10분에 5번). 클라우드
도면은 `owner` 관계가 연쇄 삭제가 아니라 훅이 직접 지우고, 기기 등록·동의 기록·외부 로그인 연결은
계정과 함께 지워진다. 쓴 후원 코드는 `usedBy`가 비어도 `usedAt`이 남아 다시 쓸 수 없다.
