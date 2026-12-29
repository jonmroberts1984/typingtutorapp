// Admin commands, for the one account the server names as admin (ADMIN_USERNAME in Netlify). They change only what that player sees on their own screen. Press / on any page, or the Admin button.
// Levels, ranks and unlocks here sit on top of real progress and never replace it. A run with god mode or a changed speed is not counted.
const admin = () => !!me() && acct.admin === true;
const ADM = { god: false, rate: 1, big: false, disco: false };
const SPEEDS = { slow: .5, normal: 1, fast: 1.6 };
const cheating = () => admin() && (ADM.god || ADM.rate !== 1);
const god = () => admin() && ADM.god;
const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const find = (list, q, name) => { q = norm(q); return q && (list.find(x => norm(name(x)) === q) || list.find(x => norm(name(x)).startsWith(q)) || list.find(x => norm(name(x)).includes(q))); };
const flip = (k, a) => { ADM[k] = a === 'on' ? true : a === 'off' ? false : !ADM[k]; return ADM[k]; };
const shut = () => { modal.hidden = true; modal.innerHTML = ''; };
// name: [how to write it, what it does, run]. run answers with a message, or nothing when it leaves the console. An Oops is shown as an error
class Oops extends Error { }
const oops = m => { throw new Oops(m); };
const CMDS = {
  accounts: ['/accounts', 'See players’ accounts, help with a password, or delete one', () => { shut(); manageBox(); }],
  god: ['/god', 'Never lose a heart', a => flip('god', a) ? 'God mode is on. Runs won’t count until you turn it off.' : 'God mode is off.'],
  speed: ['/speed slow', 'Arcade speed: slow, normal or fast', a => { if (!Object.hasOwn(SPEEDS, a)) oops('Try /speed slow, /speed normal or /speed fast.'); ADM.rate = SPEEDS[a]; return a === 'normal' ? 'Speed is back to normal.' : `Arcade speed is ${a}. Runs won’t count until it’s normal.`; }],
  level: ['/level 50', 'Show any level from 1 to 999', a => { const n = +a; if (!/^\d+$/.test(a) || n < 1 || n > 999) oops('Pick a level from 1 to 999, like /level 50.'); setOpt('lvl', n); lastLevel = level(); return `You’re level ${n}. /reset brings back your real level.`; }],
  rank: ['/rank titan', 'Every rank to Titan, or back to earned', a => { if (a !== 'titan' && a !== 'earned') oops('Try /rank titan or /rank earned.'); setOpt('ranks', a); return a === 'titan' ? 'Every rank is Titan.' : 'Your earned ranks are back.'; }],
  unlock: ['/unlock', 'Open every stage and character', () => { setOpt('all', true); setOpt('chars', 'all'); return 'All 25 stages and every character are open.'; }],
  lock: ['/lock', 'Go back to earning them', () => { setOpt('all', false); setOpt('chars', 'earned'); return 'Stages and characters are earned again.'; }],
  stage: ['/stage 25', 'Jump to a stage, 1 to 25', a => { if (isIOS) oops('Stages are only on a computer.'); const s = /^\d+$/.test(a) && STAGES[a - 1]; if (!s) oops('Pick a stage from 1 to 25, like /stage 25.'); shut(); view = 'map'; startStage(s); }],
  play: ['/play ninja', 'Start any arcade game', a => { const g = find(GAMES, a, x => x[1]); if (!g) oops('Name a game, like /play ninja or /play turbo.'); shut(); view = 'arcade'; g[3](); }],
  hero: ['/hero alice', 'Change character', a => { const id = find(Object.keys(HEROES).filter(owned), a, k => HEROES[k].n); if (!id) oops('No character called that. Try /hero alice.'); setOpt('hero', id); return `You’re ${HEROES[id].n} now.`; }],
  bg: ['/bg space', 'Background: ' + Object.keys(WORLDS).join(', '), a => { if (!Object.hasOwn(WORLDS, a)) oops('Try ' + Object.keys(WORLDS).map(w => '/bg ' + w).join(', ') + '.'); setOpt('bg', a); return `Background is ${WORLDS[a][0]}.`; }],
  big: ['/big', 'Giant character', a => flip('big', a) ? 'You’re a giant.' : 'Back to normal size.'],
  disco: ['/disco', 'Colour-changing character', a => flip('disco', a) ? 'Disco is on.' : 'Disco is off.'],
  party: ['/party', 'Confetti!', () => { confetti(); sound('win'); return 'Party time!'; }],
  reset: ['/reset', 'Turn off all admin powers', () => { Object.assign(ADM, { god: false, rate: 1, big: false, disco: false }); setOpt('lvl', 0); setOpt('ranks', 'earned'); lastLevel = level(); return 'Admin powers are off. Your real level and ranks are back.'; }]
};
function paintAdmin() {
  const b = $('#adm'), on = admin(), l = [ADM.god && 'God mode', ADM.rate !== 1 && (ADM.rate < 1 ? 'Slow' : 'Fast')].filter(Boolean);
  b.hidden = !on; b.innerHTML = `<span>Admin</span><small>${l.length ? l.join(', ') : (isIOS ? 'Commands' : 'Press /')}</small>`; b.classList.toggle('on', on && l.length > 0);
  document.body.classList.toggle('big', on && ADM.big); document.body.classList.toggle('disco', on && ADM.disco);
}
const past = []; let backAt = 0;
function runAdmin(raw) {
  const [c, ...rest] = raw.trim().toLowerCase().replace(/^\/+/, '').split(/\s+/); if (!c || !admin()) return;
  past.push('/' + [c, ...rest].join(' ')); backAt = past.length;
  let m, bad = false;
  try { m = Object.hasOwn(CMDS, c) ? CMDS[c][2](rest.join(' ')) : oops(`There’s no /${c} command. Pick one from the list.`); } catch (e) { if (!(e instanceof Oops)) throw e; m = e.message; bad = true; }
  paintAdmin(); if (m == null) return;
  show(view); const o = $('#admout'); if (o) { o.textContent = m; o.classList.toggle('bad', bad); }
}
function openAdmin() {
  if (!admin() || game || !modal.hidden || !playEl.hidden) return;
  modal.innerHTML = `<div class="box" id="admin" role="dialog" aria-modal="true" aria-label="Admin commands"><h2>Admin</h2>
  <form id="admf"><input id="admin-in" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="40" aria-label="Command" value="/"><button class="btn">Run</button></form>
  <p id="admout" role="status">Type a command and press Enter, or click one.</p>
  <ul class="cmds">${Object.entries(CMDS).map(([, c]) => `<li><button data-cmd="${c[0]}"><kbd>${c[0]}</kbd><span>${c[1]}</span></button></li>`).join('')}</ul>
  <button class="btn alt" id="admx">Close</button></div>`;
  modal.hidden = false; const f = $('#admin-in'); f.focus(); f.setSelectionRange(1, 1); backAt = past.length;
  const go = t => { runAdmin(t); if (!$('#admin')) return; f.value = '/'; f.focus(); f.setSelectionRange(1, 1); };
  $('#admf').onsubmit = e => { e.preventDefault(); go(f.value); };
  $('.cmds').onclick = e => { const b = e.target.closest('button'); if (b) go(b.dataset.cmd); };
  $('#admx').onclick = shut;
  $('#admin').onkeydown = e => {
    if (e.key === 'Escape') { e.preventDefault(); shut(); $('#adm').focus(); }
    if (e.target === f && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); backAt = Math.max(0, Math.min(past.length, backAt + (e.key === 'ArrowUp' ? -1 : 1))); f.value = past[backAt] || '/'; }
  };
}
$('#adm').onclick = openAdmin;
addEventListener('keydown', e => { if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName) && admin() && !game && modal.hidden && playEl.hidden) { e.preventDefault(); openAdmin(); } });
