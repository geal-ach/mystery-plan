import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, mergeConfig, type Plugin } from 'vite'
import base from '../../vite.config'

const PATH = '/experiments/pocketbase/'

// 화면 파일을 index.html로 두면 본 앱 개발 서버의 의존성 검색(**/*.html)에
// 걸린다. 그래서 page.tpl로 두고 이 실험 서버에서만 HTML로 내보낸다.
const page: Plugin = {
  name: 'pocketbase-lab-page',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      if (req.url?.split('?')[0] !== PATH) return next()
      const source = readFileSync(new URL('page.tpl', import.meta.url), 'utf8')
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.end(await server.transformIndexHtml(req.url, source))
    })
  },
}

// 본 앱 설정을 그대로 쓰되, 포트와 캐시를 따로 둔다. 포트가 다르면 출처가
// 달라 평소 쓰는 앱의 자동 보관(localStorage)을 건드리지 않는다.
export default mergeConfig(
  base,
  defineConfig({
    plugins: [page],
    root: fileURLToPath(new URL('../..', import.meta.url)),
    cacheDir: 'node_modules/.vite-pocketbase',
    server: { port: 5180, strictPort: true },
    optimizeDeps: { entries: ['experiments/pocketbase/screen/main.tsx'] },
  }),
)
