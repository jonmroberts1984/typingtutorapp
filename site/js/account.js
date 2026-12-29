// Accounts: optional. Players sign up with a made-up username and a password, and their progress follows them. No email is asked for.
// An account can also belong to a parent, found by email, with several players in it. New ones open only while codes can be emailed.
let acct = { on: false, codes: false, email: null, name: null }; // codes: whether an email account also needs a code to log in
const me = () => acct.name || acct.email;
const GONE = LS + ':gone', LINK = LS + ':linked', SHELF = LS + ':guest'; // players removed while logged in, whose progress is on this computer, and guests put away while someone is logged in
async function call(path, body) {
  let r, j; try { r = await fetch('/api/' + path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); j = await r.json(); } catch { throw Object.assign(new Error('You seem to be offline. Check the connection and try again.'), { status: 0 }); }
  if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong. Please try again.'), { status: r.status }); return j;
}
const flat = x => JSON.stringify(x, (k, v) => isObj(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v);

// ---- syncing: fetch, merge, send back what changed. A change made elsewhere in between is merged again on the next round
let syncT = 0, syncing = null, again = false, note = '';
function syncSoon(ms = 4000) { if (!me()) return; clearTimeout(syncT); syncT = setTimeout(sync, ms); }
const forget = id => { if (me()) { write(GONE, [...(read(GONE) || []), id]); syncSoon(500); } };
function sync() { if (!me()) return Promise.resolve(); if (syncing) { again = true; return syncing; } return syncing = syncRun().finally(() => { syncing = null; if (again) { again = false; syncSoon(500); } }); }
async function syncRun() {
  if (stash) return syncSoon(); // wait until a run with admin powers is over
  try {
    let { players: far } = await call('players'); if (stash) return syncSoon();
    for (let round = 0; round < 4; round++) {
      const out = [], gone = read(GONE) || [], sent = gone.length; let changed = false;
      for (const p of far) {
        if (gone.includes(p.id)) { if (p.data) out.push({ id: p.id, v: p.v, data: null }); continue; }
        if (!p.data) { if (players.includes(p.id)) { changed = true; if (players.length === 1) players.push(newId()); if (p.id === cur) { if (game) continue; cur = players.find(x => x !== p.id); S = tidy(read(lsOf(cur))); lastLevel = level(); } removePlayer(p.id, false); } continue; }
        const here = players.includes(p.id) ? peek(p.id) : null, both = here ? merge(here, p.data) : tidy(p.data);
        if (!here) { players.push(p.id); changed = true; }
        if (!here || flat(both) !== flat(here)) { write(lsOf(p.id), both); if (p.id === cur) { S = both; lastLevel = level(); } changed = true; }
        if (flat(both) !== flat(tidy(p.data))) out.push({ id: p.id, v: p.v, data: both });
      }
      for (const id of players) if (!far.some(p => p.id === id) && peek(id).set.ready) out.push({ id, v: 0, data: peek(id) });
      // an empty new player made by opening the game isn't worth keeping once real ones have arrived
      const real = players.filter(id => peek(id).set.ready);
      if (real.length && !peek(cur).set.ready && !game && real.length < players.length && !$('#acct')) { cur = real[0]; S = tidy(read(lsOf(cur))); lastLevel = level(); players.filter(id => !real.includes(id)).forEach(id => removePlayer(id, false)); changed = true; }
      write(PK, players); write(CK, cur); if (changed) refresh();
      if (!out.length) { if ((read(GONE) || []).length === sent) write(GONE, []); break; }
      far = (await call('players', { players: out })).players; if (stash) return syncSoon();
    }
    note = 'Up to date.';
  } catch (e) { if (e.status === 401) { acct.email = acct.name = null; note = ''; refresh(); } else { note = 'Not up to date. It will try again soon.'; syncSoon(60000); } }
  const n = $('#syncnote'); if (n) n.textContent = note;
}
function refresh() { paintWho(); if (game || $('#acct')) return; if (S.set.ready && $('#welcome')) { modal.hidden = true; modal.innerHTML = ''; } if (modal.hidden) { const y = scrollY; show(view); scrollTo(0, y); } }

// ---- players on this computer, when someone logs in or out
const isReady = id => peek(id).set.ready;
function clearPlayers() { for (const id of players) try { localStorage.removeItem(lsOf(id)); } catch { } players = [newId()]; cur = players[0]; S = blank(); lastLevel = level(); write(PK, players); write(CK, cur); }
function shelve(ids) { ids = ids.filter(isReady); if (ids.length) write(SHELF, ids.map(id => [id, peek(id)])); }
function unshelve() {
  const l = read(SHELF); if (!Array.isArray(l)) return; for (const [id, x] of l) write(lsOf(id), x);
  players = [...new Set([...players.filter(isReady), ...l.map(x => x[0])])].slice(0, 8); if (!players.includes(cur)) cur = players[0]; S = tidy(read(lsOf(cur))); lastLevel = level();
  write(PK, players); write(CK, cur); try { localStorage.removeItem(SHELF); } catch { }
}
// signing up keeps the current player's progress. Logging in brings the account's own, and any guests wait until log out
function arrive(r, fresh) {
  const link = read(LINK), who = r.name || r.email;
  if (fresh && !link) { shelve(players.filter(id => id !== cur)); for (const id of players) if (id !== cur) removePlayer(id, false); }
  else if (fresh || (link !== who && link !== 1)) { if (!link) shelve(players); clearPlayers(); }
  if (fresh && r.name) setOpt('name', r.name);
  write(GONE, []); write(LINK, who); acct.email = r.email || null; acct.name = r.name || null; acct.admin = r.admin === true; lastLevel = level();
}

// ---- the forms
const FORMS = {
  signup: ['Sign up', 'Free. No email or birthday needed.', ['names', 'newpass', 'show'], 'Sign up'],
  login: ['Log in', '', ['user', 'password', 'show'], 'Log in'],
  parent: ['Make a parent account', 'For a parent or guardian. We’ll email you a 6-digit code to check the address.', ['email', 'newpass', 'adult'], 'Continue'],
  forgot: ['Forgot password', 'We’ll email you a code, then you can choose a new password.', ['email'], 'Send code'],
  recover: ['Forgot password', 'Use the recovery code you saved when you signed up.', ['user', 'recovery', 'newpass', 'show'], 'Save and log in'],
  newcode: ['New recovery code', 'The old recovery code will stop working.', ['password'], 'Make a new code'],
  code: ['Check your email', '', ['code'], 'Log in'],
  reset: ['Choose a new password', '', ['code', 'newpass'], 'Save and log in'],
  drop: ['Delete account', 'This deletes the account and the progress saved in it. The progress on this computer stays here. It can’t be undone.', ['password'], 'Delete account']
};
const FIELD = {
  names: '<fieldset class="names"><legend>Pick a username</legend><div id="nms"><p>Finding free names…</p></div><button type="button" id="more">Show more names</button></fieldset>',
  user: '<label for="au">Username<input id="au" name="user" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="200" required></label>',
  show: '<label class="tick"><input id="shw" type="checkbox"><span>Show password</span></label>',
  email: '<label for="ae">Parent’s email<input id="ae" name="email" type="email" autocomplete="username" maxlength="200" required></label>',
  password: '<label for="ap">Password<input id="ap" name="password" type="password" autocomplete="current-password" maxlength="200" required></label>',
  newpass: '<label for="ap">New password<input id="ap" name="password" type="password" autocomplete="new-password" minlength="8" maxlength="200" required><small>At least 8 characters. Don’t use your real name, or a password from another website.</small></label>',
  recovery: '<label for="ar">Recovery code<input id="ar" name="recovery" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40" required></label>',
  code: '<label for="ac">6-digit code<input id="ac" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="9" required></label>',
  adult: '<label class="tick"><input name="adult" type="checkbox" required><span>I’m the parent or guardian of the children who’ll play, I’m 18 or over, and I agree to their game progress being saved in my account as the <a href="privacy.html" target="_blank" rel="noopener">privacy page</a> describes.</span></label>'
};
function shutAcct() { modal.hidden = true; modal.innerHTML = ''; inert(false); show(view); if (me() && !S.set.ready) welcome(); }
// logged in: bring the players over, then back to the game
async function loggedIn(r, btn, fresh) {
  arrive(r, fresh); if (r.recovery) await showCode(r); else if (btn) btn.textContent = 'Loading players…';
  $('#acct').id = ''; await sync(); shutAcct(); toast(badge('key', 2, 1), fresh ? 'You’re in!' : 'Logged in', `${esc(me())}, your progress is saved to your account`);
}
const showCode = r => new Promise(ok => {
  inert(true); modal.innerHTML = `<div class="box acct" id="acct" role="dialog" aria-modal="true" aria-labelledby="ah"><h2 id="ah">Save your recovery code</h2><p>Write it down and give it to a grown-up to keep safe. If you forget your password, it’s the only way back in, and we can’t show it again.</p><p class="rcode" id="rc">${esc(r.recovery)}</p><p>Your username is <b>${esc(r.name || r.email)}</b></p><p class="btns"><button class="btn alt" id="rcopy">Copy code</button><button class="btn" id="rok">I’ve saved it</button></p></div>`;
  modal.hidden = false; $('#rcopy').focus();
  $('#rcopy').onclick = async e => { try { await navigator.clipboard.writeText(r.recovery); e.target.textContent = 'Copied'; } catch { getSelection().selectAllChildren($('#rc')); e.target.textContent = 'Selected. Copy it now'; } };
  $('#rok').onclick = ok;
});
const inert = on => { $('#bar').inert = main.inert = on; };
function acctBox(kind, ctx = {}) {
  const [title, lead0, fields, go] = FORMS[kind], lead = typeof lead0 === 'function' ? lead0() : lead0, code = kind === 'code' || kind === 'reset'; inert(true);
  modal.innerHTML = `<div class="box acct" id="acct" role="dialog" aria-modal="true" aria-labelledby="ah"><h2 id="ah">${title}</h2><p>${code ? `${kind === 'reset' ? 'If there’s an account for' : 'We sent a code to'} <b>${esc(ctx.email)}</b>${kind === 'reset' ? ', we sent it a code' : ''}. It works for 10 minutes. Look in the junk folder too.` : lead}</p>
  <form id="af">${fields.map(f => FIELD[f]).join('')}<p id="aerr" class="bad" role="alert"></p><button class="btn">${go}</button></form>
  <div class="links">${kind === 'login' ? `<button data-a="signup">Sign up instead</button><button data-a="recover">Forgot password</button>${acct.codes ? '<button data-a="forgot">Parent forgot password</button>' : ''}` : kind === 'signup' || kind === 'recover' ? `<button data-a="login">${kind === 'signup' ? 'I already have an account' : 'Back to log in'}</button>${kind === 'signup' && acct.codes ? '<button data-a="parent">Parent sign-up</button>' : ''}` : code ? '<button data-a="again">Send a new code</button>' : ''}<button data-a="">Cancel</button></div></div>`;
  modal.hidden = false; const f = $('#af'), err = $('#aerr'), btn = $('.btn', f); if (ctx.email && f.email) f.email.value = ctx.email; if (ctx.user && f.user) f.user.value = ctx.user;
  if (f.password) f.password.oninput = () => { err.textContent = ''; }; if ($('#shw')) $('#shw').onchange = e => { f.password.type = e.target.checked ? 'text' : 'password'; };
  const offer = async mine => { try { const { names } = await call('names'), l = [...new Set([...(mine ? [mine] : []), ...names])].slice(0, 4); if ($('#nms')) $('#nms').innerHTML = l.map((n, i) => `<label><input type="radio" name="name" value="${esc(n)}"${i ? '' : ' checked'}><span>${esc(n)}</span></label>`).join(''); } catch (e) { if ($('#nms')) $('#nms').innerHTML = `<p>${esc(e.message)}</p>`; } };
  if (kind === 'signup') { offer(S.set.ready && !read(LINK) ? S.set.name : ''); $('#more').onclick = () => offer(); }
  ([...f.elements].find(x => x.tagName === 'INPUT' && x.type !== 'checkbox' && !x.value) || btn).focus();
  const busy = async work => { if (btn.disabled) return; btn.disabled = true; err.textContent = ''; try { await work(); } catch (e) { if (document.contains(err)) err.textContent = e.message; } if (document.contains(btn)) btn.disabled = false; };
  $('.links', modal).onclick = e => {
    const a = e.target.dataset.a; if (a == null) return; if (a === '') return shutAcct();
    if (a === 'again') return busy(async () => { const r = await call(ctx.from === 'parent' ? 'signup' : ctx.from, ctx.sent); ctx.ticket = r.ticket; err.textContent = 'A new code is on its way. The old one no longer works.'; });
    acctBox(a, { email: f.email?.value || '', user: f.user?.value || '' });
  };
  $('#acct').onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); shutAcct(); } };
  f.onsubmit = e => {
    e.preventDefault(); const v = Object.fromEntries(new FormData(f)), email = (v.email || '').trim();
    busy(async () => {
      if (kind === 'drop') { await call('delete', { password: v.password }); acct.email = acct.name = null; write(LINK, 0); write(GONE, []); unshelve(); shutAcct(); return toast(badge('key', 0, 1), 'Account deleted', 'Your progress is still on this computer'); }
      if (code) { const r = await call('code', { ticket: ctx.ticket, code: v.code, password: v.password }); return loggedIn(r, btn, ctx.from === 'parent'); }
      if (kind === 'newcode') { await showCode(await call('newcode', { password: v.password })); return shutAcct(); }
      if (kind === 'signup' && !v.name) { err.textContent = 'Pick a username first.'; return offer(); }
      const sent = kind === 'signup' ? { name: v.name, password: v.password } : { email, user: v.user, password: v.password, adult: !!v.adult, recovery: v.recovery };
      let r; try { r = await call(kind === 'parent' ? 'signup' : kind, sent); } catch (e) { if (e.status === 409 && kind === 'signup') offer(); throw e; }
      if (!r.ticket) return loggedIn(r, btn, kind === 'signup');
      acctBox(kind === 'forgot' ? 'reset' : 'code', { email: email || (v.user || '').trim(), ticket: r.ticket, from: kind, sent });
    });
  };
}
const acctPanel = () => !acct.on ? '' : `<section class="sub panel" id="acctp">${me() ? `<h3>Your account</h3><p>Logged in as <b>${esc(me())}</b>. ${acct.name ? 'Your progress is saved to your account, so you can log in on any computer.' : 'Every player here is saved in this account.'} <span id="syncnote" role="status">${note}</span></p><p class="btns"><button class="btn alt" data-acct="out">Log out</button><button class="btn alt" data-acct="all">Log out everywhere</button>${acct.email && acct.codes ? '' : '<button class="btn alt" data-acct="newcode">New recovery code</button>'}<button class="btn alt" data-acct="data">Download what’s stored</button><button class="btn alt" data-acct="drop">Delete account</button></p>` : '<h3>Save your progress</h3><p>Sign up free to play on any computer. You pick a made-up username and a password. No email or birthday needed.</p><p class="btns"><button class="btn" data-acct="signup">Sign up</button><button class="btn alt" data-acct="login">Log in</button></p>'}</section>`;
async function acctAct(a, b, wipe) {
  if (a === 'data') {
    try { const u = URL.createObjectURL(new Blob([JSON.stringify(await call('data'), null, 2)], { type: 'application/json' })), l = document.createElement('a'); l.href = u; l.download = 'keyblitz-account.json'; l.click(); setTimeout(() => URL.revokeObjectURL(u), 10000); b.textContent = 'Downloaded'; } catch (e) { b.textContent = 'Couldn’t download. Try again'; }
    return;
  }
  if (a !== 'out' && a !== 'all') return acctBox(a);
  b.disabled = true; again = false; if (syncing) await syncing; await sync(); // send the latest first
  if (me() && note !== 'Up to date.') { b.disabled = false; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Can’t save now. Log out anyway?'; return; } }
  try { await call('logout', { everywhere: a === 'all' }); } catch (e) { b.disabled = false; b.textContent = 'Offline. Try again'; return; }
  const l = read(SHELF); acct.email = acct.name = null; clearTimeout(syncT); eraseAll(); if (l && !wipe) { write(SHELF, l); unshelve(); } show('home', true);
}
async function startAcct() {
  try { acct = await call('me'); } catch { return; }
  if (me()) { lastLevel = level(); write(LINK, me()); await sync(); } refresh();
}
document.addEventListener('visibilitychange', () => { if (me()) document.hidden ? sync() : syncSoon(300); });
