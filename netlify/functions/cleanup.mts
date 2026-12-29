import type { Config } from '@netlify/functions'
import { getDatabase } from '@netlify/database'
import { cleanup } from './lib/accounts.mts'

export default async () => {
  await cleanup(async (text, values = []) => (await getDatabase().pool.query(text, values as any[])).rows)
}

export const config: Config = { schedule: '0 10 * * *' } // 10:00 UTC
