// 로컬 실험용 관리자·사용자 계정을 만든다. 서버가 떠 있어야 한다.
// 비밀번호는 무작위로 만들어 accounts.local(저장소 제외)에만 둔다.
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'
import PocketBase from 'pocketbase'
import { readAccounts, URL_BASE, here } from './accounts.mjs'

const file = here('accounts.local')
if (!existsSync(file)) {
  const password = () => randomBytes(12).toString('base64url')
  const accounts = {
    admin: { email: 'admin@example.com', password: password() },
    user: { email: 'tester@example.com', password: password() },
  }
  writeFileSync(file, JSON.stringify(accounts, null, 2))
}
const { admin, user } = readAccounts()

execFileSync(
  here('bin/pocketbase.exe'),
  [
    'superuser',
    'upsert',
    admin.email,
    admin.password,
    `--dir=${here('pb_data')}`,
    `--migrationsDir=${here('pb_migrations')}`,
    `--hooksDir=${here('pb_hooks')}`,
  ],
  { stdio: 'inherit' },
)

const pb = new PocketBase(URL_BASE)
await pb
  .collection('_superusers')
  .authWithPassword(admin.email, admin.password)
const filter = pb.filter('email = {:email}', { email: user.email })
const found = await pb.collection('users').getList(1, 1, { filter })
if (!found.totalItems) {
  await pb.collection('users').create({
    email: user.email,
    password: user.password,
    passwordConfirm: user.password,
  })
}
console.log(`계정 파일: ${file}`)
