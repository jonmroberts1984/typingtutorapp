// The game and its accounts on this computer, with a throwaway database. Codes are printed here, not emailed.
//   node --experimental-strip-types test/serve.mjs   then open http://localhost:8888
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { NetlifyDB } from '@netlify/database-dev'
import pg from 'pg'
import { makeApi, hashPass } from '../netlify/functions/lib/accounts.mts'
import { keyOf } from '../netlify/functions/lib/names.mjs'

const db = new NetlifyDB(), url = await db.start(); await db.applyMigrations('./netlify/database/migrations')
const pool = new pg.Pool({ connectionString: url, max: 1 }), port = +process.env.PORT || 8888
const send = process.env.NO_EMAIL ? null : async (to, subject, text) => { console.log(to, subject, '\n' + text) }
const query = async (t, v = []) => (await pool.query(t, v)).rows
// ADMIN_USERNAME's account is made here, because nobody can sign up with that name once it's set. Give its password in ADMIN_PASSWORD
if (process.env.ADMIN_PASSWORD) await query("INSERT INTO accounts (name, key, pass) VALUES ($1, $2, $3)", [process.env.ADMIN_USERNAME, keyOf(process.env.ADMIN_USERNAME), await hashPass(process.env.ADMIN_PASSWORD)])
const api = makeApi({ query, send, admin: process.env.ADMIN_USERNAME })
const headers = Object.fromEntries((await readFile('site/_headers', 'utf8')).split('\n').slice(1).filter(Boolean).map(l => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]))
const TYPES = { css: 'text/css', js: 'text/javascript', html: 'text/html', woff2: 'font/woff2', png: 'image/png' }
http.createServer(async (q, r) => {
  const path = new URL(q.url, 'http://localhost').pathname
  if (path.startsWith('/api/')) {
    const chunks = []; for await (const c of q) chunks.push(c)
    const a = await api(new Request(`http://localhost:${port}${q.url}`, { method: q.method, headers: q.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }), 'local')
    r.writeHead(a.status, Object.fromEntries(a.headers)); return r.end(await a.text())
  }
  try {
    if (path.includes('..')) throw 0
    const file = path === '/' ? '/index.html' : path, body = await readFile('site' + file)
    r.writeHead(200, { ...headers, 'content-type': TYPES[file.split('.').pop()] || 'text/plain' }); r.end(body)
  } catch { r.writeHead(404); r.end() }
}).listen(port, () => console.log(`http://localhost:${port}`))
