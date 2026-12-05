<!doctype html>
<html lang="ko">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>MYSTERY PLAN · PocketBase 실험</title>
    <style>
      /* 본 앱 오른쪽에 클라우드 패널 자리를 낸다. */
      body {
        display: flex;
      }
      #root {
        flex: 1;
        min-width: 0;
      }
      #cloud {
        width: 260px;
        flex: none;
        height: 100%;
      }
    </style>
  </head>
  <body>
    <div id="root"></div>
    <aside id="cloud"></aside>
    <script type="module" src="./screen/main.tsx"></script>
  </body>
</html>
