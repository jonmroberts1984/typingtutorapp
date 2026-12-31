// Runs the account code against a real local Postgres. Emails are caught, never sent.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { NetlifyDB } from '@netlify/database-dev'
import pg from 'pg'
import { makeApi, cleanup } from '../netlify/functions/lib/accounts.mts'
import { FIRST, LAST, isName, choose, keyOf } from '../netlify/functions/lib/names.mjs'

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
let made = 0
const fresh = () => 'Tester ' + ['one', 'two', 'six', 'ten'][made % 4] + ' ' + (++made + 100)
// makes an account the way it will work once email can be sent
async function join(email, name = fresh()) {
  const s = await call('POST', 'signup', { name, email, password: PASS })
  return call('POST', 'code', { ticket: s.ticket, code: lastCode() })
}

test('with email on: sign up needs a username, a good password and the emailed code', async () => {
  const N = { name: 'Star Fox', email: 'a@b.co', password: PASS }
  for (const bad of [{ name: '' }, { name: 'a@b.co' }, { email: '' }, { email: 'a@b.co\nBcc: x@y.z' }, { password: 'short' }, { password: 'password123' }, { password: 'starfox 2000' }]) assert.equal((await call('POST', 'signup', { ...N, ...bad })).status, 400, JSON.stringify(bad))
  const s = await call('POST', 'signup', { ...N, email: ' A@B.co ' })
  assert.equal(s.status, 200); assert.equal(s.cookie, undefined); assert.equal(mail.at(-1).to, 'a@b.co'); assert.match(mail.at(-1).text, /If a child gave us your address/)
  assert.equal((await query('SELECT count(*)::int n FROM accounts'))[0].n, 0, 'no account before the code')
  const r = await call('POST', 'code', { ticket: s.ticket, code: lastCode() })
  assert.equal(r.email, 'a@b.co'); assert.equal(r.name, 'Star Fox'); assert.equal(r.recovery, undefined); assert.match(r.set, /^__Host-kb=.+; Path=\/; HttpOnly; SameSite=Strict; Max-Age=\d+; Secure$/)
  assert.ok((await query('SELECT email_checked_at c FROM accounts'))[0].c)
  assert.equal((await call('GET', 'me', null, { cookie: r.cookie })).email, 'a@b.co')
  assert.equal((await call('POST', 'code', { ticket: s.ticket, code: lastCode() })).status, 400, 'a code works once')
  for (const user of ['star fox', 'STARFOX', 'Star_Fox', 'A@b.co']) assert.equal((await call('POST', 'login', { user, password: PASS })).name, 'Star Fox', user)
  assert.equal((await call('POST', 'signup', { ...N, name: 'starfox' })).status, 409)
})

test('two people waiting for the same username: the first code wins', async () => {
  const [a, b] = [await call('POST', 'signup', { name: 'Race Car', email: 'r1@b.co', password: PASS }), await call('POST', 'signup', { name: 'racecar', email: 'r2@b.co', password: PASS })]
  const [c1, c2] = mail.slice(-2).map(m => m.subject.slice(0, 6))
  assert.equal((await call('POST', 'code', { ticket: b.ticket, code: c2 })).name, 'racecar'); assert.equal((await call('POST', 'code', { ticket: a.ticket, code: c1 })).status, 409)
})

test('five wrong codes end the code', async () => {
  await join('two@b.co'); const l = await call('POST', 'forgot', { user: 'two@b.co' }), good = lastCode(), bad = good === '000000' ? '111111' : '000000'
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', 'code', { ticket: l.ticket, code: bad, password: PASS })).status, 400)
  assert.equal((await call('POST', 'code', { ticket: l.ticket, code: good, password: PASS })).status, 400)
})

test('codes run out', async () => {
  const l = await call('POST', 'forgot', { user: 'two@b.co' })
  await query(`UPDATE codes SET expires_at = now() - interval '1 second'`)
  assert.equal((await call('POST', 'code', { ticket: l.ticket, code: lastCode(), password: PASS })).status, 400)
})

test('the page never says whether an address has an account', async () => {
  const n = mail.length, known = await call('POST', 'forgot', { user: 'two@b.co' })
  assert.equal(mail.length, n + 1)
  for (const user of ['nobody@b.co', 'No Such Player']) { const f = await call('POST', 'forgot', { user }); assert.deepEqual([f.status, Object.keys(f)], [known.status, Object.keys(known)]); assert.equal(mail.length, n + 1) }
  const a = await call('POST', 'login', { user: 'nobody@b.co', password: PASS }), b = await call('POST', 'login', { user: 'two@b.co', password: 'no no no no' })
  assert.equal(a.error, b.error)
})

test('a family can share an email, up to five accounts', async () => {
  const kids = ['Anna Rocket', 'Ben Rocket', 'Cat Rocket', 'Dan Rocket', 'Eve Rocket']; for (const k of kids) assert.equal((await join('fam@b.co', k)).name, k)
  const n = mail.length, s = await call('POST', 'signup', { name: 'Six Rocket', email: 'fam@b.co', password: PASS }); assert.ok(s.ticket); assert.equal(mail.length, n + 1); assert.equal(lastCode(), undefined)
  const same = await call('POST', 'login', { user: 'fam@b.co', password: PASS }); assert.equal(same.status, 400); assert.match(same.error, /username/)
  await query('DELETE FROM limits')
  const f = await call('POST', 'forgot', { user: 'ben rocket' }); assert.equal(mail.at(-1).to, 'fam@b.co'); for (const k of kids) assert.ok(mail.at(-1).text.includes(k))
  const NEW = 'another good phrase', c = { ticket: f.ticket, code: lastCode(), password: NEW }
  for (const user of [undefined, 'fam@b.co', 'Star Fox']) assert.match((await call('POST', 'code', { ...c, user })).error, /one of the usernames/)
  assert.equal((await call('POST', 'code', { ...c, user: 'benrocket' })).name, 'Ben Rocket')
  assert.equal((await call('POST', 'login', { user: 'fam@b.co', password: NEW })).name, 'Ben Rocket')
  assert.equal((await call('POST', 'login', { user: 'Anna Rocket', password: PASS })).status, 200)
})

test('a new password logs every device out', async () => {
  const old = await join('reset@b.co'), f = await call('POST', 'forgot', { user: 'reset@b.co' })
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
  const d = await call('GET', 'data', null, { cookie: a.cookie }); assert.equal(d.email, 'sync@b.co'); assert.equal(d.players.length, 1); assert.ok(d.made && d.lastUsed && !JSON.stringify(d).includes('pass'))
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

test('without sending email: username, email and password, and a recovery code', async () => {
  const main = api, n = mail.length, NEW = 'another good phrase', name = 'Goal King 7', email = 'king@b.co', N = { name, email, password: PASS }
  api = makeApi({ query, send: null })
  try {
    assert.equal((await call('GET', 'ready')).ready, true)
    const { names } = await call('GET', 'names'); assert.equal(names.length, 4); assert.ok(names.every(isName))
    for (const bad of [{ name: '' }, { name: 'ab' }, { name: 'king@b.co' }, { name: 'Sam 2016' }, { name: 'admin' }, { name: null }, { name: {} }, { email: undefined }, { email: 'king' }, { password: 'short' }, { password: 'goalking7' }]) assert.equal((await call('POST', 'signup', { ...N, ...bad })).status, 400, JSON.stringify(bad))
    const s = await call('POST', 'signup', N)
    assert.deepEqual([s.status, s.name, s.email], [200, name, email]); assert.match(s.recovery, /^([A-HJ-NP-Z2-9]{4}-){3}[A-HJ-NP-Z2-9]{4}$/)
    assert.equal((await query('SELECT email_checked_at c FROM accounts WHERE name = $1', [name]))[0].c, null)
    assert.equal((await call('POST', 'signup', { ...N, name: 'goal_KING 7', email: 'x@b.co' })).status, 409)
    for (const user of [name, ' goalking7', 'King@B.co ']) assert.equal((await call('POST', 'login', { user, password: PASS })).name, name)
    for (const user of [name, email]) assert.equal((await call('POST', 'login', { user, password: NEW })).status, 401)
    let r = await call('POST', 'players', { players: [{ id: 'pown', v: 0, data: { set: { name }, xp: 3 } }] }, { cookie: s.cookie }); assert.equal(r.players[0].data.set.name, name, 'their own username is kept')
    for (const p of ['forgot', 'code']) assert.equal((await call('POST', p, { user: email })).status, 404)
    for (const recovery of ['AAAA-AAAA-AAAA-AAAA', '', undefined]) assert.equal((await call('POST', 'recover', { user: name, recovery, password: NEW })).status, 400)
    r = await call('POST', 'recover', { user: email, recovery: s.recovery.toLowerCase().replaceAll('-', ' '), password: NEW })
    assert.ok(r.cookie); assert.notEqual(r.recovery, s.recovery); assert.equal((await call('GET', 'me', null, { cookie: s.cookie })).name, null, 'other devices are logged out')
    assert.equal((await call('POST', 'recover', { user: name, recovery: s.recovery, password: PASS })).status, 400, 'a recovery code works once')
    const c = await call('POST', 'newcode', { password: NEW }, { cookie: r.cookie }); assert.ok(c.recovery); assert.ok(!JSON.stringify(await query('SELECT * FROM accounts')).includes(c.recovery))
    assert.equal((await call('POST', 'email', { email: 'new@b.co', password: 'wrong wrong' }, { cookie: r.cookie })).status, 400); assert.equal((await call('POST', 'email', { email: 'new@b.co', password: NEW })).status, 401)
    assert.equal((await call('POST', 'email', { email: 'fam@b.co', password: NEW }, { cookie: r.cookie })).status, 409)
    assert.equal((await call('POST', 'email', { email: 'new@b.co', password: NEW }, { cookie: r.cookie })).email, 'new@b.co')
    assert.equal((await call('POST', 'login', { user: 'new@b.co', password: NEW })).name, name); assert.equal((await call('POST', 'login', { user: email, password: NEW })).status, 401)
    const d = await call('GET', 'data', null, { cookie: r.cookie }); assert.deepEqual([d.username, d.email], [name, 'new@b.co'])
    let last; for (let i = 0; i < 13; i++) last = await call('POST', 'recover', { user: 'someone', recovery: 'x' + i, password: PASS }); assert.equal(last.status, 429)
  } finally { api = main }
  assert.equal(mail.length, n)
})

test('accounts made before emails still work, and can add one', async () => {
  const main = api, name = 'Swift Ninja 31'
  const { hashPass } = await import('../netlify/functions/lib/accounts.mts'); await query('INSERT INTO accounts (name, key, pass) VALUES ($1, $2, $3)', [name, keyOf(name), await hashPass(PASS)])
  api = makeApi({ query, send: null })
  try {
    const l = await call('POST', 'login', { user: 'swiftninja31', password: PASS }); assert.equal(l.name, name); assert.equal(l.email, null)
    assert.equal((await call('POST', 'email', { email: 'late@b.co', password: PASS }, { cookie: l.cookie })).email, 'late@b.co')
    api = main // once email can be sent, a change needs the code, and the old address is told
    const e = await call('POST', 'email', { email: 'later@b.co', password: PASS }, { cookie: l.cookie }); assert.ok(e.ticket); assert.equal((await call('GET', 'me', null, { cookie: l.cookie })).email, 'late@b.co')
    assert.equal((await call('POST', 'code', { ticket: e.ticket, code: lastCode() })).email, 'later@b.co'); assert.equal(mail.at(-1).to, 'late@b.co')
  } finally { api = main }
})

test('the new columns fit accounts that are already there', async () => {
  const old = new NetlifyDB(), { mkdtempSync, cpSync, readdirSync } = await import('node:fs'), M = 'netlify/database/migrations/', dir = mkdtempSync('/tmp/kb-')
  const p = new pg.Pool({ connectionString: await old.start(), max: 1 })
  try {
    for (const f of readdirSync(M).filter(f => f < '20261231')) cpSync(M + f, dir + '/' + f); await old.applyMigrations(dir)
    await p.query(`INSERT INTO accounts (name, pass) VALUES ('Turbo Falcon 27', 'x')`); await p.query(readFileSync(M + '20261231010000_emails.sql', 'utf8'))
    assert.equal((await p.query('SELECT key FROM accounts')).rows[0].key, 'turbofalcon27')
  } finally { await p.end(); await old.stop() }
})

test('usernames: free choice, without rude words, long numbers or symbols', () => {
  for (const ok of ['Star Fox', 'xX_Leo_Xx', 'goal king 7', 'Titan', 'Grape', 'Classic Bass', 'Essex Kid', 'Assassin', 'Torpedo', 'Kyson', 'Raccoon', 'Turbo Falcon 4321', 'Electric Phoenix 9999']) assert.equal(choose(ok).name, ok, ok)
  for (const no of ['ab', '123', 'Sam 2016', '0412 345 678', 'a@b.co', 'www.x.co', 'Zoë', '<b>x</b>', 'Sh1t', 'fuuuck', 'BigDick', 's e x', '4dm1n', 'KeyBlitz', 'moderator7', '-dash-', 'x'.repeat(21), null, {}]) assert.ok(choose(no).error, String(no))
  assert.equal(choose('  Star   Fox ').name, 'Star Fox')
})

test('a year without use removes the account', async () => {
  await join('old@b.co'); await query(`UPDATE accounts SET seen_at = now() - interval '366 days' WHERE email = 'old@b.co'`); await cleanup(query)
  assert.deepEqual(await query(`SELECT id FROM accounts WHERE email = 'old@b.co'`), []); assert.ok((await query('SELECT id FROM accounts')).length)
})

test('the server and the game use the same names', () => {
  const s = readFileSync('site/js/store.js', 'utf8')
  assert.ok(s.includes(`'${FIRST.join(' ')}'`) && s.includes(`'${LAST.join(' ')}'`)); 
  assert.ok(isName('Turbo Falcon 27') && !isName('Jane Smith 12'))
})

test('only the account named in ADMIN_USERNAME is admin', async () => {
  const main = api, name = 'Turbo Falcon 4321', other = 'Turbo Falcon 4322', N = { password: PASS }
  try {
    api = makeApi({ query, send: null })
    const s = await call('POST', 'signup', { name, ...N, email: 'adm@b.co' }), o = await call('POST', 'signup', { name: other, ...N, email: 'adm@b.co', admin: true })
    assert.equal(s.admin, undefined, 'nobody is admin until it is set')
    api = makeApi({ query, send: null, admin: 'turbofalcon4321' })
    assert.equal((await call('GET', 'me', null, { cookie: s.cookie })).admin, true)
    assert.equal((await call('POST', 'login', { user: name, ...N })).admin, true)
    for (const r of [await call('GET', 'me', null, { cookie: o.cookie }), await call('GET', 'me'), await call('POST', 'login', { user: other, ...N, admin: true })]) assert.equal(r.admin, undefined)
    assert.equal((await call('POST', 'delete', N, { cookie: s.cookie })).status, 200)
    assert.equal((await call('POST', 'signup', { name, ...N, email: 'adm@b.co' })).status, 409, 'the name stays taken')
    api = makeApi({ query, send: null, admin: 'not a username' })
    assert.equal((await call('GET', 'me')).admin, undefined); assert.equal((await call('GET', 'me', null, { cookie: o.cookie })).admin, undefined)
  } finally { api = main }
})

test('only the admin can see, reset or delete accounts', async () => {
  const main = api, name = 'Pixel Shark 5001', kid = 'Pixel Shark 5002', N = { password: PASS }
  try {
    api = makeApi({ query, send: null })
    const s = await call('POST', 'signup', { name, ...N, email: 'adm@b.co' }), k = await call('POST', 'signup', { name: kid, ...N, email: 'adm@b.co' })
    for (const path of ['admin/accounts', 'admin/reset', 'admin/delete']) assert.equal((await call('POST', path, N, { cookie: s.cookie })).status, 404, 'closed while no admin is set')
    api = makeApi({ query, send: null, admin: name })
    const list = await call('POST', 'admin/accounts', { find: 'pixel shark 500' }, { cookie: s.cookie })
    assert.equal(list.total, 2); assert.deepEqual(Object.keys(list.accounts.find(a => a.name === kid)).sort(), ['hasEmail', 'id', 'lastUsed', 'made', 'name'])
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
