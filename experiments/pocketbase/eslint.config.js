// PocketBase가 만드는 pb_data/types.d.ts는 검사하지 않는다. 본 앱 설정은 그대로 쓴다.
import { defineConfig, globalIgnores } from 'eslint/config'
import base from '../../eslint.config.js'

export default defineConfig([globalIgnores(['pb_data']), ...base])
