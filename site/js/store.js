// Progress. It stays in this browser, unless someone logs in: then js/account.js also keeps a copy in their account.
const LS = 'keyblitz-1', PK = 'keyblitz-1:players', CK = 'keyblitz-1:current';
const blank = () => ({ set: { t: 0, name: '', hero: 'striker', paint: 0, goal: 10, len: 1, help: 'full', sound: true, all: false, title: 'rookie', bg: 'arena', banner: 0, start: 0, letters: 'learned', easy: false, chart: 'd', rival: 0, ready: false },
  st: {}, keys: {}, days: {}, hi: {}, aw: {}, ios: {}, daily: {}, hist: {}, log: [], xp: 0, combo: 0, wins: 0, hardWin: 0, wave: 0, bestStreak: 0, matches: 0, goals: 0, supers: 0, slimes: 0, tut: 0 });
const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
function tidy(x) { const b = blank(); if (!isObj(x)) return b; for (const k in b) if (typeof x[k] === typeof b[k] && Array.isArray(x[k]) === Array.isArray(b[k])) b[k] = k === 'set' ? { ...b.set, ...x.set } : x[k]; if (!HEROES[b.set.hero]) b.set.hero = 'striker'; if (!okName(b.set.name)) b.set.name = ''; return structuredClone(b); }
const topFive = l => { const s = {}; return l.filter(x => !s[x.t] && (s[x.t] = 1)).sort((a, b) => b.s - a.s || a.t - b.t).slice(0, 5); };
// Merging two copies never loses anything: the better or larger value wins, and the newest settings
function merge(a, b) {
  a = tidy(a); b = tidy(b); const o = tidy(a); o.set = a.set.t >= b.set.t ? a.set : b.set;
  for (const k in b.st) { const x = o.st[k], y = b.st[k]; o.st[k] = x ? { stars: Math.max(x.stars, y.stars), acc: Math.max(x.acc, y.acc), wpm: Math.max(x.wpm, y.wpm) } : y; }
  for (const k in b.keys) { const x = o.keys[k] || [0, 0], y = b.keys[k]; o.keys[k] = x[0] + x[1] >= y[0] + y[1] ? x : y; }
  for (const k in b.days) o.days[k] = Math.max(o.days[k] || 0, b.days[k]);
  for (const k in b.aw) o.aw[k] = Math.min(o.aw[k] || Infinity, b.aw[k]);
  for (const k in b.ios) o.ios[k] = Math.max(o.ios[k] || 0, b.ios[k]);
  for (const k in b.hi) o.hi[k] = topFive([...(o.hi[k] || []), ...b.hi[k]]);
  for (const k in b.daily) { const x = o.daily[k], y = b.daily[k]; if (!x) o.daily[k] = y; else if (x.p && y.p && x.g === y.g) o.daily[k] = { ...x, p: x.p.map((v, i) => Math.max(v, y.p[i])), n: Math.max(x.n, y.n), ...(x.x || y.x ? { x: 1 } : {}) }; else if (y.x) o.daily[k] = { ...x, x: 1 }; }
  for (const k in b.hist) if (!o.hist[k] || b.hist[k][0] > o.hist[k][0]) o.hist[k] = b.hist[k];
  const seen = {}; o.log = [...a.log, ...b.log].filter(x => !seen[x.t] && (seen[x.t] = 1)).sort((x, y) => x.t - y.t).slice(-60);
  for (const k of ['xp', 'combo', 'wins', 'hardWin', 'wave', 'bestStreak', 'matches', 'goals', 'supers', 'slimes', 'tut']) o[k] = Math.max(a[k], b[k]);
  return o;
}
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };

// ---- suggested names. A guest's always comes from these lists; someone signing up can type their own, which the server checks
const FIRST = 'Turbo Cosmic Shadow Rocket Thunder Pixel Frosty Mighty Swift Golden Neon Lucky Brave Electric Mystic Silent Blazing Super Stormy Clever'.split(' ');
const LAST = 'Falcon Comet Wizard Striker Dragon Ninja Racer Knight Phoenix Panther Pilot Viking Ranger Meteor Captain Tiger Goalie Robot Shark Raider'.split(' ');
const newName = () => `${pick(FIRST)} ${pick(LAST)} ${10 + rnd(90)}`;
const okName = n => /^[A-Za-z0-9][A-Za-z0-9 _-]{1,24}$/.test(n);

// ---- players who share this computer, each with their own save
const lsOf = id => LS + ':' + id;
const newId = () => 'p' + Array.from({ length: 12 }, () => rnd(36).toString(36)).join('');
let players = (Array.isArray(read(PK)) ? read(PK) : []).filter(id => /^p[a-z0-9]{1,20}$/.test(id)).slice(0, 8), cur = read(CK);
if (!players.length) players = [newId()]; if (!players.includes(cur)) cur = players[0];
// the first version called everyone's first player p1. Ids must differ between computers, or two children would be mixed up in one account
if (players.includes('p1')) { const id = newId(), old = read(lsOf('p1')); if (old) write(lsOf(id), old); try { localStorage.removeItem(lsOf('p1')); } catch { } players = players.map(p => p === 'p1' ? id : p); if (cur === 'p1') cur = id; write(PK, players); write(CK, cur); }
let lastLevel = 0, S = tidy(read(lsOf(cur)));
const peek = id => id === cur ? S : tidy(read(lsOf(id)));
function save() { write(PK, players); write(CK, cur); write(lsOf(cur), S); syncSoon(); }
function setOpt(k, v) { S.set[k] = v; S.set.t = Math.max(Date.now(), S.set.t + 1); save(); }
function switchPlayer(id) { if (id === cur || !players.includes(id)) return; save(); cur = id; S = tidy(read(lsOf(cur))); lastLevel = level(); write(CK, cur); }
function addPlayer() { const id = newId(); players.push(id); write(PK, players); return id; }
function removePlayer(id, everywhere = true) { if (id === cur) return; if (everywhere) forget(id); players = players.filter(p => p !== id); write(PK, players); try { localStorage.removeItem(lsOf(id)); } catch { } }
// everything this game ever stored here, for every player
function eraseAll() { try { Object.keys(localStorage).filter(k => k.startsWith(LS)).forEach(k => localStorage.removeItem(k)); } catch { } players = [newId()]; cur = players[0]; S = blank(); lastLevel = level(); }

const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => S.days[dayKey()] || 0;
function streak() { const d = new Date(); let n = 0; if (!today()) d.setDate(d.getDate() - 1); while (S.days[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); } return n; }
const levelOf = xp => Math.floor((1 + Math.sqrt(1 + 4 * xp / 60)) / 2), level = () => levelOf(S.xp), xpNow = () => S.xp;
const levelXp = l => 60 * l * (l - 1);
const unlocked = n => S.set.all || n <= S.set.start || n === 0 || !!S.st['s' + n]; // the stage before it is finished
const topStage = () => { let t = 0; for (const s of STAGES) if (unlocked(s.n)) t = s.n; return t; };
const nextStage = () => STAGES.find(s => s.n >= S.set.start && !S.st[s.id]) || STAGES.find(s => !S.st[s.id]) || STAGES[24];
const owned = id => STARTERS.includes(id) || HEROES[id]?.l <= level() || STAGES.some(s => s.hero === id && S.st[s.id]);
function award() {
  dailyCheck();
  if (level() > lastLevel) { for (const id of LEGENDS) if (HEROES[id].l > lastLevel && HEROES[id].l <= level()) toast(hero(id), 'New character', `${HEROES[id].n} is in your Locker`); lastLevel = level(); }
  S.bestStreak = Math.max(S.bestStreak, streak());
  for (const a of AWARDS) { const [h, n] = a.c(S); if (h >= n && !S.aw[a.id]) { S.aw[a.id] = Date.now(); toast(badge(a.icon, a.tier, 1), a.name, a.how); sound('award'); } }
}
