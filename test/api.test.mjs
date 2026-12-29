// Runs the account code against a real local Postgres. Emails are caught, never sent.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { NetlifyDB } from '@netlify/database-dev'
import pg from 'pg'
import { makeApi, cleanup } from '../netlify/functions/lib/accounts.mts'
import { FIRST, LAST, isName } from '../netlify/functions/lib/names.mjs'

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
  assert.equal((await call('POST', 'login', { email: 'two@b.co', password: 'wrong wrong wrong' })).status, 401)
  assert.equal(mail.length, n, 'a wrong password sends no code')
  const l = await call('POST', 'login', { email: 'two@b.co', password: PASS })
  assert.equal(l.cookie, undefined, 'the password alone does not log in')
  const good = lastCode(), bad = good === '000000' ? '111111' : '000000'
  assert.equal((await call('POST', 'code', { ticket: l.ticket, code: bad })).status, 400)
  assert.ok((await call('POST', 'code', { ticket: l.ticket, code: good })).cookie)
})

test('five wrong codes end the code', async () => {
  const l = await call('POST', 'login', { email: 'two@b.co', password: PASS }), good = lastCode(), bad = good === '000000' ? '111111' : '000000'
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', 'code', { ticket: l.ticket, code: bad })).status, 400)
  assert.equal((await call('POST', 'code', { ticket: l.ticket, code: good })).status, 400)
})

test('codes run out', async () => {
  const l = await call('POST', 'login', { email: 'two@b.co', password: PASS })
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
  const a = await call('POST', 'login', { email: 'nobody@b.co', password: PASS }), b = await call('POST', 'login', { email: 'two@b.co', password: 'no no no no' })
  assert.equal(a.error, b.error)
})

test('a new password logs every device out', async () => {
  const old = await join('reset@b.co'), f = await call('POST', 'forgot', { email: 'reset@b.co' })
  assert.equal((await call('POST', 'code', { ticket: f.ticket, code: lastCode(), password: 'tiny' })).status, 400)
  const r = await call('POST', 'code', { ticket: f.ticket, code: lastCode(), password: 'another good phrase' })
  assert.equal(r.status, 200, 'a weak password did not use up the code')
  assert.equal((await call('GET', 'me', null, { cookie: old.cookie })).email, null)
  assert.equal((await call('POST', 'login', { email: 'reset@b.co', password: PASS })).status, 401)
  assert.equal((await call('POST', 'login', { email: 'reset@b.co', password: 'another good phrase' })).status, 200)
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
  let last; for (let i = 0; i < 13; i++) last = await call('POST', 'login', { email: 'victim@b.co', password: 'guess guess ' + i })
  assert.equal(last.status, 429)
})

test('nothing readable is kept: no codes, passwords or addresses in counters', async () => {
  const rows = JSON.stringify([await query('SELECT * FROM limits'), await query('SELECT pass FROM accounts'), await query('SELECT ticket, code FROM codes')])
  assert.ok(!rows.includes('@') && !rows.includes(PASS) && !/"\d{6}"/.test(rows))
})

test('without email: a password logs in, and a recovery code sets a new one', async () => {
  const withMail = api; api = makeApi({ query, send: null }); const n = mail.length
  try {
    assert.deepEqual((await call('GET', 'me')).codes, false); assert.equal((await call('GET', 'ready')).ready, true)
    assert.equal((await call('POST', 'signup', { email: 'plain@b.co', password: PASS })).status, 400, 'still for adults only')
    const s = await call('POST', 'signup', { email: 'plain@b.co', password: PASS, adult: true })
    assert.match(s.recovery, /^([A-HJ-NP-Z2-9]{4}-){3}[A-HJ-NP-Z2-9]{4}$/); assert.equal((await call('GET', 'me', null, { cookie: s.cookie })).email, 'plain@b.co')
    assert.equal((await call('POST', 'signup', { email: 'plain@b.co', password: 'someone else entirely', adult: true })).status, 409)
    const bad = await call('POST', 'login', { email: 'plain@b.co', password: 'someone else entirely' }); assert.equal(bad.status, 401); assert.ok(!bad.cookie)
    const l = await call('POST', 'login', { email: 'plain@b.co', password: PASS }); assert.ok(l.cookie); assert.equal(l.recovery, undefined)
    assert.equal((await call('POST', 'recover', { email: 'plain@b.co', recovery: 'AAAA-AAAA-AAAA-AAAA', password: 'another good phrase' })).status, 400)
    assert.equal((await call('POST', 'recover', { email: 'plain@b.co', recovery: '', password: 'another good phrase' })).status, 400)
    assert.equal((await call('POST', 'recover', { email: 'two@b.co', recovery: '', password: 'another good phrase' })).status, 400, 'an account with no recovery code cannot be opened')
    const r = await call('POST', 'recover', { email: 'plain@b.co', recovery: s.recovery.toLowerCase().replaceAll('-', ' '), password: 'another good phrase' })
    assert.ok(r.cookie); assert.notEqual(r.recovery, s.recovery); assert.equal((await call('GET', 'me', null, { cookie: l.cookie })).email, null, 'other devices are logged out')
    assert.equal((await call('POST', 'recover', { email: 'plain@b.co', recovery: s.recovery, password: 'a third good phrase' })).status, 400, 'a recovery code works once')
    assert.equal((await call('POST', 'login', { email: 'plain@b.co', password: PASS })).status, 401)
    assert.equal((await call('POST', 'newcode', { password: 'wrong wrong' }, { cookie: r.cookie })).status, 400)
    const c = await call('POST', 'newcode', { password: 'another good phrase' }, { cookie: r.cookie }); assert.ok(c.recovery)
    assert.equal((await call('POST', 'recover', { email: 'plain@b.co', recovery: r.recovery, password: 'a third good phrase' })).status, 400)
    for (const p of ['forgot', 'code']) assert.equal((await call('POST', p, { email: 'plain@b.co' })).status, 404)
    assert.equal(mail.length, n); assert.ok(!JSON.stringify(await query('SELECT * FROM accounts')).includes(c.recovery))
    let last; for (let i = 0; i < 13; i++) last = await call('POST', 'recover', { email: 'guess@b.co', recovery: 'x' + i, password: PASS }); assert.equal(last.status, 429)
  } finally { api = withMail }
  assert.equal((await call('POST', 'recover', { email: 'plain@b.co', recovery: 'x', password: PASS })).status, 404, 'no way round the emailed code once it is on')
  assert.ok((await call('POST', 'login', { email: 'plain@b.co', password: 'another good phrase' })).ticket, 'the same account then needs a code')
})

test('a year without use removes the account', async () => {
  await join('old@b.co'); await query(`UPDATE accounts SET seen_at = now() - interval '366 days' WHERE email = 'old@b.co'`); await cleanup(query)
  assert.deepEqual(await query(`SELECT id FROM accounts WHERE email = 'old@b.co'`), []); assert.ok((await query('SELECT id FROM accounts')).length)
})

test('the server and the game use the same names', () => {
  const s = readFileSync('site/js/store.js', 'utf8')
  assert.ok(s.includes(`'${FIRST.join(' ')}'`) && s.includes(`'${LAST.join(' ')}'`)); assert.ok(isName('Turbo Falcon 27') && !isName('Jane Smith 12'))
})
