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

// an owner, an admin, a helper and a player, on a server where the owner is set
const STAFF = { password: PASS }
async function crew(work) {
  const main = api, names = { owner: 'Turbo Falcon 4321', admin: 'Boss Badger 7', helper: 'Kind Koala 8', kid: 'Pixel Shark 5002', other: 'Other Otter 9' }, p = {}
  try {
    api = makeApi({ query, send: null })
    let n = 0; for (const [k, name] of Object.entries(names)) { const r = await call('POST', 'signup', { name, ...STAFF, email: `crew${n++}@b.co` }); assert.equal(r.status, 200); const [a] = await query('SELECT id FROM accounts WHERE key = $1', [keyOf(name)]); p[k] = { name, cookie: r.cookie, recovery: r.recovery, id: a.id } }
    assert.equal((await call('GET', 'me', null, p.owner)).role, undefined, 'no owner until it is set')
    assert.equal((await call('GET', 'admin/overview', null, p.owner)).status, 404)
    api = makeApi({ query, send: null, admin: 'turbofalcon4321' })
    const as = (k, path, body = {}) => call('POST', 'admin/' + path, body, { cookie: p[k].cookie }), unlock = k => as(k, 'unlock', STAFF)
    await unlock('owner'); for (const role of ['admin', 'helper']) assert.equal((await as('owner', 'role', { id: p[role].id, role })).role, role)
    await work({ p, as, unlock })
  } finally {
    api = main; await query('DELETE FROM accounts WHERE email LIKE $1', ['crew%']); await query('DELETE FROM settings'); await query('DELETE FROM admin_log')
  }
}
const READS = ['accounts', 'account', 'log'], CHANGES = ['see-email', 'role', 'reset', 'logout', 'pause', 'rename', 'email', 'delete', 'settings']

test('roles: only staff get in, and sign-up can’t give one', async () => {
  await crew(async ({ p, as }) => {
    assert.deepEqual(await Promise.all(['owner', 'admin', 'helper', 'kid'].map(async k => (await call('GET', 'me', null, p[k])).role)), ['owner', 'admin', 'helper', undefined])
    assert.equal((await call('POST', 'login', { user: p.owner.name, ...STAFF })).role, 'owner')
    assert.equal((await call('POST', 'signup', { name: 'Sly Fox 3', ...STAFF, email: 'crew9@b.co', role: 'admin', admin: true })).role, undefined)
    for (const path of ['unlock', 'lock', ...READS, ...CHANGES]) for (const cookie of [p.kid.cookie, undefined]) assert.equal((await call('POST', 'admin/' + path, { id: p.owner.id, role: 'admin', ...STAFF }, { cookie })).status, 404, path)
    assert.equal((await call('GET', 'admin/overview', null, p.kid)).status, 404)
    assert.equal((await call('POST', 'signup', { name: 'Turbo Falcon 4321', ...STAFF, email: 'crew9@b.co' })).status, 409)
    const o = await call('GET', 'admin/overview', null, p.helper); assert.equal(o.status, 200); assert.equal(o.days.length, 30); assert.ok(o.days.at(-1).n >= 5); assert.equal(o.admins, 1); assert.equal(o.helpers, 1)
  })
})

test('changes need the password again, on that device only', async () => {
  await crew(async ({ p, as, unlock }) => {
    for (const path of CHANGES) assert.equal((await as('admin', path, { id: p.kid.id, role: 'helper' })).status, 423, path)
    assert.equal((await as('admin', 'unlock', { password: 'wrong wrong' })).status, 400); assert.equal((await as('admin', 'logout', { id: p.kid.id })).status, 423)
    await unlock('admin'); assert.equal((await as('admin', 'logout', { id: p.kid.id })).devices, 1)
    const second = await call('POST', 'login', { user: p.admin.name, ...STAFF }); assert.equal((await call('POST', 'admin/reset', { id: p.kid.id }, second)).status, 423)
    await query("UPDATE sessions SET unlocked_until = now() - interval '1 second'"); assert.equal((await as('admin', 'reset', { id: p.kid.id })).status, 423, 'runs out')
    await unlock('admin'); await as('admin', 'lock'); assert.equal((await as('admin', 'reset', { id: p.kid.id })).status, 423)
  })
})

test('nobody can change the owner, themselves, or someone at their own level', async () => {
  await crew(async ({ p, as, unlock }) => {
    await unlock('admin'); await unlock('helper')
    const all = { role: 'player', name: 'New Name 5', email: 'crew8@b.co', on: true }
    for (const path of ['role', 'reset', 'logout', 'pause', 'rename', 'email', 'delete']) {
      for (const who of ['owner', 'admin']) assert.ok([400, 403].includes((await as('admin', path, { ...all, id: p[who].id })).status), 'admin on ' + who + ' ' + path)
      assert.equal((await as('owner', path, { ...all, id: p.owner.id })).status, 400, 'owner on self')
    }
    for (const path of ['reset', 'logout', 'pause', 'rename']) for (const who of ['owner', 'admin', 'helper']) assert.ok([400, 403].includes((await as('helper', path, { ...all, id: p[who].id })).status), 'helper on ' + who + ' ' + path)
    for (const path of ['role', 'email', 'delete', 'settings', 'see-email', 'log']) assert.equal((await as('helper', path, { ...all, id: p.kid.id })).status, 404, 'helper ' + path)
    assert.equal((await as('admin', 'role', { id: p.kid.id, role: 'owner' })).status, 400)
    // an admin can make another, but only the owner can undo it
    assert.equal((await as('admin', 'role', { id: p.kid.id, role: 'admin' })).status, 200); assert.equal((await as('admin', 'role', { id: p.kid.id, role: 'player' })).status, 403); assert.equal((await as('owner', 'role', { id: p.kid.id, role: 'player' })).status, 200)
    assert.equal((await call('GET', 'admin/overview', null, p.kid)).status, 404, 'a lost role ends at once')
  })
})

test('emails and progress are only for admins, and looking at an email is written down', async () => {
  await crew(async ({ p, as, unlock }) => {
    const data = { set: { name: p.kid.name, t: 5 }, xp: 720, st: { s1: {} }, keys: { a: [90, 10], b: 'x' }, days: { [new Date().toISOString().slice(0, 10)]: 600, '2020-01-01': 60 }, hi: { speed: [{ t: 1, s: 21 }], '<b>': [{ s: 4 }], slime: 'x' }, log: null }
    await call('POST', 'players', { players: [{ id: 'pkid1', data }] }, p.kid)
    const list = await as('helper', 'accounts', { find: 'pixel shark 500' }); assert.equal(list.total, 1); assert.ok(!JSON.stringify(list).includes('@'))
    assert.deepEqual(Object.keys(list.accounts[0]).sort(), ['hasEmail', 'id', 'lastUsed', 'made', 'name', 'paused', 'role'])
    const seen = await as('helper', 'account', { id: p.kid.id }); assert.equal(seen.players, undefined); assert.equal(seen.log, undefined); assert.equal(seen.canChange, true); assert.ok(!JSON.stringify(seen).includes('@'))
    const full = await as('admin', 'account', { id: p.kid.id }); assert.ok(!JSON.stringify(full).includes('@'))
    assert.deepEqual(full.players, [{ level: 4, stages: 1, lessons: 0, awards: 0, accuracy: 90, wpm: 21, minutes: 11, week: 10, best: { speed: 21 } }])
    assert.equal((await as('helper', 'accounts', { find: 'crew3@b.co' })).status, 400); assert.equal((await as('admin', 'accounts', { find: 'crew3@b.co' })).accounts[0].id, p.kid.id)
    await unlock('admin'); assert.equal((await as('admin', 'see-email', { id: p.kid.id })).email, 'crew3@b.co'); assert.equal((await as('admin', 'log')).log[0].action, 'saw-email')
    assert.equal((await as('admin', 'accounts', { find: "%' OR 1=1 --" })).total, 0); assert.equal((await as('admin', 'accounts', { find: '%%%' })).total, 0)
    for (const x of [{ role: 'admin' }, { role: 'helper' }, { state: 'paused' }, { state: 'constructor', sort: '__proto__', page: 'x' }, { state: 'quiet', sort: 'name' }]) assert.equal((await as('admin', 'accounts', x)).status, 200)
    assert.equal((await as('admin', 'accounts', { role: 'admin', find: 'falcon' })).total, 1); assert.equal((await as('admin', 'account', { id: "x' OR 1=1" })).status, 400)
  })
})

test('helping a player: recovery code, rename, email, pause and delete', async () => {
  await crew(async ({ p, as, unlock }) => {
    await unlock('helper'); await unlock('admin'); const id = p.kid.id
    const { recovery } = await as('helper', 'reset', { id }); assert.equal((await call('POST', 'recover', { user: p.kid.name, recovery: p.kid.recovery, password: 'new purple boats' })).status, 400, 'the old code stops')
    let kid = await call('POST', 'recover', { user: p.kid.name, recovery, password: 'new purple boats' }); assert.equal(kid.status, 200)
    await call('POST', 'players', { players: [{ id: 'pkid1', data: { set: { name: p.kid.name, t: 5 } } }] }, kid)
    for (const name of ['admin', 'x', p.other.name, p.owner.name]) assert.ok([400, 409].includes((await as('helper', 'rename', { id, name })).status), name)
    assert.equal((await as('helper', 'rename', { id, name: 'Quiet Quokka 4' })).name, 'Quiet Quokka 4')
    assert.equal((await call('GET', 'me', null, kid)).name, 'Quiet Quokka 4'); assert.equal((await call('GET', 'players', null, kid)).players[0].data.set.name, 'Quiet Quokka 4')
    await as('admin', 'email', { id, email: 'crew7@b.co' }); assert.equal((await call('GET', 'me', null, kid)).email, 'crew7@b.co')
    assert.equal((await as('helper', 'pause', { id, on: true })).paused, true); assert.equal((await call('GET', 'me', null, kid)).name, undefined ?? null)
    const no = await call('POST', 'login', { user: 'Quiet Quokka 4', password: 'new purple boats' }); assert.equal(no.status, 403); assert.match(no.error, /paused/); assert.equal((await call('POST', 'login', { user: 'Quiet Quokka 4', ...STAFF })).status, 401, 'a wrong password doesn’t say so')
    assert.equal((await call('POST', 'recover', { user: 'Quiet Quokka 4', recovery: kid.recovery, password: 'new purple boats' })).status, 400)
    assert.equal((await as('admin', 'role', { id, role: 'admin' })).status, 400, 'not while paused')
    await as('helper', 'pause', { id, on: false }); kid = await call('POST', 'login', { user: 'Quiet Quokka 4', password: 'new purple boats' }); assert.equal(kid.status, 200)
    assert.equal((await as('admin', 'delete', { id, name: 'Quiet' })).status, 400); assert.equal((await as('admin', 'delete', { id, name: 'quiet quokka 4' })).status, 200)
    assert.equal((await call('GET', 'me', null, kid)).name, null)
    const log = await as('admin', 'log'), text = JSON.stringify(log.log); assert.deepEqual(log.log.slice(0, 6).map(l => l.action), ['delete', 'unpause', 'pause', 'email', 'rename', 'reset']); assert.ok(!text.includes('Quokka') && !text.includes('Pixel') && !text.includes('@'), 'a deleted player leaves no name behind')
  })
})

test('site settings: closing sign-up, and the notice', async () => {
  await crew(async ({ as, unlock }) => {
    await unlock('admin'); assert.deepEqual((({ signups, notice }) => ({ signups, notice }))(await as('admin', 'settings', { signups: false, notice: '  Back  at 5 <b> ' })), { signups: false, notice: 'Back at 5 <b>' })
    const me = await call('GET', 'me'); assert.equal(me.closed, true); assert.equal(me.notice, 'Back at 5 <b>')
    assert.equal((await call('POST', 'signup', { name: 'Late Lemur 2', ...STAFF, email: 'crew6@b.co' })).status, 403)
    assert.equal((await as('admin', 'settings', { notice: 'x'.repeat(161) })).status, 400)
    await as('admin', 'settings', { signups: true, notice: '' }); const now = await call('GET', 'me'); assert.equal(now.closed, undefined); assert.equal(now.notice, undefined)
  })
})
