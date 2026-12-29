// Everything behind /api/*. Kept apart from Netlify so the tests can run it against a local database.
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto'
import { FIRST, LAST, canon, isName } from './names.mjs'

type Row = Record<string, any>
export type Deps = {
  query: (text: string, values?: unknown[]) => Promise<Row[]>
  send: ((to: string, subject: string, text: string) => Promise<void>) | null // null until email is set up. Only accounts with an email use codes; the others have a recovery code
  secure?: boolean
  admin?: string // the username of the one admin account
}

const DAY = 86400
const SESSION_DAYS = 60
const CODE_MINUTES = 10
const MAX_TRIES = 5
const SIGNUPS_A_DAY = 2000
const EMAILS_A_DAY = 90 // the free email plan allows 100
const MAX_PLAYERS = 24
const MAX_SAVE = 60_000
const PAGE = 50

class Stop extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}
const sha = (s: string) => createHash('sha256').update(s).digest('hex')
const token = () => randomBytes(32).toString('base64url')
// 16 characters without look-alikes: 80 random bits, so a plain hash is enough
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const newRecovery = () => Array.from({ length: 16 }, (_, i) => (i && i % 4 === 0 ? '-' : '') + ABC[randomInt(32)]).join('')
const recoveryHash = (x: unknown) => sha('recovery:' + String(x ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''))
const COMMON = ['password', '12345678', 'qwertyui', 'iloveyou', 'keyblitz', '11111111', 'letmein', 'abc12345']

const derive = (pass: string, salt: Buffer) => new Promise<Buffer>((ok, no) =>
  scrypt(pass.normalize('NFKC'), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? no(e) : ok(k))))
export async function hashPass(pass: string) {
  const salt = randomBytes(16)
  return salt.toString('base64') + '.' + (await derive(pass, salt)).toString('base64')
}
async function checkPass(pass: string, stored: string) {
  const [salt, key] = stored.split('.').map(x => Buffer.from(x, 'base64'))
  return timingSafeEqual(await derive(pass, salt), key)
}
const NOBODY = 'AAAAAAAAAAAAAAAAAAAAAA==.' + Buffer.alloc(32).toString('base64') // compared when there is no account, so both answers take as long

const emailOf = (x: unknown) => {
  const e = String(x ?? '').trim().toLowerCase()
  if (e.length > 200 || !/^[^\s@<>"',;:()\\]+@[^\s@<>"',;:()\\]+\.[a-z0-9-]{2,}$/.test(e)) throw new Stop(400, 'Check the email address.')
  return e
}
// accounts are found by username, or by email for a parent's
const whoOf = (x: unknown): [col: 'email' | 'name', val: string] => String(x ?? '').includes('@') ? ['email', emailOf(x)] : ['name', canon(x) ?? '']
const passOf = (x: unknown, who: string) => {
  const p = String(x ?? '')
  if (p.length < 8 || p.length > 200) throw new Stop(400, 'Use a password with at least 8 characters.')
  const low = p.toLowerCase(), bare = low.replace(/[^a-z0-9]/g, '')
  if (low === who || (canon(who) && bare.includes(who.toLowerCase().replace(/[^a-z]/g, ''))) || /^(.)\1+$/.test(low) || COMMON.some(c => bare.startsWith(c) && low.length < 14)) throw new Stop(400, 'That password is too easy to guess. Try a few unrelated words.')
  return p
}

export function makeApi({ query, send, secure = true, admin }: Deps) {
  const boss = admin ? canon(admin) : null // null when unset or not a real username, so then nobody is admin
  const person = (a: Row) => ({ email: a.email ?? null, name: a.name ?? null, ...(boss && a.name === boss ? { admin: true } : {}) })
  const COOKIE = secure ? '__Host-kb' : 'kb'
  const cookie = (value: string, age: number) => `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`

  // counts a use of key and stops when there have been too many in the window
  async function limit(key: string, max: number, seconds: number, message = 'Too many tries. Wait a while, then try again.') {
    const [r] = await query(
      `INSERT INTO limits (k, n, expires_at) VALUES ($1, 1, now() + $2 * interval '1 second')
       ON CONFLICT (k) DO UPDATE SET n = CASE WHEN limits.expires_at < now() THEN 1 ELSE limits.n + 1 END,
         expires_at = CASE WHEN limits.expires_at < now() THEN excluded.expires_at ELSE limits.expires_at END
       RETURNING n`, [sha(key), seconds])
    if (r.n > max) throw new Stop(429, message)
  }

  async function sendMail(email: string, subject: string, text: string) {
    await limit('mail:' + email, 6, 3600, 'We’ve sent several emails to that address already. Wait an hour, then try again.')
    await limit('mail-all', EMAILS_A_DAY, DAY, 'Email is busy today. Please try again tomorrow. Playing without an account still works.')
    try { await send!(email, subject, text) } catch (e) {
      console.error('email failed:', (e as Error).message)
      throw new Stop(502, 'We couldn’t send the email. Please try again in a few minutes.')
    }
  }

  async function start(purpose: 'signup' | 'login' | 'reset', email: string, pass: string | null, deliver: boolean, note?: string) {
    const ticket = token(), code = String(randomInt(0, 1_000_000)).padStart(6, '0')
    // one waiting code for each address and purpose. An undeliverable one is stored too, so the answer looks the same, but its code is never sent
    await query('DELETE FROM codes WHERE email = $1 AND purpose = $2', [email, purpose])
    await query(`INSERT INTO codes (ticket, code, purpose, email, pass, tries, expires_at) VALUES ($1, $2, $3, $4, $5, $6, now() + $7 * interval '1 minute')`,
      [sha(ticket), sha(ticket + code), purpose, email, pass, deliver ? 0 : MAX_TRIES, CODE_MINUTES])
    if (deliver) {
      await sendMail(email, `${code} is your KeyBlitz code`,
        `Your KeyBlitz code is ${code}\n\nType it on the KeyBlitz page to ${purpose === 'signup' ? 'finish making your parent account' : purpose === 'reset' ? 'choose a new password' : 'log in'}. It works for ${CODE_MINUTES} minutes.\n\nNever share this code. If you didn't ask for it, ${purpose === 'login' ? 'someone may know your password, so choose a new one' : 'you can ignore this email'}.`)
    } else if (note) await sendMail(email, 'Your KeyBlitz account', note)
    return { ticket }
  }

  async function open(accountId: string) {
    const t = token()
    await query(`INSERT INTO sessions (token, account_id, expires_at) VALUES ($1, $2, now() + $3 * interval '1 day')`, [sha(t), accountId, SESSION_DAYS])
    return cookie(t, SESSION_DAYS * DAY)
  }

  const readCookie = (req: Request) => (req.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1)
  async function who(req: Request) {
    const t = readCookie(req)
    if (!t) return null
    const [a] = await query('SELECT a.id, a.email, a.name, a.pass FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE s.token = $1 AND s.expires_at > now()', [sha(t)])
    return a || null
  }
  async function need(req: Request) {
    const a = await who(req)
    if (!a) throw new Stop(401, 'Please log in again.')
    return a
  }

  // the admin, or the same answer as a page that isn't there
  async function needAdmin(req: Request) {
    const a = await who(req)
    if (!a || !boss || a.name !== boss) throw new Stop(404, 'Not found.')
    return a
  }
  // before changing someone's account: the admin's own password again, and an account that isn't the admin's
  async function target(req: Request, b: Row) {
    const a = await needAdmin(req)
    await limit('admin:' + a.id, 60, 3600)
    if (!(await checkPass(String(b.password ?? '').slice(0, 200), a.pass))) throw new Stop(400, 'That password isn’t right.')
    if (!/^[0-9a-f-]{36}$/.test(String(b.id)) || b.id === a.id) throw new Stop(400, 'Pick another account.')
    return String(b.id)
  }

  const players = async (id: string) => (await query('SELECT id, data, v FROM players WHERE account_id = $1', [id])).map(p => ({ id: p.id, v: p.v, data: p.data ? JSON.parse(p.data) : null }))

  const routes: Record<string, (req: Request, body: Row, ip: string) => Promise<[unknown, string?]>> = {
    async 'GET me'(req) {
      const a = await who(req)
      return [{ on: true, codes: !!send, ...person(a ?? {}) }]
    },
    // for checking a new deploy: says whether the database answers
    async 'GET ready'(_, __, ip) {
      await limit('ready:' + ip, 30, 3600)
      await query('SELECT name FROM accounts LIMIT 1')
      return [{ ready: true }]
    },
    // usernames nobody has yet, for the sign-up page to offer. Numbers get longer once the short ones run low
    async 'GET names'(_, __, ip) {
      await limit('names:' + ip, 300, 3600)
      const any = (l: string[]) => l[randomInt(l.length)]
      const some = [99, 99, 99, 99, 99, 99, 999, 999, 9999, 9999].map(max => `${any(FIRST)} ${any(LAST)} ${randomInt(10, max + 1)}`)
      const used = (await query('SELECT name FROM accounts WHERE name = ANY($1)', [some])).map(r => r.name)
      return [{ names: [...new Set(some)].filter(n => !used.includes(n)).slice(0, 4) }]
    },
    async 'POST signup'(_, b, ip) {
      await limit('signup:' + ip, 40, 3600) // a whole class can share one address
      if (b.name !== undefined) {
        const name = canon(b.name)
        if (!name) throw new Stop(400, 'Pick one of the usernames.')
        // if the admin account is ever deleted, nobody else can take its name
        if (name === boss) throw new Stop(409, 'Someone has that username already. Pick another one.')
        const pass = passOf(b.password, name), recovery = newRecovery()
        await limit('signup-all', SIGNUPS_A_DAY, DAY, 'Sign-up is busy today. Please try again tomorrow. You can still play without an account.')
        const [a] = await query('INSERT INTO accounts (name, pass, recovery) VALUES ($1, $2, $3) ON CONFLICT (name) DO NOTHING RETURNING id', [name, await hashPass(pass), recoveryHash(recovery)])
        if (!a) throw new Stop(409, 'Someone has that username already. Pick another one.')
        return [{ name, recovery }, await open(a.id)]
      }
      if (!send) throw new Stop(404, 'Not found.') // no email address is collected until it can be checked
      const email = emailOf(b.email), pass = passOf(b.password, email)
      if (b.adult !== true) throw new Stop(400, 'Accounts are for parents and guardians. Please tick the box.')
      const hash = await hashPass(pass), [old] = await query('SELECT id FROM accounts WHERE email = $1', [email])
      // the page can't tell a known address from a new one; only the email says so
      return [await start('signup', email, hash, !old, 'Someone tried to make a KeyBlitz account with this email address, but you already have one. Log in instead, or use "Forgot password" on the log in page.\n\nIf this wasn\'t you, you can ignore this email.')]
    },
    async 'POST login'(_, b, ip) {
      await limit('login:' + ip, 120, 3600)
      const [col, val] = whoOf(b.user)
      await limit('login:' + val, 12, 3600)
      const [a] = await query(`SELECT id, email, name, pass FROM accounts WHERE ${col} = $1`, [val])
      if (!(await checkPass(String(b.password ?? '').slice(0, 200), a?.pass ?? NOBODY)) || !a) throw new Stop(401, 'That username and password don’t match.')
      if (send && a.email) return [await start('login', a.email, null, true)]
      await query('UPDATE accounts SET seen_at = now() WHERE id = $1', [a.id])
      return [person(a), await open(a.id)]
    },
    // forgot the password, without email: the recovery code sets a new one, and is swapped for a new code
    async 'POST recover'(_, b, ip) {
      await limit('recover:' + ip, 40, 3600)
      const [col, val] = whoOf(b.user)
      if (send && col === 'email') throw new Stop(404, 'Not found.')
      await limit('recover:' + val, 12, 3600)
      const pass = await hashPass(passOf(b.password, val)), recovery = newRecovery()
      const [a] = await query(`UPDATE accounts SET pass = $3, recovery = $4, seen_at = now() WHERE ${col} = $1 AND recovery = $2 RETURNING id, email, name`, [val, recoveryHash(b.recovery), pass, recoveryHash(recovery)])
      if (!a) throw new Stop(400, 'That username and recovery code don’t match.')
      await query('DELETE FROM sessions WHERE account_id = $1', [a.id])
      return [{ ...person(a), recovery }, await open(a.id)]
    },
    async 'POST newcode'(req, b) {
      const a = await need(req), recovery = newRecovery()
      await limit('newcode:' + a.id, 10, 3600)
      if (!(await checkPass(String(b.password ?? '').slice(0, 200), a.pass))) throw new Stop(400, 'That password isn’t right.')
      await query('UPDATE accounts SET recovery = $2 WHERE id = $1', [a.id, recoveryHash(recovery)])
      return [{ email: a.email, name: a.name, recovery }]
    },
    async 'POST forgot'(_, b, ip) {
      if (!send) throw new Stop(404, 'Not found.')
      await limit('forgot:' + ip, 10, 3600)
      const email = emailOf(b.email), [a] = await query('SELECT id FROM accounts WHERE email = $1', [email])
      return [await start('reset', email, null, !!a)]
    },
    async 'POST code'(_, b, ip) {
      if (!send) throw new Stop(404, 'Not found.')
      await limit('code:' + ip, 60, 3600)
      const ticket = String(b.ticket ?? ''), code = String(b.code ?? '').replace(/\D/g, '')
      const wrong = new Stop(400, 'That code isn’t right, or it has run out. Check the newest email.')
      if (code.length !== 6) throw new Stop(400, 'Type all 6 digits.')
      // check the new password first, so a weak one doesn't use up the code
      const [peek] = await query('SELECT purpose, email FROM codes WHERE ticket = $1', [sha(ticket)])
      if (!peek) throw wrong
      const next = peek.purpose === 'reset' ? await hashPass(passOf(b.password, peek.email)) : null
      // the try is counted in the same step that reads the code, so guessing in parallel doesn't help
      const [c] = await query('UPDATE codes SET tries = tries + 1 WHERE ticket = $1 AND tries < $2 AND expires_at > now() RETURNING *', [sha(ticket), MAX_TRIES])
      if (!c || !timingSafeEqual(Buffer.from(c.code), Buffer.from(sha(ticket + code)))) throw wrong
      const [mine] = await query('DELETE FROM codes WHERE ticket = $1 RETURNING ticket', [sha(ticket)])
      if (!mine) throw wrong // already used
      let a: Row
      if (c.purpose === 'signup') {
        [a] = await query('INSERT INTO accounts (email, pass, adult_at) VALUES ($1, $2, now()) ON CONFLICT (email) DO NOTHING RETURNING id, email', [c.email, c.pass])
      } else if (c.purpose === 'reset') {
        [a] = await query('UPDATE accounts SET pass = $2, recovery = NULL, seen_at = now() WHERE email = $1 RETURNING id, email', [c.email, next])
        if (a) await query('DELETE FROM sessions WHERE account_id = $1', [a.id])
      } else [a] = await query('UPDATE accounts SET seen_at = now() WHERE email = $1 RETURNING id, email', [c.email])
      if (!a) throw wrong
      return [{ email: a.email }, await open(a.id)]
    },
    async 'POST logout'(req, b) {
      const a = await who(req)
      if (a) await (b.everywhere ? query('DELETE FROM sessions WHERE account_id = $1', [a.id]) : query('DELETE FROM sessions WHERE token = $1', [sha(readCookie(req)!)]))
      return [{ ok: true }, cookie('', 0)]
    },
    async 'POST delete'(req, b) {
      const a = await need(req)
      await limit('delete:' + a.id, 10, 3600)
      if (!(await checkPass(String(b.password ?? '').slice(0, 200), a.pass))) throw new Stop(400, 'That password isn’t right.')
      if (a.email) await query('DELETE FROM codes WHERE email = $1', [a.email])
      await query('DELETE FROM accounts WHERE id = $1', [a.id]) // sessions and players go with it
      return [{ ok: true }, cookie('', 0)]
    },
    async 'GET players'(req) {
      const a = await need(req)
      await query('UPDATE accounts SET seen_at = now() WHERE id = $1', [a.id])
      return [{ players: await players(a.id) }]
    },
    // usernames and dates only: never progress, passwords or codes
    async 'POST admin/accounts'(req, b) {
      const a = await needAdmin(req), page = Math.max(0, Math.min(1e6, Math.floor(+b.page || 0)))
      const like = '%' + String(b.find ?? '').slice(0, 40).toLowerCase().replace(/[^a-z0-9]/g, '') + '%'
      const where = `($1 = '%%' OR lower(replace(name, ' ', '')) LIKE $1)`
      const [{ n }] = await query(`SELECT count(*)::int n FROM accounts WHERE ${where}`, [like])
      const rows = await query(`SELECT id, name, created_at, seen_at FROM accounts WHERE ${where} ORDER BY created_at DESC, id LIMIT ${PAGE} OFFSET $2`, [like, page * PAGE])
      return [{ total: n, size: PAGE, accounts: rows.map(r => ({ id: r.id, name: r.name, made: r.created_at, lastUsed: r.seen_at, ...(r.id === a.id ? { you: true } : {}) })) }]
    },
    // a new recovery code for a player who lost theirs. The player sets the new password, so the admin never knows it
    async 'POST admin/reset'(req, b) {
      const id = await target(req, b), recovery = newRecovery()
      const [a] = await query('UPDATE accounts SET recovery = $2 WHERE id = $1 RETURNING id', [id, recoveryHash(recovery)])
      if (!a) throw new Stop(404, 'That account is gone.')
      console.log('admin made a recovery code for', id)
      return [{ recovery }]
    },
    async 'POST admin/delete'(req, b) {
      const id = await target(req, b), [a] = await query('DELETE FROM accounts WHERE id = $1 RETURNING email', [id]) // sessions and players go with it
      if (!a) throw new Stop(404, 'That account is gone.')
      if (a.email) await query('DELETE FROM codes WHERE email = $1', [a.email])
      console.log('admin deleted', id)
      return [{ ok: true }]
    },
    // everything kept about this account, for the parent to look at. Passwords and codes are only kept scrambled, so they're left out
    async 'GET data'(req) {
      const a = await need(req), [r] = await query('SELECT email, name, created_at, adult_at, seen_at FROM accounts WHERE id = $1', [a.id])
      return [{ username: r.name, email: r.email, made: r.created_at, agreed: r.adult_at, lastUsed: r.seen_at, players: (await players(a.id)).filter(p => p.data) }]
    },
    // each change names the version it was made from. A stale one is skipped, and the answer shows the current copy
    async 'POST players'(req, b) {
      const a = await need(req), list = Array.isArray(b.players) ? b.players : []
      if (list.length > MAX_PLAYERS) throw new Stop(400, 'Too many players.')
      for (const p of list) {
        if (!/^p[a-z0-9]{2,20}$/.test(p?.id)) throw new Stop(400, 'That save can’t be read.')
        let data: string | null = null
        if (p.data !== null) {
          if (typeof p.data !== 'object' || Array.isArray(p.data)) throw new Stop(400, 'That save can’t be read.')
          if (p.data.set && !isName(p.data.set.name)) p.data.set.name = ''
          data = JSON.stringify(p.data)
          if (data.length > MAX_SAVE) throw new Stop(413, 'That save is too big.')
        }
        if (p.v) await query('UPDATE players SET data = $3, v = v + 1 WHERE account_id = $1 AND id = $2 AND v = $4', [a.id, p.id, data, +p.v || 0])
        else await query('INSERT INTO players (account_id, id, data) SELECT $1, $2, $3 WHERE (SELECT count(*) FROM players WHERE account_id = $1) < $4 ON CONFLICT DO NOTHING', [a.id, p.id, data, MAX_PLAYERS])
      }
      return [{ players: await players(a.id) }]
    }
  }

  return async function handle(req: Request, ip: string): Promise<Response> {
    const headers = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
    const say = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers })
    try {
      const url = new URL(req.url), name = url.pathname.replace(/^\/api\//, ''), route = Object.hasOwn(routes, `${req.method} ${name}`) && routes[`${req.method} ${name}`]
      if (!route) return say(404, { error: 'Not found.' })
      let body: Row = {}
      if (req.method === 'POST') {
        // only our own pages may post
        if (req.headers.get('origin') !== url.origin || !req.headers.get('content-type')?.startsWith('application/json')) return say(403, { error: 'Not allowed.' })
        const text = await req.text()
        if (text.length > 1_500_000) return say(413, { error: 'Too big.' })
        try { body = JSON.parse(text) } catch { return say(400, { error: 'That can’t be read.' }) }
        if (!body || typeof body !== 'object') return say(400, { error: 'That can’t be read.' })
      }
      const [out, set] = await route(req, body, ip)
      if (set) headers.append('set-cookie', set)
      return say(200, out)
    } catch (e) {
      if (e instanceof Stop) return say(e.status, { error: e.message })
      console.error('api error:', (e as Error).message)
      return say(500, { error: 'Something went wrong. Please try again.' })
    }
  }
}

// daily tidy: used-up codes, old logins and counters, and accounts nobody has used for a year
export async function cleanup(query: Deps['query']) {
  await query('DELETE FROM codes WHERE expires_at < now()')
  await query('DELETE FROM sessions WHERE expires_at < now()')
  await query('DELETE FROM limits WHERE expires_at < now()')
  await query(`DELETE FROM accounts WHERE seen_at < now() - interval '1 year'`)
}
