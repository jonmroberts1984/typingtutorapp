// The admin area. The server checks who is asking on every call, so nothing here works for anyone else.
const admin = () => !!me() && ['helper', 'admin', 'owner'].includes(acct.role), full = () => acct.role === 'admin' || acct.role === 'owner';
const AD = { tab: 'home', id: null, name: '', find: '', role: '', state: '', sort: 'new', page: 0, log: 0, turn: 0 };
const ROLE = { player: 'Player', helper: 'Helper', admin: 'Admin', owner: 'Owner' };
const TABS = () => [['home', 'Overview'], ['people', 'Players'], ...(full() ? [['log', 'Activity'], ['site', 'Site settings']] : []), ['roles', 'Roles']];
const when = t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }), whenAt = t => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const nameOf = a => a.name || 'Account without a username', many = (n, a, b = a + 's') => `${n.toLocaleString()} ${n === 1 ? a : b}`;
const tags = a => `<span class="rtags">${a.paused || a.pausedAt ? '<span class="rtag paused">Paused</span>' : ''}${a.role === 'player' ? '' : `<span class="rtag ${a.role}">${ROLE[a.role]}</span>`}${a.you ? '<span class="rtag">You</span>' : ''}</span>`;
function adminPage() {
  if (!admin()) return '<div class="wrap"><h2>Admin</h2><p>Log in with an admin account to see this page.</p></div>';
  setTimeout(adminLoad);
  return `<div class="wrap adm"><h2>Admin</h2><div class="adtabs" role="group" aria-label="Admin pages">${TABS().map(([id, t]) => `<button data-ad="tab" data-tab="${id}"${AD.tab === id ? ' aria-current="page"' : ''}>${t}</button>`).join('')}</div><div id="adb" aria-live="polite"><p>Loading…</p></div></div>`;
}
async function adminLoad() {
  const box = $('#adb'), turn = ++AD.turn; if (!box) return;
  try {
    const html = await (AD.tab === 'people' && AD.id ? onePage() : AD.tab === 'people' ? peoplePage() : AD.tab === 'log' ? logPage() : AD.tab === 'site' ? sitePage() : AD.tab === 'roles' ? rolesPage() : overPage());
    if (turn === AD.turn && document.contains(box)) box.innerHTML = html;
  } catch (e) {
    if (turn !== AD.turn || !document.contains(box)) return;
    if (e.status === 404 && !AD.id || e.status === 401) { try { acct = await call('me'); } catch { } paintWho(); if (!admin()) return show('home', true); }
    box.innerHTML = `<p>${esc(e.message)}</p><p class="btns"><button class="btn alt" data-ad="${AD.id ? 'back' : 'again'}">${AD.id ? 'Back to players' : 'Try again'}</button></p>`;
  }
}
async function overPage() {
  const o = await call('admin/overview'), fig = (n, t, d) => d ? `<button data-ad="jump" ${d}><b>${n.toLocaleString()}</b>${t}</button>` : `<div><b>${n.toLocaleString()}</b>${t}</div>`, max = Math.max(1, ...o.days.map(d => d.n));
  return `<div class="adfigs">${fig(o.total, 'accounts', 'data-state="" data-role=""')}${fig(o.new7, 'new this week', 'data-state="new"')}${fig(o.seen1, 'logged in today')}${fig(o.seen7, 'logged in this week')}${fig(o.seen30, 'logged in this month')}${fig(o.devices, 'devices logged in')}${fig(o.saves, 'saved players')}${fig(o.paused, 'paused', 'data-state="paused"')}${fig(o.noEmail, 'without an email', 'data-state="noemail"')}${fig(o.helpers, o.helpers === 1 ? 'helper' : 'helpers', 'data-role="helper"')}${fig(o.admins, o.admins === 1 ? 'admin, plus the owner' : 'admins, plus the owner', 'data-role="admin"')}</div>
  <section class="panel sub"><h3>New accounts, last 30 days</h3><div class="adbars" role="img" aria-label="${many(o.new30, 'new account')} in the last 30 days, at most ${max} in a day">${o.days.map(d => `<i style="height:${d.n / max * 100}%" title="${when(d.day + 'T12:00')}: ${many(d.n, 'account')}"></i>`).join('')}</div><div class="adax"><span>${when(o.days[0].day + 'T12:00')}</span><span>Busiest day: ${many(max && o.new30 ? max : 0, 'account')}</span><span>Today</span></div></section>
  <section class="panel sub"><h3>Right now</h3><dl class="adrows"><div><dt>Sign-up</dt><dd>${o.signups ? 'Open' : 'Closed'}</dd></div><div><dt>Notice on the home page</dt><dd>${o.notice ? esc(o.notice) : 'None'}</dd></div><div><dt>Your role</dt><dd>${ROLE[o.role]}</dd></div><div><dt>Making changes on this device</dt><dd>${o.unlocked ? 'Unlocked <button class="btn alt" data-ad="lock">Lock now</button>' : 'Locked until you type your password'}</dd></div></dl></section>`;
}
const opt = (l, v) => l.map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${t}</option>`).join('');
async function peoplePage() {
  const r = await call('admin/accounts', { find: AD.find, role: AD.role, state: AD.state, sort: AD.sort, page: AD.page });
  return `<form class="adf" id="adf"><label class="wide">${full() ? 'Username, or a whole email address' : 'Username'}<input name="find" type="search" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="200" value="${esc(AD.find)}"></label>
  <label>Role<select name="role">${opt([['', 'Any role'], ['player', 'Players'], ['helper', 'Helpers'], ['admin', 'Admins']], AD.role)}</select></label><label>Show<select name="state">${opt([['', 'Everyone'], ['new', 'New this week'], ['paused', 'Paused'], ['noemail', 'No email'], ['quiet', 'Quiet for 90 days']], AD.state)}</select></label><label>Order<select name="sort">${opt([['new', 'Newest first'], ['old', 'Oldest first'], ['seen', 'Last used'], ['name', 'Username']], AD.sort)}</select></label><button class="btn">Find</button></form>
  <p id="adn" style="margin:14px 0 10px">${many(r.total, 'account')}</p><ul class="adlist">${r.accounts.map(a => `<li><button data-ad="open" data-id="${a.id}"><b>${esc(nameOf(a))}</b><small>Made ${when(a.made)}. Last used ${when(a.lastUsed)}.${a.hasEmail ? '' : ' No email.'}</small>${tags(a)}</button></li>`).join('')}</ul>${pager(r, 'page')}`;
}
const pager = (r, k) => r.total > r.size ? `<p class="adpg" style="margin-top:14px"><button class="btn alt" data-ad="go-${k}" data-n="${AD[k] - 1}"${AD[k] ? '' : ' disabled'}>Back</button><span>Page ${AD[k] + 1} of ${Math.ceil(r.total / r.size)}</span><button class="btn alt" data-ad="go-${k}" data-n="${AD[k] + 1}"${(AD[k] + 1) * r.size < r.total ? '' : ' disabled'}>Next</button></p>` : '';
const DID = { role: 'changed the role of', reset: 'made a recovery code for', logout: 'logged out', pause: 'paused', unpause: 'unpaused', rename: 'renamed', email: 'changed the email of', 'saw-email': 'looked at the email of', delete: 'deleted an account', 'signups-on': 'opened sign-up', 'signups-off': 'closed sign-up', notice: 'changed the home page notice' };
const NOBODY = ['delete', 'signups-on', 'signups-off', 'notice'];
const logList = l => `<ul class="adlog">${l.map(x => `<li><b>${esc(x.by)}</b> ${DID[x.action] || esc(x.action)}${NOBODY.includes(x.action) ? '' : x.aboutId && x.aboutId !== AD.id ? ` <button data-ad="open" data-id="${x.aboutId}">${esc(x.about || 'an account')}</button>` : x.aboutId ? ' this account' : ' an account that is now deleted'}${x.action === 'role' && x.detail ? `: ${x.detail.split(' to ').map(r => ROLE[r] || esc(r)).join(' to ')}` : x.action === 'notice' ? `: ${esc(x.detail)}` : ''}<small>${whenAt(x.at)}</small></li>`).join('')}</ul>`;
async function onePage() {
  const a = await call('admin/account', { id: AD.id }), n = esc(nameOf(a)); AD.name = a.name || ''; AD.one = a;
  const act = (id, t, about, label, danger) => `<div><span><b${danger ? ' class="danger"' : ''}>${t}</b><small>${about}</small></span><button class="btn alt" data-ad="do" data-do="${id}">${label}</button></div>`;
  const game = g => (g.startsWith('tap-') ? (GAMES.find(x => x[0] === g.slice(4)) || [])[1] + ' (tapped)' : (GAMES.find(x => x[0] === g) || [])[1]) || g;
  return `<p><button class="btn alt" data-ad="back">Back to players</button></p><div class="adhead" style="margin:14px 0"><h3>${n}</h3>${tags(a)}</div>
  <div class="adcol"><section class="panel"><h3>Account</h3><dl class="adrows"><div><dt>Role</dt><dd>${ROLE[a.role]}</dd></div><div><dt>Email</dt><dd id="adem">${a.hasEmail ? full() ? '<button class="btn alt" data-ad="see">Show email</button>' : 'Saved' : 'None'}</dd></div><div><dt>Made</dt><dd>${when(a.made)}</dd></div><div><dt>Last used</dt><dd>${when(a.lastUsed)}</dd></div><div><dt>Devices logged in</dt><dd>${a.devices}</dd></div><div><dt>Recovery code</dt><dd>${a.hasCode ? 'Yes' : 'None'}</dd></div>${a.pausedAt ? `<div><dt>Paused since</dt><dd>${when(a.pausedAt)}</dd></div>` : ''}</dl></section>
  ${a.canChange ? `<section class="panel"><h3>Actions</h3><div class="adacts">${full() ? act('role', 'Role', 'Make this account a helper or an admin, or a player again.', 'Change role') : ''}${act('reset', 'Forgot password', 'Makes a recovery code to give to the player.', 'Make a code')}${act('rename', 'Username', 'For a name that gives away a real name, or is unkind.', 'Change username')}${full() ? act('email', 'Email', 'For a mistyped address.', a.hasEmail ? 'Change email' : 'Add email') : ''}${act('logout', 'Log out', 'On every device. Progress is kept.', 'Log out everywhere')}${a.pausedAt ? act('unpause', 'Paused', 'Lets the player log in again.', 'Unpause') : act('pause', 'Pause', 'Stops the player logging in. Progress is kept.', 'Pause account')}${full() ? act('delete', 'Delete', 'Removes the account and its progress for good.', 'Delete account', 1) : ''}</div></section>` : `<section class="panel"><h3>Actions</h3><p>${a.you ? 'This is you. Use your profile page to change your own account.' : a.role === 'owner' ? 'Nobody else can change the owner’s account.' : 'Only the owner can change another admin’s account.'}</p></section>`}
  ${a.players ? a.players.length ? a.players.map((p, i) => `<section class="panel"><h3>Progress${a.players.length > 1 ? `, player ${i + 1}` : ''}</h3><dl class="adrows"><div><dt>Level</dt><dd>${p.level}</dd></div><div><dt>Stages cleared</dt><dd>${p.stages} of 25</dd></div>${p.lessons ? `<div><dt>iPhone and iPad lessons</dt><dd>${p.lessons}</dd></div>` : ''}<div><dt>Accuracy</dt><dd>${p.accuracy == null ? 'No keys yet' : p.accuracy + '%'}</dd></div><div><dt>Best speed</dt><dd>${p.wpm == null ? 'Not played yet' : p.wpm + ' words a minute'}</dd></div><div><dt>Awards</dt><dd>${p.awards} of ${AWARDS.length}</dd></div><div><dt>Time played</dt><dd>${p.minutes} min, ${p.week} this week</dd></div>${Object.entries(p.best).filter(([g]) => g !== 'speed').map(([g, s]) => `<div><dt>${esc(game(g))}</dt><dd>${s.toLocaleString()}</dd></div>`).join('')}</dl></section>`).join('') : '<section class="panel"><h3>Progress</h3><p>Nothing saved yet.</p></section>' : ''}
  ${a.log ? `<section class="panel"><h3>What staff have done</h3>${a.log.length ? logList(a.log) : '<p>Nothing yet.</p>'}</section>` : ''}</div>`;
}
async function logPage() { const r = await call('admin/log', { page: AD.log }); return `<section class="panel"><h3>Activity</h3><p style="margin-bottom:8px">Every change made in the admin area, kept for a year.</p>${r.log.length ? logList(r.log) : '<p>Nothing yet.</p>'}</section>${pager(r, 'log')}`; }
async function sitePage() {
  const o = await call('admin/overview');
  return `<div class="adcol"><section class="panel"><h3>Sign-up</h3><p style="margin-bottom:12px">${o.signups ? 'New players can make accounts.' : 'Nobody can make a new account. People who have one can still log in, and anyone can play without one.'}</p><button class="btn alt" data-ad="signups" data-on="${o.signups ? '' : '1'}">${o.signups ? 'Close sign-up' : 'Open sign-up'}</button></section>
  <section class="panel"><h3>Notice</h3><form id="adnote"><label for="adnt">Shown to everyone at the top of the home page. Leave it empty for none.</label><textarea id="adnt" name="notice" maxlength="160" style="margin:10px 0">${esc(o.notice)}</textarea><button class="btn alt">Save notice</button></form></section></div>`;
}
function rolesPage() {
  const y = 'Yes', no = '–', rows = [['Play, and manage their own account', y, y, y, y], ['See usernames, dates and who is paused', no, y, y, y], ['Make a recovery code, rename, log out or pause a player', no, y, y, y], ['See emails and progress', no, no, y, y], ['Change an email, or delete an account', no, no, y, y], ['Make someone a helper or an admin', no, no, y, y], ['Close sign-up, change the notice, read the activity log', no, no, y, y], ['Change, pause or delete another admin', no, no, no, y]];
  return `<section class="panel"><h3>Who can do what</h3><div class="adtab"><table><thead><tr><th scope="col">Can they…</th>${Object.values(ROLE).map(r => `<th scope="col">${r}</th>`).join('')}</tr></thead><tbody>${rows.map(([t, ...c]) => `<tr><td>${t}</td>${c.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p style="margin-top:14px">Nobody can see a password. There is one owner, and no one else can change that account. To give someone a role, open their account under Players.</p></section>`;
}
// ---- asking, and doing
// a small form in a box. Resolves with what was typed, or null for Cancel. work can refuse with an error, which shows in the box
function askBox(title, body, go, work) {
  return new Promise(ok => {
    const back = document.activeElement; inert(true);
    modal.innerHTML = `<div class="box acct" id="adq" role="dialog" aria-modal="true" aria-labelledby="adh"><h2 id="adh">${title}</h2><form id="adqf">${body}<p id="adqe" class="bad" role="alert"></p><button class="btn">${go}</button></form><div class="links"><button id="adqx">Cancel</button></div></div>`; modal.hidden = false;
    const f = $('#adqf'), end = v => { modal.hidden = true; modal.innerHTML = ''; inert(false); if (document.contains(back)) back.focus(); ok(v); };
    (f.querySelector('input,select') || f.querySelector('.btn')).focus(); $('#adqx').onclick = () => end(null); $('#adq').onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); end(null); } };
    f.onsubmit = async e => { e.preventDefault(); const b = f.querySelector('.btn'); if (b.disabled) return; b.disabled = true; const v = Object.fromEntries(new FormData(f)); try { await work?.(v); end(v); } catch (x) { if (document.contains(b)) { $('#adqe').textContent = x.message; b.disabled = false; } } };
  });
}
// changes need the password again, once every 15 minutes on each device
async function change(path, body) {
  try { return await call('admin/' + path, body); } catch (e) {
    if (e.status !== 423) throw e;
    const v = await askBox('Your password', '<p>Type your own password to make changes. It lasts 15 minutes on this device.</p><label for="adpw">Password<input id="adpw" name="password" type="password" autocomplete="current-password" maxlength="200" required></label>', 'Continue', v => call('admin/unlock', { password: v.password }));
    return v ? call('admin/' + path, body) : null;
  }
}
const did = (t, s) => toast(badge('key', 2, 1), t, s || '');
const ASK = {
  role: a => ['Change role', `<p><b>${esc(nameOf(a))}</b></p><label for="adr">Role<select id="adr" name="role">${opt([['player', 'Player'], ['helper', 'Helper'], ['admin', 'Admin']], a.role)}</select></label><p>A helper can see usernames, make recovery codes, and rename or pause players. An admin can also see families’ emails and children’s progress, delete accounts and choose other admins. Only pick a grown-up you trust.</p>`, 'Save role'],
  reset: a => ['Forgot password', `<p><b>${esc(nameOf(a))}</b></p><p>This makes a new recovery code, and the old one stops working. The player picks “Forgot password” on the log in page and chooses a new password. Only do this for someone you’re sure owns the account.</p>`, 'Make a code'],
  rename: a => ['Change username', `<p>Now: <b>${esc(nameOf(a))}</b></p><label for="adnn">New username<input id="adnn" name="name" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="24" required value="${esc(newName())}"></label><p>Tell the player, because they log in with it.</p>`, 'Save username'],
  email: a => [a.hasEmail ? 'Change email' : 'Add email', `<p><b>${esc(nameOf(a))}</b></p><label for="adee">New email<input id="adee" name="email" type="email" autocomplete="off" maxlength="200" required></label>`, 'Save email'],
  logout: a => ['Log out everywhere', `<p>This logs <b>${esc(nameOf(a))}</b> out on every device. Progress is kept.</p>`, 'Log out'],
  pause: a => ['Pause account', `<p><b>${esc(nameOf(a))}</b> will be logged out and can’t log in until you unpause the account. Progress is kept.</p>`, 'Pause account'],
  delete: a => ['Delete account', `<p>This deletes <b>${esc(nameOf(a))}</b> and the progress saved in the account. It can’t be undone. Pausing it instead keeps everything.</p><label for="addn">Type ${a.name ? 'the username' : '<b>delete</b>'} to delete it<input id="addn" name="name" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="60" required></label>`, 'Delete account']
};
async function adminDo(d, b) {
  const reload = () => { const y = scrollY; return adminLoad().then(() => scrollTo(0, y)); };
  try {
    if (d.ad === 'tab') { AD.tab = d.tab; AD.id = null; return show('admin', true); }
    if (d.ad === 'jump') { Object.assign(AD, { tab: 'people', id: null, find: '', role: d.role || '', state: d.state || '', page: 0 }); return show('admin', true); }
    if (d.ad === 'open') { AD.tab = 'people'; AD.id = d.id; return show('admin', true); }
    if (d.ad === 'back') { AD.id = null; return show('admin', true); }
    if (d.ad === 'again') return adminLoad();
    if (d.ad.startsWith('go-')) { AD[d.ad.slice(3)] = +d.n; return show('admin', true); }
    if (d.ad === 'lock') { await call('admin/lock', {}); return reload(); }
    if (d.ad === 'see') { const r = await change('see-email', { id: AD.id }), e = $('#adem'); if (r && e) e.textContent = r.email || 'None'; return; }
    if (d.ad === 'signups') { const r = await change('settings', { signups: !!d.on }); if (r) { acct.closed = !r.signups; did(r.signups ? 'Sign-up is open' : 'Sign-up is closed'); reload(); } return; }
    if (d.ad === 'do') {
      const a = AD.one, id = AD.id, w = d.do;
      if (w === 'unpause') { if (await change('pause', { id, on: false })) { did('Unpaused', nameOf(a)); reload(); } return; }
      // a mistake shows in the box. If the password is needed first, the box closes and the change is made after it
      let r = null; const what = v => w === 'pause' ? { id, on: true } : { id, ...v };
      const v = await askBox(...ASK[w](a), async v => { try { r = await call('admin/' + w, what(v)); } catch (e) { if (e.status !== 423) throw e; } }); if (!v) return;
      r ||= await change(w, what(v)); if (!r) return;
      if (w === 'reset') await askBox('New recovery code', `<p>For <b>${esc(nameOf(a))}</b>. It works once and won’t be shown again.</p><p class="rcode">${esc(r.recovery)}</p>`, 'Done');
      else did({ role: `Now ${{ player: 'a player', helper: 'a helper', admin: 'an admin' }[r.role]}`, rename: 'Username changed', email: 'Email saved', logout: 'Logged out', pause: 'Paused', delete: 'Account deleted' }[w], w === 'rename' ? r.name : nameOf(a));
      if (w === 'delete') { AD.id = null; return show('admin', true); } reload();
    }
  } catch (e) { toast(badge('key', 0, 0), 'That didn’t work', e.message); if (e.status === 401 || (e.status === 404 && d.ad !== 'do')) adminLoad(); }
}
main.addEventListener('submit', async e => {
  if (e.target.id === 'adf') { e.preventDefault(); const f = e.target; Object.assign(AD, { find: f.find.value.trim(), role: f.role.value, state: f.state.value, sort: f.sort.value, page: 0 }); return adminLoad(); }
  if (e.target.id !== 'adnote') return; e.preventDefault();
  try { const r = await change('settings', { notice: e.target.notice.value }); if (r) { acct.notice = r.notice; did(r.notice ? 'Notice saved' : 'Notice removed'); } } catch (x) { toast(badge('key', 0, 0), 'That didn’t work', x.message); }
});
main.addEventListener('change', e => { const f = e.target.form; if (f?.id === 'adf' && e.target.tagName === 'SELECT') f.requestSubmit(); });
