// Runs the account code against a real local Postgres. Emails are caught, never sent.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { NetlifyDB } from '@netlify/database-dev'
import pg from 'pg'
import { makeApi, cleanup } from '../netlify/functions/lib/accounts.mts'
import { FIRST, LAST, isName, canon } from '../netlify/functions/lib/names.mjs'

let db, pool, api, mail = [], query
const O = 'https://game.example'
before(async () => {
  db = new NetlifyDB(); const url = await db.start(); await db.applyMigrations('./netlify/database/migrations')
  pool = new pg.Pool({ connectionString: url, max: 1 }); query = async (t, v = []) => (await pool.query(t, v)).rows
  api = makeApi({ query, send: async (to, subject, text) => { mail.push({ to, subject, text }) } })
})
after(async () => { await pool.end(); await db.stop() })

let nextIp = 0
const call = async (method, path, body, { cookie, ip = 'ip' + nextIp++, headers = {} } = {}) => {
  const r = await api(new Request(O + '/api/' + path, { method, headers: { ...(method === 'POST' ? { origin: O, 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers }, body: method === 'POST' ? JSON.stringify(body) : undefined }), ip)
  return { status: r.status, set: r.headers.get('set-cookie'), cookie: r.headers.get('set-cookie')?.split(';')[0], ...(await r.json()) }
}
const lastCode = () => mail.at(-1).subject.match(/^\d{6}/)?.[0]
const PASS = 'correct horse battery'
async function join(email) {
  const s = await call('POST', 'signup', { email, password: PASS, adult: true })
  return call('POST', 'code', { ticket: s.ticket, code: lastCode() })
}

test('sign up needs an adult, a good password and the emailed code', async () => {
  assert.equal((await call('POST', 'signup', { email: 'a@b.co', password: PASS })).status, 400)
  assert.equal((await call('POST', 'signup', { email: 'a@b.co', password: 'short', adult: true })).status, 400)
  assert.equal((await call('POST', 'signup', { email: 'a@b.co', password: 'password123', adult: true })).status, 400)
  assert.equal((await call('POST', 'signup', { email: 'a@b.co\nBcc: x@y.z', password: PASS, adult: true })).status, 400)
  const s = await call('POST', 'signup', { email: ' A@B.co ', password: PASS, adult: true })
  assert.equal(s.status, 200); assert.equal(mail.at(-1).to, 'a@b.co')
  assert.equal((await query('SELECT count(*)::int n FROM accounts'))[0].n, 0, 'no account before the code')
  const r = await call('POST', 'code', { ticket: s.ticket, code: lastCode() })
  assert.equal(r.email, 'a@b.co'); assert.match(r.set, /^__Host-kb=.+; Path=\/; HttpOnly; SameSite=Strict; Max-Age=\d+; Secure$/)
  assert.equal((await call('GET', 'me', null, { cookie: r.cookie })).email, 'a@b.co')
  assert.equal((await call('POST', 'code', { ticket: s.ticket, code: lastCode() })).status, 400, 'a code works once')
})

test('log in needs the password and then the code', async () => {
  await join('two@b.co')
  const n = mail.length
  assert.equal((await call('POST', 'login', { user: 'two@b.co', password: 'wrong wrong wrong' })).status, 401)
  assert.equal(mail.length, n, 'a wrong password sends no code')
  const l = await call('POST', 'login', { user: 'two@b.co', password: PASS })
  assert.equal(l.cookie, undefined, 'the password alone does not log in')
  const good = lastCode(), bad = good === '000000' ? '111111' : '000000'
  assert.equal((await call('POST', 'code', { ticket: l.ticket, code: bad })).status, 400)
  assert.ok((await call('POST', 'code', { ticket: l.ticket, code: good })).cookie)
})

test('five wrong codes end the code', async () => {
  const l = await call('POST', 'login', { user: 'two@b.co', password: PASS }), good = lastCode(), bad = good === '000000' ? '111111' : '000000'
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', 'code', { ticket: l.ticket, code: bad })).status, 400)
  assert.equal((await call('POST', 'code', { ticket: l.ticket, code: good })).status, 400)
})

test('codes run out', async () => {
  const l = await call('POST', 'login', { user: 'two@b.co', password: PASS })
  await query(`UPDATE codes SET expires_at = now() - interval '1 second'`)
  assert.equal((await call('POST', 'code', { ticket: l.ticket, code: lastCode() })).status, 400)
})

test('the page never says whether an address has an account', async () => {
  const known = await call('POST', 'signup', { email: 'two@b.co', password: PASS, adult: true })
  assert.match(mail.at(-1).text, /already have one/)
  const fresh = await call('POST', 'signup', { email: 'new@b.co', password: PASS, adult: true })
  assert.deepEqual(Object.keys(known).sort(), Object.keys(fresh).sort()); assert.equal(known.status, fresh.status)
  const n = mail.length, f = await call('POST', 'forgot', { email: 'nobody@b.co' })
  assert.equal(f.status, 200); assert.ok(f.ticket); assert.equal(mail.length, n)
  const a = await call('POST', 'login', { user: 'nobody@b.co', password: PASS }), b = await call('POST', 'login', { user: 'two@b.co', password: 'no no no no' })
  assert.equal(a.error, b.error)
})

test('a new password logs every device out', async () => {
  const old = await join('reset@b.co'), f = await call('POST', 'forgot', { email: 'reset@b.co' })
  assert.equal((await call('POST', 'code', { ticket: f.ticket, code: lastCode(), password: 'tiny' })).status, 400)
  const r = await call('POST', 'code', { ticket: f.ticket, code: lastCode(), password: 'another good phrase' })
  assert.equal(r.status, 200, 'a weak password did not use up the code')
  assert.equal((await call('GET', 'me', null, { cookie: old.cookie })).email, null)
  assert.equal((await call('POST', 'login', { user: 'reset@b.co', password: PASS })).status, 401)
  assert.equal((await call('POST', 'login', { user: 'reset@b.co', password: 'another good phrase' })).status, 200)
})

test('players sync, stale changes are refused, and accounts stay apart', async () => {
  const a = await join('sync@b.co'), b = await join('other@b.co'), save = xp => ({ set: { name: 'Turbo Falcon 27' }, xp })
  assert.equal((await call('GET', 'players')).status, 401)
  let r = await call('POST', 'players', { players: [{ id: 'pabc', v: 0, data: save(1) }] }, { cookie: a.cookie })
  assert.deepEqual(r.players, [{ id: 'pabc', v: 1, data: save(1) }])
  r = await call('POST', 'players', { players: [{ id: 'pabc', v: 1, data: save(2) }] }, { cookie: a.cookie }); assert.equal(r.players[0].v, 2)
  r = await call('POST', 'players', { players: [{ id: 'pabc', v: 1, data: save(9) }] }, { cookie: a.cookie }); assert.equal(r.players[0].data.xp, 2)
  assert.deepEqual((await call('GET', 'players', null, { cookie: b.cookie })).players, [])
  r = await call('POST', 'players', { players: [{ id: 'pabc', v: 2, data: { set: { name: 'Jane Smith' }, xp: 3 } }] }, { cookie: a.cookie })
  assert.equal(r.players[0].data.set.name, '', 'a real name is never stored')
  assert.equal((await call('POST', 'players', { players: [{ id: 'pbig', v: 0, data: { x: 'y'.repeat(70000) } }] }, { cookie: a.cookie })).status, 413)
  const d = await call('GET', 'data', null, { cookie: a.cookie }); assert.equal(d.email, 'sync@b.co'); assert.equal(d.players.length, 1); assert.ok(d.made && d.agreed && d.lastUsed && !JSON.stringify(d).includes('pass'))
  assert.equal((await call('GET', 'data')).status, 401)
  r = await call('POST', 'players', { players: [{ id: 'pabc', v: 3, data: null }] }, { cookie: a.cookie }); assert.equal(r.players[0].data, null)
})

test('log out, and delete with everything in the account', async () => {
  const a = await join('gone@b.co')
  await call('POST', 'players', { players: [{ id: 'pxyz', v: 0, data: { xp: 1 } }] }, { cookie: a.cookie })
  const id = (await query(`SELECT id FROM accounts WHERE email = 'gone@b.co'`))[0].id
  assert.equal((await call('POST', 'delete', { password: 'nope' }, { cookie: a.cookie })).status, 400)
  assert.equal((await call('POST', 'delete', { password: PASS }, { cookie: a.cookie })).status, 200)
  for (const t of ['sessions', 'players']) assert.equal((await query(`SELECT count(*)::int n FROM ${t} WHERE account_id = $1`, [id]))[0].n, 0)
  assert.equal((await query(`SELECT count(*)::int n FROM codes WHERE email = 'gone@b.co'`))[0].n, 0)
  const b = await join('out@b.co'); await call('POST', 'logout', {}, { cookie: b.cookie })
  assert.equal((await call('GET', 'me', null, { cookie: b.cookie })).email, null)
})

test('other sites cannot post, and guessing is slowed', async () => {
  assert.equal((await call('POST', 'login', {}, { headers: { origin: 'https://evil.example' } })).status, 403)
  assert.equal((await call('POST', 'login', {}, { headers: { 'content-type': 'text/plain' } })).status, 403)
  assert.equal((await call('GET', 'login')).status, 404); assert.equal((await call('GET', 'constructor')).status, 404)
  let last; for (let i = 0; i < 13; i++) last = await call('POST', 'login', { user: 'victim@b.co', password: 'guess guess ' + i })
  assert.equal(last.status, 429)
})

test('nothing readable is kept: no codes, passwords or addresses in counters', async () => {
  const rows = JSON.stringify([await query('SELECT * FROM limits'), await query('SELECT pass FROM accounts'), await query('SELECT ticket, code FROM codes')])
  assert.ok(!rows.includes('@') && !rows.includes(PASS) && !/"\d{6}"/.test(rows))
})

test('players sign up with a made-up username, and nothing else', async () => {
  const withMail = api, n = mail.length, NEW = 'another good phrase'
  for (const send of [null, async () => { throw new Error('no email may be sent') }]) {
    api = makeApi({ query, send }); const [name, other] = send ? ['Clever Raider 4321', 'Clever Raider 44'] : ['Turbo Falcon 27', 'Swift Ninja 31']
    try {
      assert.equal((await call('GET', 'ready')).ready, true)
      const { names } = await call('GET', 'names'); assert.equal(names.length, 4); assert.ok(names.every(isName))
      for (const bad of ['Jane Smith 12', 'jane@b.co', 'Turbo Falcon', 'Turbo Falcon 5', 'Turbo Falcon 27x', '', null, {}]) assert.equal((await call('POST', 'signup', { name: bad, password: PASS })).status, 400, String(bad))
      for (const bad of ['short', 'password1', '88888888', name.replaceAll(' ', '')]) assert.equal((await call('POST', 'signup', { name, password: bad })).status, 400, bad)
      const s = await call('POST', 'signup', { name, password: PASS, email: 'sneaky@b.co' })
      assert.equal(s.status, 200); assert.equal(s.name, name); assert.match(s.recovery, /^([A-HJ-NP-Z2-9]{4}-){3}[A-HJ-NP-Z2-9]{4}$/)
      const me = await call('GET', 'me', null, { cookie: s.cookie }); assert.equal(me.name, name); assert.equal(me.email, null)
      assert.equal((await query('SELECT email FROM accounts WHERE name = $1', [name]))[0].email, null)
      assert.equal((await call('POST', 'signup', { name: name.toUpperCase(), password: NEW })).status, 409)
      assert.equal((await call('POST', 'login', { user: name, password: NEW })).status, 401)
      const l = await call('POST', 'login', { user: ' ' + name.toLowerCase().replaceAll(' ', ''), password: PASS }); assert.ok(l.cookie); assert.equal(l.name, name); assert.equal(l.recovery, undefined)
      assert.equal((await call('POST', 'login', { user: 'Jane Smith', password: PASS })).error, (await call('POST', 'login', { user: other, password: PASS })).error)
      for (const recovery of ['AAAA-AAAA-AAAA-AAAA', '', undefined]) assert.equal((await call('POST', 'recover', { user: name, recovery, password: NEW })).status, 400)
      const r = await call('POST', 'recover', { user: name, recovery: s.recovery.toLowerCase().replaceAll('-', ' '), password: NEW })
      assert.ok(r.cookie); assert.notEqual(r.recovery, s.recovery); assert.equal((await call('GET', 'me', null, { cookie: l.cookie })).name, null, 'other devices are logged out')
      assert.equal((await call('POST', 'recover', { user: name, recovery: s.recovery, password: 'a third good phrase' })).status, 400, 'a recovery code works once')
      assert.equal((await call('POST', 'login', { user: name, password: PASS })).status, 401)
      assert.equal((await call('POST', 'newcode', { password: 'wrong wrong' }, { cookie: r.cookie })).status, 400)
      const c = await call('POST', 'newcode', { password: NEW }, { cookie: r.cookie }); assert.ok(c.recovery)
      assert.equal((await call('POST', 'recover', { user: name, recovery: r.recovery, password: 'a third good phrase' })).status, 400)
      assert.ok(!JSON.stringify(await query('SELECT * FROM accounts')).includes(c.recovery))
      const d = await call('GET', 'data', null, { cookie: r.cookie }); assert.equal(d.username, name); assert.equal(d.email, null)
      assert.equal((await call('POST', 'delete', { password: NEW }, { cookie: r.cookie })).status, 200); assert.equal((await call('GET', 'me', null, { cookie: r.cookie })).name, null)
      let last; for (let i = 0; i < 13; i++) last = await call('POST', 'recover', { user: other, recovery: 'x' + i, password: PASS }); assert.equal(last.status, 429)
    } finally { api = withMail }
  }
  assert.equal(mail.length, n)
})

test('parent accounts: closed to new ones without email, but old ones still open', async () => {
  await join('early@b.co'); const withMail = api; api = makeApi({ query, send: null })
  try {
    assert.equal((await call('POST', 'signup', { email: 'new2@b.co', password: PASS, adult: true })).status, 404)
    for (const p of ['forgot', 'code']) assert.equal((await call('POST', p, { email: 'early@b.co' })).status, 404)
    const l = await call('POST', 'login', { user: 'early@b.co', password: PASS }); assert.ok(l.cookie); assert.equal(l.email, 'early@b.co')
    assert.equal((await call('POST', 'recover', { user: 'early@b.co', recovery: '', password: PASS })).status, 400, 'an account with no recovery code cannot be opened')
  } finally { api = withMail }
  assert.ok((await call('POST', 'login', { user: 'early@b.co', password: PASS })).ticket, 'with email on, it needs a code')
  assert.equal((await call('POST', 'recover', { user: 'early@b.co', recovery: 'x', password: PASS })).status, 404, 'no way round the code')
})

test('a year without use removes the account', async () => {
  await join('old@b.co'); await query(`UPDATE accounts SET seen_at = now() - interval '366 days' WHERE email = 'old@b.co'`); await cleanup(query)
  assert.deepEqual(await query(`SELECT id FROM accounts WHERE email = 'old@b.co'`), []); assert.ok((await query('SELECT id FROM accounts')).length)
})

test('the server and the game use the same names', () => {
  const s = readFileSync('site/js/store.js', 'utf8')
  assert.ok(s.includes(`'${FIRST.join(' ')}'`) && s.includes(`'${LAST.join(' ')}'`)); assert.equal(canon('TURBO falcon-27'), 'Turbo Falcon 27'); for (const a of FIRST) for (const b of LAST) assert.equal(canon(`${a}${b}99`.toLowerCase()), `${a} ${b} 99`)
  assert.ok(isName('Turbo Falcon 27') && !isName('Jane Smith 12'))
})

test('only the account named in ADMIN_USERNAME is admin', async () => {
  const main = api, name = 'Turbo Falcon 4321', other = 'Turbo Falcon 4322', N = { password: PASS }
  try {
    const s = await call('POST', 'signup', { name, ...N }), o = await call('POST', 'signup', { name: other, ...N, admin: true })
    assert.equal(s.admin, undefined, 'nobody is admin until it is set')
    api = makeApi({ query, send: null, admin: 'turbofalcon4321' })
    assert.equal((await call('GET', 'me', null, { cookie: s.cookie })).admin, true)
    assert.equal((await call('POST', 'login', { user: name, ...N })).admin, true)
    for (const r of [await call('GET', 'me', null, { cookie: o.cookie }), await call('GET', 'me'), await call('POST', 'login', { user: other, ...N, admin: true })]) assert.equal(r.admin, undefined)
    assert.equal((await call('POST', 'delete', N, { cookie: s.cookie })).status, 200)
    assert.equal((await call('POST', 'signup', { name, ...N })).status, 409, 'the name stays taken')
    api = makeApi({ query, send: null, admin: 'not a username' })
    assert.equal((await call('GET', 'me')).admin, undefined); assert.equal((await call('GET', 'me', null, { cookie: o.cookie })).admin, undefined)
  } finally { api = main }
})

test('only the admin can see, reset or delete accounts', async () => {
  const main = api, name = 'Pixel Shark 5001', kid = 'Pixel Shark 5002', N = { password: PASS }
  try {
    api = makeApi({ query, send: null })
    const s = await call('POST', 'signup', { name, ...N }), k = await call('POST', 'signup', { name: kid, ...N })
    for (const path of ['admin/accounts', 'admin/reset', 'admin/delete']) assert.equal((await call('POST', path, N, { cookie: s.cookie })).status, 404, 'closed while no admin is set')
    api = makeApi({ query, send: null, admin: name })
    const list = await call('POST', 'admin/accounts', { find: 'pixel shark 500' }, { cookie: s.cookie })
    assert.equal(list.total, 2); assert.deepEqual(Object.keys(list.accounts.find(a => a.name === kid)).sort(), ['id', 'lastUsed', 'made', 'name'])
    assert.equal((await call('POST', 'admin/accounts', { find: "%' OR 1=1 --" }, { cookie: s.cookie })).total, 0)
    assert.ok((await call('POST', 'admin/accounts', {}, { cookie: s.cookie })).total >= 2)
    const id = list.accounts.find(a => a.name === kid).id, own = list.accounts.find(a => a.name === name).id
    for (const path of ['admin/accounts', 'admin/reset', 'admin/delete']) for (const cookie of [k.cookie, undefined]) assert.equal((await call('POST', path, { id: own, admin: true, ...N }, { cookie })).status, 404)
    for (const path of ['admin/reset', 'admin/delete']) {
      assert.equal((await call('POST', path, { id, password: 'wrong wrong' }, { cookie: s.cookie })).status, 400, 'needs the password again')
      assert.equal((await call('POST', path, { id: own, ...N }, { cookie: s.cookie })).status, 400, 'not on the admin account')
    }
    const { recovery } = await call('POST', 'admin/reset', { id, ...N }, { cookie: s.cookie })
    assert.equal((await call('POST', 'recover', { user: kid, recovery: k.recovery, password: 'new purple boats' })).status, 400, 'the old code stops')
    const back = await call('POST', 'recover', { user: kid, recovery, password: 'new purple boats' }); assert.equal(back.status, 200); assert.equal(back.admin, undefined)
    assert.equal((await call('POST', 'admin/delete', { id, ...N }, { cookie: s.cookie })).status, 200)
    assert.equal((await call('GET', 'me', null, { cookie: back.cookie })).name, null)
    assert.equal((await call('POST', 'login', { user: kid, password: 'new purple boats' })).status, 401)
  } finally { api = main }
})
