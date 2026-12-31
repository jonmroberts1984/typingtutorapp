// Managing accounts, for the admin only. The server checks for the admin on every call, so these forms are useless to anyone else.
const when = t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
function manageBox() {
  if (!admin()) return; let find = '', page = 0; inert(true);
  modal.innerHTML = `<div class="box acct" id="mng" role="dialog" aria-modal="true" aria-labelledby="mh"><h2 id="mh">Accounts</h2><p id="mn" role="status">Loading…</p>
  <form id="mf" class="msearch"><input name="find" type="search" aria-label="Find a username" placeholder="Find a username" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="40"><button class="btn alt">Find</button></form>
  <ul class="mlist" id="ml"></ul><p class="btns"><button class="btn alt" id="mprev" hidden>Newer</button><button class="btn alt" id="mnext" hidden>Older</button></p><button class="btn alt" id="mx">Close</button></div>`;
  modal.hidden = false; $('#mf').find.focus();
  const load = async () => {
    try {
      const r = await call('admin/accounts', { find, page }); if (!$('#ml')) return;
      $('#mn').textContent = `${r.total} ${r.total === 1 ? 'account' : 'accounts'}${find ? ` matching “${find}”` : ''}`;
      $('#ml').innerHTML = r.accounts.map(a => `<li><span><b>${esc(a.name || 'Parent account')}</b><small>Made ${when(a.made)}, last used ${when(a.lastUsed)}${a.hasEmail ? `` : `. No email`}</small></span>${a.you ? '<small>You</small>' : `<span class="mb"><button class="btn alt" data-m="reset" data-id="${a.id}" data-n="${esc(a.name || 'Parent account')}">Forgot password</button><button class="btn alt" data-m="delete" data-id="${a.id}" data-n="${esc(a.name || 'Parent account')}">Delete</button></span>`}</li>`).join('');
      $('#mprev').hidden = !page; $('#mnext').hidden = (page + 1) * r.size >= r.total;
    } catch (e) { if ($('#mn')) $('#mn').textContent = e.message; }
  };
  $('#mf').onsubmit = e => { e.preventDefault(); find = e.target.find.value.trim(); page = 0; load(); };
  $('#mprev').onclick = () => { page--; load(); }; $('#mnext').onclick = () => { page++; load(); }; $('#mx').onclick = shutAcct;
  $('#ml').onclick = e => { const b = e.target.closest('[data-m]'); if (b) manageOne(b.dataset.m, b.dataset.id, b.dataset.n); };
  $('#mng').onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); shutAcct(); } };
  load();
}
// one change to one account. It needs the admin's own password each time, in case the computer was left logged in
function manageOne(what, id, name) {
  const del = what === 'delete';
  modal.innerHTML = `<div class="box acct" id="mng" role="dialog" aria-modal="true" aria-labelledby="mh"><h2 id="mh">${del ? 'Delete account' : 'Forgot password'}</h2><p><b>${esc(name)}</b></p><p>${del ? 'This deletes the account and the progress saved in it. It can’t be undone.' : 'This makes a new recovery code. Give it to the player, who picks “Forgot password” on the log in page and chooses a new password. Only do this for someone you’re sure owns the account.'}</p>
  <form id="mf"><label for="mp">Your own password<input id="mp" name="password" type="password" autocomplete="current-password" maxlength="200" required></label><p id="merr" class="bad" role="alert"></p><button class="btn">${del ? 'Delete account' : 'Make a new code'}</button></form><div class="links"><button id="mback">Back</button></div></div>`;
  $('#mp').focus(); $('#mback').onclick = manageBox; $('#mng').onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); manageBox(); } };
  $('#mf').onsubmit = async e => {
    e.preventDefault(); const b = $('#mf .btn'); if (b.disabled) return; b.disabled = true;
    try {
      const r = await call('admin/' + what, { id, password: e.target.password.value });
      if (del) { manageBox(); return toast(badge('key', 0, 1), 'Account deleted', esc(name)); }
      $('#mng').innerHTML = `<h2>New recovery code</h2><p>For <b>${esc(name)}</b>. It works once and won’t be shown again.</p><p class="rcode">${esc(r.recovery)}</p><button class="btn" id="mok">Done</button>`; $('#mok').onclick = manageBox; $('#mok').focus();
    } catch (x) { if (document.contains(b)) { $('#merr').textContent = x.message; b.disabled = false; } }
  };
}
