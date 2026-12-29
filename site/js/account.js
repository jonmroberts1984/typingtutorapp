// Parent accounts: optional, off until the server says they are switched on. The children's players sync through them.
let acct = { on: false, codes: false, email: null }; // codes: whether logging in also needs a code sent by email
const GONE = LS + ':gone', LINK = LS + ':linked'; // players removed while logged in, and whether this computer was logged in
async function call(path, body) {
  let r, j; try { r = await fetch('/api/' + path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); j = await r.json(); } catch { throw Object.assign(new Error('You seem to be offline. Check the connection and try again.'), { status: 0 }); }
  if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong. Please try again.'), { status: r.status }); return j;
}
const flat = x => JSON.stringify(x, (k, v) => isObj(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v);

// ---- syncing: fetch, merge, send back what changed. A change made elsewhere in between is merged again on the next round
let syncT = 0, syncing = null, again = false, note = '';
function syncSoon(ms = 4000) { if (!acct.email) return; clearTimeout(syncT); syncT = setTimeout(sync, ms); }
const forget = id => { if (acct.email) { write(GONE, [...(read(GONE) || []), id]); syncSoon(500); } };
function sync() { if (!acct.email) return Promise.resolve(); if (syncing) { again = true; return syncing; } return syncing = syncRun().finally(() => { syncing = null; if (again) { again = false; syncSoon(500); } }); }
async function syncRun() {
  try {
    let { players: far } = await call('players');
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
      far = (await call('players', { players: out })).players;
    }
    note = 'Up to date.';
  } catch (e) { if (e.status === 401) { acct.email = null; write(LINK, 0); note = ''; refresh(); } else { note = 'Not up to date. It will try again soon.'; syncSoon(60000); } }
  const n = $('#syncnote'); if (n) n.textContent = note;
}
function refresh() { if (game || $('#acct')) return; if (S.set.ready && $('#welcome')) { modal.hidden = true; modal.innerHTML = ''; } if (modal.hidden) { const y = scrollY; show(view); scrollTo(0, y); } }

// ---- the parent's forms
const FORMS = {
  login: ['Parent log in', () => acct.codes ? 'Next, we’ll email you a 6-digit code.' : '', ['email', 'password'], 'Continue'],
  signup: ['Make a parent account', () => acct.codes ? 'For a parent or guardian. We’ll email you a 6-digit code to check the address.' : 'For a parent or guardian. You’ll log in with this email and password.', ['email', 'newpass', 'adult'], 'Continue'],
  forgot: ['Forgot password', 'We’ll email you a code, then you can choose a new password.', ['email'], 'Send code'],
  recover: ['Forgot password', 'Use the recovery code you saved when you made the account.', ['email', 'recovery', 'newpass'], 'Save and log in'],
  newcode: ['New recovery code', 'The old recovery code will stop working.', ['password'], 'Make a new code'],
  code: ['Check your email', '', ['code'], 'Log in'],
  reset: ['Choose a new password', '', ['code', 'newpass'], 'Save and log in'],
  drop: ['Delete account', 'This deletes the parent account and every player saved in it. Players on this computer stay here. It can’t be undone.', ['password'], 'Delete account']
};
const FIELD = {
  email: '<label for="ae">Parent’s email<input id="ae" name="email" type="email" autocomplete="username" maxlength="200" required></label>',
  password: '<label for="ap">Password<input id="ap" name="password" type="password" autocomplete="current-password" maxlength="200" required></label>',
  newpass: '<label for="ap">New password<input id="ap" name="password" type="password" autocomplete="new-password" minlength="10" maxlength="200" required><small>At least 10 characters. A few unrelated words work well.</small></label>',
  recovery: '<label for="ar">Recovery code<input id="ar" name="recovery" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40" required></label>',
  code: '<label for="ac">6-digit code<input id="ac" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="9" required></label>',
  adult: '<label class="tick"><input name="adult" type="checkbox" required><span>I’m the parent or guardian of the children who’ll play, I’m 18 or over, and I agree to their game progress being saved in my account as the <a href="privacy.html" target="_blank" rel="noopener">privacy page</a> describes.</span></label>'
};
function shutAcct() { modal.hidden = true; modal.innerHTML = ''; inert(false); if (!S.set.ready) { show('map', true); welcome(); } else show(view); }
// logged in: bring the players over, then back to the game
async function finish(r, btn) {
  acct.email = r.email; write(LINK, 1); if (r.recovery) await showCode(r); else if (btn) btn.textContent = 'Loading players…';
  $('#acct').id = ''; await sync(); shutAcct(); toast(badge('key', 2, 1), 'Logged in', 'Players now follow this account');
}
const showCode = r => new Promise(ok => {
  inert(true); modal.innerHTML = `<div class="box acct" id="acct" role="dialog" aria-modal="true" aria-labelledby="ah"><h2 id="ah">Save your recovery code</h2><p>If you forget your password, this code is the only way back in. We don’t send emails, and we can’t show it again.</p><p class="rcode" id="rc">${esc(r.recovery)}</p><p>You log in as <b>${esc(r.email)}</b></p><p class="btns"><button class="btn alt" id="rcopy">Copy code</button><button class="btn" id="rok">I’ve saved it</button></p></div>`;
  modal.hidden = false; $('#rcopy').focus();
  $('#rcopy').onclick = async e => { try { await navigator.clipboard.writeText(r.recovery); e.target.textContent = 'Copied'; } catch { getSelection().selectAllChildren($('#rc')); e.target.textContent = 'Selected. Copy it now'; } };
  $('#rok').onclick = ok;
});
const inert = on => { $('#bar').inert = main.inert = on; };
function acctBox(kind, ctx = {}) {
  const [title, lead0, fields, go] = FORMS[kind], lead = typeof lead0 === 'function' ? lead0() : lead0, code = kind === 'code' || kind === 'reset'; inert(true);
  modal.innerHTML = `<div class="box acct" id="acct" role="dialog" aria-modal="true" aria-labelledby="ah"><h2 id="ah">${title}</h2><p>${code ? `${kind === 'reset' ? 'If there’s an account for' : 'We sent a code to'} <b>${esc(ctx.email)}</b>${kind === 'reset' ? ', we sent it a code' : ''}. It works for 10 minutes. Look in the junk folder too.` : lead}</p>
  <form id="af">${fields.map(f => FIELD[f]).join('')}<p id="aerr" class="bad" role="alert"></p><button class="btn">${go}</button></form>
  <div class="links">${kind === 'login' ? `<button data-a="signup">Make an account</button><button data-a="${acct.codes ? 'forgot' : 'recover'}">Forgot password</button>` : kind === 'signup' || kind === 'recover' ? `<button data-a="login">${kind === 'signup' ? 'I already have an account' : 'Back to log in'}</button>` : code ? '<button data-a="again">Send a new code</button>' : ''}<button data-a="">Cancel</button></div></div>`;
  modal.hidden = false; const f = $('#af'), err = $('#aerr'), btn = $('.btn', f); if (ctx.email && f.email) f.email.value = ctx.email; ([...f.elements].find(x => x.tagName === 'INPUT' && !x.value) || btn).focus();
  const busy = async work => { if (btn.disabled) return; btn.disabled = true; err.textContent = ''; try { await work(); } catch (e) { if (document.contains(err)) err.textContent = e.message; } if (document.contains(btn)) btn.disabled = false; };
  $('.links', modal).onclick = e => {
    const a = e.target.dataset.a; if (a == null) return; if (a === '') return shutAcct();
    if (a === 'again') return busy(async () => { const r = await call(ctx.from, ctx.sent); ctx.ticket = r.ticket; err.textContent = 'A new code is on its way. The old one no longer works.'; });
    acctBox(a, { email: f.email?.value || '' });
  };
  $('#acct').onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); shutAcct(); } };
  f.onsubmit = e => {
    e.preventDefault(); const v = Object.fromEntries(new FormData(f)), email = (v.email || '').trim();
    busy(async () => {
      if (kind === 'drop') { await call('delete', { password: v.password }); acct.email = null; write(LINK, 0); write(GONE, []); shutAcct(); return toast(badge('key', 0, 1), 'Account deleted', 'Players on this computer are still here'); }
      if (code) { const r = await call('code', { ticket: ctx.ticket, code: v.code, password: v.password }); return finish(r, btn); }
      if (kind === 'newcode') { await showCode(await call('newcode', { password: v.password })); return shutAcct(); }
      const sent = { email, password: v.password, adult: !!v.adult, recovery: v.recovery }, r = await call(kind, sent);
      if (r.email) return finish(r, btn);
      acctBox(kind === 'forgot' ? 'reset' : 'code', { email, ticket: r.ticket, from: kind, sent });
    });
  };
}
const acctPanel = () => !acct.on ? '' : `<section class="sub panel" id="acctp"><h3>Play on more than one device</h3>${acct.email ? `<p>Logged in as <b>${esc(acct.email)}</b>. Every player here is saved in this account. <span id="syncnote" role="status">${note}</span></p><p class="btns"><button class="btn alt" data-acct="out">Log out</button><button class="btn alt" data-acct="all">Log out everywhere</button>${acct.codes ? '' : '<button class="btn alt" data-acct="newcode">New recovery code</button>'}<button class="btn alt" data-acct="data">Download what’s stored</button><button class="btn alt" data-acct="drop">Delete account</button></p><p>Logging out also takes the players off this computer. They stay safe in the account.</p>` : '<p>A parent or guardian can make a free account, so children’s players follow them to other computers. The game works the same without one.</p><p class="btns"><button class="btn" data-acct="signup">Make a parent account</button><button class="btn alt" data-acct="login">Log in</button></p>'}</section>`;
async function acctAct(a, b) {
  if (a === 'data') {
    try { const u = URL.createObjectURL(new Blob([JSON.stringify(await call('data'), null, 2)], { type: 'application/json' })), l = document.createElement('a'); l.href = u; l.download = 'keyblitz-account.json'; l.click(); setTimeout(() => URL.revokeObjectURL(u), 10000); b.textContent = 'Downloaded'; } catch (e) { b.textContent = 'Couldn’t download. Try again'; }
    return;
  }
  if (a !== 'out' && a !== 'all') return acctBox(a);
  b.disabled = true; again = false; if (syncing) await syncing; await sync(); // send the latest first
  if (acct.email && note !== 'Up to date.') { b.disabled = false; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Can’t save now. Log out anyway?'; return; } }
  try { await call('logout', { everywhere: a === 'all' }); } catch (e) { b.disabled = false; b.textContent = 'Offline. Try again'; return; }
  acct.email = null; clearTimeout(syncT); eraseAll(); show('map', true); welcome();
}
async function startAcct() {
  try { acct = await call('me'); } catch { return; }
  if (!acct.on) return; if (!acct.email && read(LINK)) write(LINK, 0);
  if (acct.email) await sync(); refresh(); if ($('#welcome')) { const w = $('#wlog'); if (w) w.hidden = !!acct.email; }
}
document.addEventListener('visibilitychange', () => { if (acct.email) document.hidden ? sync() : syncSoon(300); });
