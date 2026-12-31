// The admin area's half of the server. Every route checks who is asking, from the database, on every call.
// Helpers look after players. Admins also see emails and progress, change roles and settings, and delete accounts. Only the owner can touch another admin.
import { choose, keyOf } from './names.mjs'

type Row = Record<string, any>
export const RANK: Record<string, number> = { player: 0, helper: 1, admin: 2, owner: 3 }
const UNLOCK_MINUTES = 15
const PAGE = 25
const DAY = 86_400_000

// what the page shows about one player's save. Never trust its shape: it came from a browser
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)
const obj = (x: unknown): Row => (x && typeof x === 'object' && !Array.isArray(x) ? x : {})
export function summary(d: Row) {
  const days = obj(d.days), keys = Object.values(obj(d.keys)).filter(Array.isArray) as number[][], hit = keys.reduce((a, k) => a + num(k[0]), 0), miss = keys.reduce((a, k) => a + num(k[1]), 0)
  const since = new Date(Date.now() - 6 * DAY).toISOString().slice(0, 10), best: Row = {}
  for (const [g, l] of Object.entries(obj(d.hi))) if (/^[a-z-]{2,20}$/.test(g) && Array.isArray(l) && num(l[0]?.s)) best[g] = num(l[0].s)
  return {
    level: Math.floor((1 + Math.sqrt(1 + 4 * Math.max(0, num(d.xp)) / 60)) / 2), stages: Object.keys(obj(d.st)).length, lessons: Object.keys(obj(d.ios)).length, awards: Object.keys(obj(d.aw)).length,
    accuracy: hit + miss ? Math.floor(hit / (hit + miss) * 100) : null, wpm: best.speed ?? null, minutes: Math.round(Object.values(days).reduce((a: number, b) => a + num(b), 0) / 60),
    week: Math.round(Object.entries(days).reduce((a, [k, v]) => a + (k >= since ? num(v) : 0), 0) / 60), best
  }
}

type Tools = {
  query: (text: string, values?: unknown[]) => Promise<Row[]>
  boss: string | null
  who: (req: Request) => Promise<Row | null>
  roleOf: (a: Row) => string
  stop: (status: number, message: string) => Error
  limit: (key: string, max: number, seconds: number) => Promise<void>
  checkPass: (pass: string, stored: string) => Promise<boolean>
  emailOf: (x: unknown) => string
  room: (email: string) => Promise<boolean>
  full: () => Error
  newRecovery: () => string
  recoveryHash: (x: unknown) => string
}

export function adminRoutes({ query, boss, who, roleOf, stop, limit, checkPass, emailOf, room, full, newRecovery, recoveryHash }: Tools) {
  // staff of at least this rank, or the same answer as a page that isn't there
  async function staff(req: Request, least = 'helper') {
    const a = await who(req)
    if (!a || RANK[roleOf(a)] < RANK[least]) throw stop(404, 'Not found.')
    return { ...a, rank: RANK[roleOf(a)] } as Row
  }
  // the same, for making changes: the password was typed again on this device in the last few minutes
  async function open(req: Request, least = 'helper') {
    const a = await staff(req, least)
    if (!a.unlocked) throw stop(423, 'Type your password to make changes.')
    await limit('admin:' + a.id, 200, 3600)
    return a
  }
  const log = (by: string, about: string | null, action: string, detail = '') => query('INSERT INTO admin_log (by_id, about_id, action, detail) VALUES ($1, $2, $3, $4)', [by, about, action, detail || null])
  const idOf = (x: unknown) => { if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(String(x))) throw stop(400, 'Pick an account.'); return String(x) }
  const roleSql = `CASE WHEN a.key = $1 THEN 'owner' ELSE a.role END`
  // the account being changed. It can't be the person's own, and has to rank below them
  async function target(me: Row, b: Row) {
    const id = idOf(b.id)
    if (id === me.id) throw stop(400, 'Use your profile page to change your own account.')
    const [t] = await query('SELECT id, name, key, email, role, paused_at FROM accounts WHERE id = $1', [id])
    if (!t) throw stop(404, 'That account is gone.')
    if (RANK[roleOf(t)] >= me.rank) throw stop(403, roleOf(t) === 'owner' ? 'The owner’s account can’t be changed here.' : 'Only the owner can change another admin’s account.')
    return t
  }
  const setting = async (k: string) => (await query('SELECT v FROM settings WHERE k = $1', [k]))[0]?.v ?? ''
  const logRows = (where: string, values: unknown[]) => query(`SELECT l.id::text id, l.at, l.action, l.detail, l.by_id, l.about_id, x.name by, y.name about FROM admin_log l LEFT JOIN accounts x ON x.id = l.by_id LEFT JOIN accounts y ON y.id = l.about_id ${where}`, values)
  const logOut = (r: Row) => ({ id: r.id, at: r.at, action: r.action, detail: r.detail, by: r.by ?? 'Deleted account', about: r.about ?? null, ...(r.about_id ? { aboutId: r.about_id } : {}) })

  const routes: Record<string, (req: Request, body: Row, ip: string) => Promise<[unknown, string?]>> = {
    async 'POST admin/unlock'(req, b) {
      const a = await staff(req)
      await limit('unlock:' + a.id, 12, 3600)
      if (!(await checkPass(String(b.password ?? '').slice(0, 200), a.pass))) throw stop(400, 'That password isn’t right.')
      await query(`UPDATE sessions SET unlocked_until = now() + $2 * interval '1 minute' WHERE token = $1`, [a.token, UNLOCK_MINUTES])
      return [{ minutes: UNLOCK_MINUTES }]
    },
    async 'POST admin/lock'(req) {
      const a = await staff(req)
      await query('UPDATE sessions SET unlocked_until = NULL WHERE token = $1', [a.token])
      return [{ ok: true }]
    },
    async 'GET admin/overview'(req) {
      const a = await staff(req)
      const [n] = await query(`SELECT count(*)::int total, count(*) FILTER (WHERE created_at > now() - interval '1 day')::int new1, count(*) FILTER (WHERE created_at > now() - interval '7 days')::int new7, count(*) FILTER (WHERE created_at > now() - interval '30 days')::int new30,
        count(*) FILTER (WHERE seen_at > now() - interval '1 day')::int seen1, count(*) FILTER (WHERE seen_at > now() - interval '7 days')::int seen7, count(*) FILTER (WHERE seen_at > now() - interval '30 days')::int seen30,
        count(*) FILTER (WHERE paused_at IS NOT NULL)::int paused, count(*) FILTER (WHERE email IS NULL)::int "noEmail", count(*) FILTER (WHERE a.role = 'helper' AND a.key IS DISTINCT FROM $1)::int helpers, count(*) FILTER (WHERE a.role = 'admin' AND a.key IS DISTINCT FROM $1)::int admins,
        (SELECT count(*)::int FROM sessions WHERE expires_at > now()) devices, (SELECT count(*)::int FROM players WHERE data IS NOT NULL) saves FROM accounts a`, [boss])
      const days = await query(`SELECT to_char(d, 'YYYY-MM-DD') "day", (SELECT count(*)::int FROM accounts WHERE created_at >= d AND created_at < d + interval '1 day') n FROM generate_series(date_trunc('day', now()) - interval '29 days', date_trunc('day', now()), interval '1 day') d ORDER BY d`)
      return [{ ...n, days, signups: (await setting('signups')) !== 'off', notice: await setting('notice'), role: roleOf(a), unlocked: a.unlocked }]
    },
    // usernames and dates only. Emails and progress stay out of the list
    async 'POST admin/accounts'(req, b) {
      const a = await staff(req), page = Math.max(0, Math.min(10_000, Math.floor(+b.page) || 0)), values: unknown[] = [boss], where = ['true']
      const text = String(b.find ?? '').trim().slice(0, 200)
      if (text.includes('@')) { // a whole email address, for admins
        if (a.rank < RANK.admin) throw stop(400, 'Search by username.')
        where.push(`a.email = $${values.push(emailOf(text))}`)
      } else if (text) { const k = keyOf(text); where.push(k ? `a.key LIKE $${values.push('%' + k + '%')}` : 'false') }
      const ROLES: Row = { player: `a.role = 'player' AND a.key IS DISTINCT FROM $1`, helper: `a.role = 'helper' AND a.key IS DISTINCT FROM $1`, admin: `(a.role = 'admin' OR a.key = $1)` }
      if (Object.hasOwn(ROLES, b.role)) where.push(ROLES[b.role])
      const STATE: Row = { paused: 'a.paused_at IS NOT NULL', noemail: 'a.email IS NULL', new: `a.created_at > now() - interval '7 days'`, quiet: `a.seen_at < now() - interval '90 days'` }
      if (Object.hasOwn(STATE, b.state)) where.push(STATE[b.state])
      const SORT: Row = { new: 'a.created_at DESC', old: 'a.created_at', seen: 'a.seen_at DESC', name: 'a.key' }, w = where.join(' AND ')
      const [{ n }] = await query(`SELECT count(*)::int n, $1::text x FROM accounts a WHERE ${w}`, values)
      const rows = await query(`SELECT a.id, a.name, ${roleSql} role, a.email IS NOT NULL "hasEmail", a.paused_at IS NOT NULL paused, a.created_at made, a.seen_at "lastUsed" FROM accounts a WHERE ${w} ORDER BY ${Object.hasOwn(SORT, b.sort) ? SORT[b.sort] : SORT.new}, a.id LIMIT ${PAGE} OFFSET ${page * PAGE}`, values)
      return [{ total: n, size: PAGE, accounts: rows.map(r => ({ ...r, ...(r.id === a.id ? { you: true } : {}) })) }]
    },
    // one account. Helpers don't get progress, and nobody gets the email without asking for it
    async 'POST admin/account'(req, b) {
      const a = await staff(req), id = idOf(b.id)
      const [r] = await query(`SELECT a.id, a.name, ${roleSql} role, a.email IS NOT NULL "hasEmail", a.recovery IS NOT NULL "hasCode", a.paused_at "pausedAt", a.created_at made, a.seen_at "lastUsed", (SELECT count(*)::int FROM sessions s WHERE s.account_id = a.id AND s.expires_at > now()) devices FROM accounts a WHERE a.id = $2`, [boss, id])
      if (!r) throw stop(404, 'That account is gone.')
      const out: Row = { ...r, you: id === a.id, canChange: id !== a.id && RANK[r.role] < a.rank }
      if (a.rank >= RANK.admin) {
        out.players = (await query('SELECT data FROM players WHERE account_id = $1 AND data IS NOT NULL', [id])).map(p => { try { return summary(obj(JSON.parse(p.data))) } catch { return summary({}) } })
        out.log = (await logRows('WHERE l.about_id = $1 ORDER BY l.id DESC LIMIT 20', [id])).map(logOut)
      }
      return [out]
    },
    // looking at an email is written down, like a change
    async 'POST admin/see-email'(req, b) {
      const a = await open(req, 'admin'), id = idOf(b.id), [r] = await query('SELECT email FROM accounts WHERE id = $1', [id])
      if (!r) throw stop(404, 'That account is gone.')
      if (id !== a.id) await log(a.id, id, 'saw-email')
      return [{ email: r.email }]
    },
    async 'POST admin/role'(req, b) {
      const a = await open(req, 'admin'), role = String(b.role)
      if (!['player', 'helper', 'admin'].includes(role)) throw stop(400, 'Pick a role.')
      const t = await target(a, b)
      if (t.role === role) return [{ role }]
      if (role !== 'player' && t.paused_at) throw stop(400, 'Unpause the account first.')
      // the old role is checked in the same step, in case someone else changed it meanwhile
      const [ok] = await query('UPDATE accounts SET role = $2 WHERE id = $1 AND role = $3 RETURNING id', [t.id, role, t.role])
      if (!ok) throw stop(409, 'Someone just changed that account. Open it again.')
      await query('UPDATE sessions SET unlocked_until = NULL WHERE account_id = $1', [t.id])
      await log(a.id, t.id, 'role', `${t.role} to ${role}`)
      return [{ role }]
    },
    // a new recovery code for a player who lost theirs. The player sets the new password, so staff never know it
    async 'POST admin/reset'(req, b) {
      const a = await open(req), t = await target(a, b), recovery = newRecovery()
      await query('UPDATE accounts SET recovery = $2 WHERE id = $1', [t.id, recoveryHash(recovery)])
      await log(a.id, t.id, 'reset')
      return [{ recovery }]
    },
    async 'POST admin/logout'(req, b) {
      const a = await open(req), t = await target(a, b)
      const gone = await query('DELETE FROM sessions WHERE account_id = $1 RETURNING 1 one', [t.id])
      await log(a.id, t.id, 'logout')
      return [{ devices: gone.length }]
    },
    async 'POST admin/pause'(req, b) {
      const a = await open(req), t = await target(a, b), on = b.on === true
      await query('UPDATE accounts SET paused_at = CASE WHEN $2 THEN coalesce(paused_at, now()) END WHERE id = $1', [t.id, on])
      if (on) await query('DELETE FROM sessions WHERE account_id = $1', [t.id])
      if (on !== !!t.paused_at) await log(a.id, t.id, on ? 'pause' : 'unpause')
      return [{ paused: on }]
    },
    // for a username that gives away a real name, or is unkind. The old one isn't written down
    async 'POST admin/rename'(req, b) {
      const a = await open(req), t = await target(a, b), c = choose(b.name)
      if (!c.name) throw stop(400, c.error!)
      if (keyOf(c.name) === boss || (await query('SELECT id FROM accounts WHERE key = $1 AND id <> $2', [keyOf(c.name), t.id])).length) throw stop(409, 'Someone has that username already. Pick another one.')
      await query('UPDATE accounts SET name = $2, key = $3 WHERE id = $1', [t.id, c.name, keyOf(c.name)])
      // the name is in the saved players too
      for (const p of await query('SELECT id, data, v FROM players WHERE account_id = $1 AND data IS NOT NULL', [t.id])) {
        const d = JSON.parse(p.data); if (!d?.set || d.set.name !== t.name) continue
        d.set.name = c.name; d.set.t = Math.max(Date.now(), num(d.set.t) + 1)
        await query('UPDATE players SET data = $3, v = v + 1 WHERE account_id = $1 AND id = $2 AND v = $4', [t.id, p.id, JSON.stringify(d), p.v])
      }
      await log(a.id, t.id, 'rename')
      return [{ name: c.name }]
    },
    async 'POST admin/email'(req, b) {
      const a = await open(req, 'admin'), t = await target(a, b), email = emailOf(b.email)
      if (email !== t.email && !(await room(email))) throw full()
      await query('UPDATE accounts SET email = $2, email_checked_at = NULL WHERE id = $1 AND email IS DISTINCT FROM $2', [t.id, email])
      await log(a.id, t.id, 'email')
      return [{ ok: true }]
    },
    async 'POST admin/delete'(req, b) {
      const a = await open(req, 'admin'), t = await target(a, b)
      if (keyOf(b.name) !== (t.key || 'delete')) throw stop(400, 'Type the username exactly to delete the account.')
      await query('DELETE FROM accounts WHERE id = $1', [t.id]) // devices and players go with it
      if (t.email) await query('DELETE FROM codes WHERE email = $1', [t.email])
      await log(a.id, null, 'delete')
      return [{ ok: true }]
    },
    async 'POST admin/settings'(req, b) {
      const a = await open(req, 'admin'), put = (k: string, v: string) => query('INSERT INTO settings (k, v) VALUES ($1, $2) ON CONFLICT (k) DO UPDATE SET v = excluded.v', [k, v])
      if (typeof b.signups === 'boolean') { await put('signups', b.signups ? 'on' : 'off'); await log(a.id, null, b.signups ? 'signups-on' : 'signups-off') }
      if (typeof b.notice === 'string') { const v = b.notice.replace(/\s+/g, ' ').trim(); if (v.length > 160) throw stop(400, 'Keep the notice under 160 letters.'); await put('notice', v); await log(a.id, null, 'notice', v || 'removed') }
      return [{ signups: (await setting('signups')) !== 'off', notice: await setting('notice') }]
    },
    async 'POST admin/log'(req, b) {
      await staff(req, 'admin')
      const page = Math.max(0, Math.min(10_000, Math.floor(+b.page) || 0)), [{ n }] = await query('SELECT count(*)::int n FROM admin_log')
      return [{ total: n, size: PAGE, log: (await logRows(`ORDER BY l.id DESC LIMIT ${PAGE} OFFSET $1`, [page * PAGE])).map(logOut) }]
    }
  }
  return { routes, setting }
}
