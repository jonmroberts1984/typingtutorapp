// Everything behind /api/*. Kept apart from Netlify so the tests can run it against a local database.
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto'
import { FIRST, LAST, choose, isName, keyOf } from './names.mjs'

type Row = Record<string, any>
export type Deps = {
  query: (text: string, values?: unknown[]) => Promise<Row[]>
  send: ((to: string, subject: string, text: string) => Promise<void>) | null // null until sending email is set up. Then a new address is checked with a code; before that it's taken as typed, and a recovery code is the way back in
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
const PER_EMAIL = 5 // accounts that can share one email, for a family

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
const passOf = (x: unknown, who: string) => {
  const p = String(x ?? '')
  if (p.length < 8 || p.length > 200) throw new Stop(400, 'Use a password with at least 8 characters.')
  const low = p.toLowerCase(), bare = low.replace(/[^a-z0-9]/g, ''), own = keyOf(who).replace(/\d+$/, '')
  if ((own.length > 3 && bare.includes(own)) || /^(.)\1+$/.test(low) || COMMON.some(c => bare.startsWith(c) && low.length < 14)) throw new Stop(400, 'That password is too easy to guess. Try a few unrelated words.')
  return p
}

export function makeApi({ query, send, secure = true, admin }: Deps) {
  const boss = keyOf(admin) || null // null when unset, so then nobody is admin
  const person = (a: Row) => ({ email: a.email ?? null, name: a.name ?? null, ...(boss && a.name && keyOf(a.name) === boss ? { admin: true } : {}) })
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

  type Waiting = { email: string, name?: string, pass?: string, account?: string }
  // emails a code and answers with a ticket that goes with it. With no text nothing is sent: the answer looks the same, but no code will fit
  async function start(purpose: 'signup' | 'reset' | 'email', w: Waiting, text: string | null) {
    const ticket = token(), code = String(randomInt(0, 1_000_000)).padStart(6, '0')
    await query('DELETE FROM codes WHERE email = $1 AND purpose = $2 AND name IS NOT DISTINCT FROM $3', [w.email, purpose, w.name ?? null])
    await query(`INSERT INTO codes (ticket, code, purpose, email, name, pass, account_id, tries, expires_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now() + $9 * interval '1 minute')`,
      [sha(ticket), sha(ticket + code), purpose, w.email, w.name ?? null, w.pass ?? null, w.account ?? null, text ? 0 : MAX_TRIES, CODE_MINUTES])
    if (text) await sendMail(w.email, `${code} is your KeyBlitz code`, `${text.replace('CODE', code)}\n\nThe code works for ${CODE_MINUTES} minutes. Never share it. If you didn't ask for it, you can ignore this email.`)
    return { ticket }
  }
  const room = async (email: string) => (await query('SELECT count(*)::int n FROM accounts WHERE email = $1', [email]))[0].n < PER_EMAIL
  const taken = () => new Stop(409, 'Someone has that username already. Pick another one.')
  const full = () => new Stop(409, `That email already has ${PER_EMAIL} accounts, which is the most it can have.`)
  const nameFrom = (x: unknown) => { const c = choose(x); if (!c.name) throw new Stop(400, c.error!); if (keyOf(c.name) === boss) throw taken(); return c.name }
  // for people: who may be a parent who has never heard of the game
  const ABOUT = 'KeyBlitz is a free typing game for children. It has no ads, chat or purchases. We keep this email address, the username, a scrambled password and game progress, and use the address only for getting back into the account. You can see or delete all of it from the profile page at any time.'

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
    if (!a || !boss || !a.name || keyOf(a.name) !== boss) throw new Stop(404, 'Not found.')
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
      const name = nameFrom(b.name), email = emailOf(b.email), pass = passOf(b.password, name)
      await limit('signup-all', SIGNUPS_A_DAY, DAY, 'Sign-up is busy today. Please try again tomorrow. You can still play without an account.')
      if ((await query('SELECT id FROM accounts WHERE key = $1', [keyOf(name)])).length) throw taken()
      const hash = await hashPass(pass)
      if (send) {
        // the page can't tell whether an address is known; only the email says so
        if (await room(email)) return [await start('signup', { email, name, pass: hash }, `Your KeyBlitz code is CODE\n\nType it on the KeyBlitz page to finish making the account "${name}". If a child gave us your address, only give them the code if you're happy for them to have an account.\n\n${ABOUT}`)]
        const t = await start('signup', { email, name }, null)
        await sendMail(email, 'Your KeyBlitz accounts', `Someone tried to make another KeyBlitz account with this email address, but it already has ${PER_EMAIL}, which is the most it can have. To find their usernames, use "Forgot username or password" on the log in page.\n\nIf this wasn't you, you can ignore this email.`)
        return [t]
      }
      if (!(await room(email))) throw full()
      const recovery = newRecovery()
      const [a] = await query('INSERT INTO accounts (name, key, email, pass, recovery) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (key) DO NOTHING RETURNING id, email, name', [name, keyOf(name), email, hash, recoveryHash(recovery)])
      if (!a) throw taken()
      return [{ ...person(a), recovery }, await open(a.id)]
    },
    // by username, or by email when that finds just one account
    async 'POST login'(_, b, ip) {
      await limit('login:' + ip, 120, 3600)
      const mail = String(b.user ?? '').includes('@'), val = mail ? emailOf(b.user) : keyOf(b.user), given = String(b.password ?? '').slice(0, 200)
      await limit('login:' + val, 12, 3600)
      const found = await query(`SELECT id, email, name, pass FROM accounts WHERE ${mail ? 'email' : 'key'} = $1 ORDER BY created_at LIMIT ${PER_EMAIL}`, [val]), fit: Row[] = []
      // always the same number of checks, so the time taken doesn't say how many accounts there are
      for (let i = 0; i < (mail ? PER_EMAIL : 1); i++) if (await checkPass(given, found[i]?.pass ?? NOBODY) && found[i]) fit.push(found[i])
      if (!fit.length) throw new Stop(401, 'That login and password don’t match.')
      if (fit.length > 1) throw new Stop(400, 'More than one account uses that email and password. Log in with the username.')
      const [a] = fit
      await query('UPDATE accounts SET seen_at = now() WHERE id = $1', [a.id])
      return [person(a), await open(a.id)]
    },
    // forgot the password, without email: the recovery code sets a new one, and is swapped for a new code
    async 'POST recover'(_, b, ip) {
      await limit('recover:' + ip, 40, 3600)
      const mail = String(b.user ?? '').includes('@'), val = mail ? emailOf(b.user) : keyOf(b.user)
      await limit('recover:' + val, 12, 3600)
      const pass = await hashPass(passOf(b.password, val)), recovery = newRecovery()
      const [a] = await query(`UPDATE accounts SET pass = $3, recovery = $4, seen_at = now() WHERE ${mail ? 'email' : 'key'} = $1 AND recovery = $2 RETURNING id, email, name`, [val, recoveryHash(b.recovery), pass, recoveryHash(recovery)])
      if (!a) throw new Stop(400, 'That login and recovery code don’t match.')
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
    // adds an email to an account, or changes it. Once email can be sent, a code sent there has to come back first
    async 'POST email'(req, b) {
      const a = await need(req)
      await limit('email:' + a.id, 10, 3600)
      if (!(await checkPass(String(b.password ?? '').slice(0, 200), a.pass))) throw new Stop(400, 'That password isn’t right.')
      const email = emailOf(b.email), free = await room(email)
      if (!send) {
        if (email !== a.email && !free) throw full()
        await query('UPDATE accounts SET email = $2, email_checked_at = NULL WHERE id = $1 AND email IS DISTINCT FROM $2', [a.id, email])
        return [person({ ...a, email })]
      }
      const t = await start('email', { email, name: a.name, account: a.id }, free ? `Your KeyBlitz code is CODE\n\nType it on the KeyBlitz page to add this address to the account "${a.name}".\n\n${ABOUT}` : null)
      if (!free) await sendMail(email, 'Your KeyBlitz accounts', `Someone tried to add this email address to another KeyBlitz account, but it already has ${PER_EMAIL}, which is the most it can have.\n\nIf this wasn't you, you can ignore this email.`)
      return [t]
    },
    async 'POST forgot'(_, b, ip) {
      if (!send) throw new Stop(404, 'Not found.')
      await limit('forgot:' + ip, 10, 3600)
      // by email or by username. The answer is the same either way, and only the email says which usernames there are
      const mail = String(b.user ?? '').includes('@'), val = mail ? emailOf(b.user) : keyOf(b.user)
      const [one] = mail ? [{ email: val }] : await query('SELECT email FROM accounts WHERE key = $1 AND email IS NOT NULL', [val])
      const names = one ? (await query('SELECT name FROM accounts WHERE email = $1 AND name IS NOT NULL ORDER BY created_at', [one.email])).map(r => r.name) : []
      return [await start('reset', { email: one?.email ?? 'nobody:' + sha(val) }, names.length ? `Your KeyBlitz ${names.length > 1 ? 'usernames are' : 'username is'}:\n\n${names.join('\n')}\n\nTo choose a new password, type this code on the KeyBlitz page: CODE` : null)]
    },
    async 'POST code'(_, b, ip) {
      if (!send) throw new Stop(404, 'Not found.')
      await limit('code:' + ip, 60, 3600)
      const ticket = String(b.ticket ?? ''), code = String(b.code ?? '').replace(/\D/g, '')
      const wrong = new Stop(400, 'That code isn’t right, or it has run out. Check the newest email.')
      if (code.length !== 6) throw new Stop(400, 'Type all 6 digits.')
      // check the new password first, so a weak one doesn't use up the code
      const [peek] = await query('SELECT purpose FROM codes WHERE ticket = $1', [sha(ticket)])
      if (!peek) throw wrong
      const next = peek.purpose === 'reset' ? await hashPass(passOf(b.password, String(b.user ?? ''))) : null
      // the try is counted in the same step that reads the code, so guessing in parallel doesn't help
      const [c] = await query('UPDATE codes SET tries = tries + 1 WHERE ticket = $1 AND tries < $2 AND expires_at > now() RETURNING *', [sha(ticket), MAX_TRIES])
      if (!c || !timingSafeEqual(Buffer.from(c.code), Buffer.from(sha(ticket + code)))) throw wrong
      let target: string | null = null
      if (c.purpose === 'reset') {
        // the code is right, so it's safe to say which username doesn't fit. The code still works for another go
        const mine = await query('SELECT id, key FROM accounts WHERE email = $1 AND name IS NOT NULL', [c.email])
        target = (mine.length === 1 ? mine[0] : mine.find(m => m.key === keyOf(b.user)))?.id ?? null
        if (!target) throw new Stop(400, 'Type one of the usernames from the email.')
      }
      const [used] = await query('DELETE FROM codes WHERE ticket = $1 RETURNING ticket', [sha(ticket)])
      if (!used) throw wrong // already used
      let a: Row
      if (c.purpose === 'signup') {
        if (keyOf(c.name) === boss) throw taken()
        // the count is checked again in the same step, in case several codes were waiting
        ;[a] = await query('INSERT INTO accounts (email, name, key, pass, email_checked_at) SELECT $1, $2, $3, $4, now() WHERE (SELECT count(*) FROM accounts WHERE email = $1) < $5 ON CONFLICT (key) DO NOTHING RETURNING id, email, name', [c.email, c.name, keyOf(c.name), c.pass, PER_EMAIL])
        if (!a) throw taken()
      } else if (c.purpose === 'reset') {
        [a] = await query('UPDATE accounts SET pass = $2, seen_at = now() WHERE id = $1 RETURNING id, email, name', [target, next])
        if (a) await query('DELETE FROM sessions WHERE account_id = $1', [a.id])
      } else {
        const [old] = await query('SELECT email FROM accounts WHERE id = $1', [c.account_id])
        // the email now does the recovery code's job
        ;[a] = await query('UPDATE accounts SET email = $2, email_checked_at = now(), recovery = NULL, seen_at = now() WHERE id = $1 RETURNING id, email, name', [c.account_id, c.email])
        if (a && old?.email && old.email !== c.email) await sendMail(old.email, 'Your KeyBlitz email was changed', `The account "${a.name}" now uses a different email address. If you didn't do this, someone else may know the password.`).catch(() => {})
      }
      if (!a) throw wrong
      return [person(a), await open(a.id)]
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
      await query('DELETE FROM accounts WHERE id = $1', [a.id]) // sessions and players go with it
      if (a.email) await query('DELETE FROM codes WHERE email = $1', [a.email])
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
      const where = `($1 = '%%' OR key LIKE $1)`
      const [{ n }] = await query(`SELECT count(*)::int n FROM accounts WHERE ${where}`, [like])
      const rows = await query(`SELECT id, name, email IS NOT NULL AS mail, created_at, seen_at FROM accounts WHERE ${where} ORDER BY created_at DESC, id LIMIT ${PAGE} OFFSET $2`, [like, page * PAGE])
      return [{ total: n, size: PAGE, accounts: rows.map(r => ({ id: r.id, name: r.name, hasEmail: r.mail, made: r.created_at, lastUsed: r.seen_at, ...(r.id === a.id ? { you: true } : {}) })) }]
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
      const a = await need(req), [r] = await query('SELECT email, name, created_at, seen_at FROM accounts WHERE id = $1', [a.id])
      return [{ username: r.name, email: r.email, made: r.created_at, lastUsed: r.seen_at, players: (await players(a.id)).filter(p => p.data) }]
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
          if (p.data.set && p.data.set.name !== a.name && !isName(p.data.set.name)) p.data.set.name = ''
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
