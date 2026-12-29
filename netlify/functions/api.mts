import type { Config, Context } from '@netlify/functions'
import { getDatabase } from '@netlify/database'
import { makeApi } from './lib/accounts.mts'

const key = Netlify.env.get('RESEND_API_KEY')
const from = Netlify.env.get('EMAIL_FROM') // for example: KeyBlitz <hello@example.com>

const send = key && from
  ? async (to: string, subject: string, text: string) => {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from, to: [to], subject, text })
      })
      if (!r.ok) throw new Error(`Resend answered ${r.status}`)
    }
  : null

let api: ReturnType<typeof makeApi>
export default async (req: Request, context: Context) => {
  api ??= makeApi({ send, admin: Netlify.env.get('ADMIN_USERNAME'), query: async (text, values = []) => (await getDatabase().pool.query(text, values as any[])).rows })
  return api(req, context.ip || 'unknown')
}

export const config: Config = { path: '/api/*' }
