import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const URL_BASE = process.env.PB_URL ?? 'http://127.0.0.1:8090'

export const here = (path) => fileURLToPath(new URL(path, import.meta.url))

export const readAccounts = () =>
  JSON.parse(readFileSync(here('accounts.local'), 'utf8'))
