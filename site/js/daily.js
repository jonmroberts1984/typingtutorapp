// The daily challenge, and the charts of speed and accuracy over time. Both read and write the player's own save, and nothing else.
const nDay = (d = new Date()) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5), keyOfDay = n => new Date(n * 864e5).toISOString().slice(0, 10);
const showDay = (k, o = { day: 'numeric', month: 'short' }) => new Date(k + 'T12:00').toLocaleDateString(undefined, o);

// ---- three small goals a day. Everyone gets the same kinds on the same day, set to suit how well they play now
const TURN = ['speed', 'slime', 'turbo', 'tower', 'whack', 'climb', 'penalty', 'vault', 'race', 'meteor', 'beats', 'stopper', 'dungeon', 'ninja', 'bossrush'];
const neat = n => { const p = Math.pow(10, Math.max(0, String(Math.ceil(n)).length - 2)); return Math.ceil(n / p) * p; };
function dailyNow() {
  const k = dayKey(); if (S.daily[k]?.p) return S.daily[k];
  for (const d in S.daily) if (!S.daily[d].x) delete S.daily[d]; else S.daily[d] = { x: 1 }; // a past day only needs to say it was done
  const n = nDay(), g = TURN[n % TURN.length], b = best(S, (tapping() ? 'tap-' : '') + g);
  return S.daily[k] = { g, w: n % 2 ? 'acc' : 'row', t: [neat(Math.max(rankFrom(g, 2), b * .7)), n % 2 ? 90 : Math.min(60, Math.max(15, Math.round(S.combo * .12) * 5)), Math.min(400, 150 + level() * 25)], p: [0, 0, 0], n: 0 };
}
const goalsMet = d => d.t.filter((t, i) => d.p[i] >= t).length;
const doneDays = s => Object.keys(s.daily).filter(k => s.daily[k].x).map(k => Math.floor(Date.parse(k) / 864e5)).sort((a, b) => a - b);
const bestDaily = s => { let m = 0, run = 0, last = -9; for (const n of doneDays(s)) { run = n === last + 1 ? run + 1 : 1; last = n; m = Math.max(m, run); } return m; };
function dailyStreak() { const l = new Set(doneDays(S)); let n = nDay(), c = 0; if (!l.has(n)) n--; while (l.has(n)) { c++; n--; } return c; }
const dailyKeys = (n, combo = 0) => { const d = dailyNow(); d.p[2] += n; if (d.w === 'row') d.p[1] = Math.max(d.p[1], combo); };
const dailyScore = (g, s) => { const d = dailyNow(); if (d.g === g) d.p[0] = Math.max(d.p[0], s); };
const dailyRound = acc => { const d = dailyNow(); if (d.w === 'acc') d.p[1] = Math.max(d.p[1], acc); };
// after a round: say which goals are done, and give the prize once
function dailyCheck() {
  if (!S.set.ready) return; const d = dailyNow(), n = goalsMet(d); if (n <= d.n) return; d.n = n;
  if (n < 3 || d.x) return toast(badge('flame', 0, 1), `Daily challenge: ${n} of 3`, n === 2 ? 'One more goal to go' : 'Two more goals to go');
  d.x = 1; S.xp += 100; const s = dailyStreak(); sound('award'); toast(badge('flame', 2, 1), 'Daily challenge done!', `100 XP${s > 1 ? `, and ${s} days in a row` : '. Come back tomorrow for the next one'}`);
}
const dailyLine = () => { if (!S.set.ready) return ''; const d = dailyNow(); return d.x ? `Daily challenge done. Streak: ${dailyStreak()} ${dailyStreak() === 1 ? 'day' : 'days'}` : `Daily challenge: ${goalsMet(d)} of 3 goals done`; };
function dailyCard() {
  if (!S.set.ready) return '';
  const d = dailyNow(), g = GAMES.find(x => x[0] === d.g), unit = LADDERS[d.g][1], num = n => n.toLocaleString(), s = dailyStreak(), top = bestDaily(S), n = nDay(), l = new Set(doneDays(S)), wk = [...Array(7)].map((_, i) => n - (n + 3) % 7 + i), play = isIOS ? `data-go="${d.g}"` : 'data-play="1"';
  const goals = [[`${unit === 'wpm' ? `Type ${num(d.t[0])} words a minute` : `${unit === 'metres' ? 'Climb' : unit === 'gold' ? 'Collect' : 'Score'} ${num(d.t[0])} ${unit}`} in ${g[1]}`, `data-go="${d.g}"`], [d.w === 'row' ? `Get ${d.t[1]} right keys in a row` : `Finish a round with ${d.t[1]}% correct`, play], [`Type ${num(d.t[2])} right keys today`, play]];
  return `<section class="daily panel" aria-labelledby="dayh"><div class="dayt"><div class="dayb">${badge('flame', 2, s > 0)}</div><div><h3 id="dayh">Daily challenge</h3><p>${d.x ? 'Done for today. A new one starts tomorrow.' : 'Finish all three goals to earn 100 XP and keep your streak.'}</p></div><p class="days"><b>${s}</b>${s === 1 ? 'day' : 'days'} in a row<small>Best: ${top}</small></p></div>
  <ol class="dgoals">${goals.map(([t, go], i) => { const ok = d.p[i] >= d.t[i], unitP = d.w === 'acc' && i === 1 ? '%' : ''; return `<li class="${ok ? 'ok' : ''}"><i aria-hidden="true">${ok ? '✓' : i + 1}</i><div><b>${t}</b>${ok ? '<small>Done</small>' : `<small>${num(Math.min(d.p[i], d.t[i]))}${unitP} of ${num(d.t[i])}${unitP}</small><span class="bar"><s style="width:${Math.min(100, d.p[i] / d.t[i] * 100)}%"></s></span>`}</div>${ok ? '' : `<button class="btn alt" ${go} aria-label="Play: ${t}">Play</button>`}</li>`; }).join('')}</ol>
  <div class="week" role="img" aria-label="This week, Monday to Sunday: ${wk.filter(x => l.has(x)).length} of 7 days done">${wk.map(x => `<span class="${l.has(x) ? 'ok' : ''}${x === n ? ' now' : x > n ? ' aft' : ''}"><i>${l.has(x) ? '✓' : ''}</i>${showDay(keyOfDay(x), { weekday: 'short' })}</span>`).join('')}</div></section>`;
}

// ---- charts. Each day keeps right keys, missed keys, and the keys and time that count for speed. Tapped rounds are kept apart, like tapped scores
const FAST = /^(s\d+|tricky|speed|race|climb|tower|turbo)$/; // where the typing doesn't stop to wait for the game
function chartRound(id, t) {
  if (t.hit < 10) return; const k = (tapped ? 't' : '') + dayKey(), h = S.hist[k] ||= [0, 0, 0, 0]; h[0] += t.hit; h[1] += t.miss; if (FAST.test(id) && t.wpm) { h[2] += t.hit; h[3] += Math.round(t.ms); }
  const l = Object.keys(S.hist); if (l.length > 420) for (const d of l.sort((a, b) => a.slice(-10) < b.slice(-10) ? -1 : 1).slice(0, l.length - 400)) delete S.hist[d];
}
// every day played, oldest first. Days from before this chart existed come from the last 60 rounds, which kept only an average
function playedDays() {
  const o = {}, tap = tapping(); for (const k in S.hist) if ((k[0] === 't') === tap) { const h = S.hist[k]; o[k.slice(-10)] = { h: h[0], m: h[1], sh: h[2], ms: h[3] }; }
  if (!tap) { const by = {}; for (const r of S.log) (by[dayKey(new Date(r.t))] ||= []).push(r); for (const k in by) if (!o[k]) { const f = by[k].filter(r => FAST.test(r.id) && r.wpm); o[k] = { h: by[k].reduce((a, r) => a + r.acc, 0), m: by[k].reduce((a, r) => a + 100 - r.acc, 0), sh: f.reduce((a, r) => a + r.wpm * 5, 0), ms: f.length * 6e4 }; } }
  return Object.keys(o).sort().map(k => ({ k, ...o[k] }));
}
const SPAN = { d: [14, 'day'], w: [12, 'week'], m: [12, 'month'] };
function chartSlots(span) {
  const [n] = SPAN[span], now = new Date(), t = nDay(), days = playedDays(), slot = k => { const x = Math.floor(Date.parse(k) / 864e5); if (span === 'd') return t - x; if (span === 'w') return Math.floor((t - x) / 7); const [y, m] = k.split('-').map(Number); return (now.getFullYear() - y) * 12 + now.getMonth() + 1 - m; };
  const out = Array.from({ length: n }, (_, i) => { const back = n - 1 - i, d = span === 'm' ? dayKey(new Date(now.getFullYear(), now.getMonth() - back, 1)) : keyOfDay(t - back * (span === 'w' ? 7 : 1) - (span === 'w' ? 6 : 0)); return { name: span === 'm' ? showDay(d, { month: 'short', year: 'numeric' }) : span === 'w' ? 'Week from ' + showDay(d) : showDay(d, { weekday: 'short', day: 'numeric', month: 'short' }), tick: span === 'm' ? showDay(d, { month: 'short' }) : showDay(d), h: 0, m: 0, sh: 0, ms: 0 }; });
  for (const d of days) { const i = n - 1 - slot(d.k); if (out[i]) for (const f of ['h', 'm', 'sh', 'ms']) out[i][f] += d[f]; }
  return out.map(o => ({ ...o, acc: o.h ? Math.floor(o.h / (o.h + o.m) * 100) : null, wpm: o.ms > 1500 ? Math.round(o.sh / 5 / (o.ms / 6e4)) : null }));
}
function plot(list, f, title, unit, low) {
  const pts = list.map((o, i) => ({ i, v: o[f], name: o.name })).filter(p => p.v != null), short = unit === '%' ? '%' : ' wpm';
  if (!pts.length) return `<div class="plotb"><h4>${title}</h4><p class="nos">Nothing here yet. ${f === 'wpm' ? (tapping() ? 'Play Speed Run or Drag Race to start this chart.' : 'Play a stage or Speed Run to start this chart.') : 'Play a round to start this chart.'}</p></div>`;
  const vs = pts.map(p => p.v), hi = unit === '%' ? 100 : Math.max(10, Math.ceil(Math.max(...vs) * 1.1 / 10) * 10), lo = low ? Math.min(80, Math.floor(Math.min(...vs) / 10) * 10) : 0, X = i => (i + .5) / list.length * 100, Y = v => (hi - v) / (hi - lo) * 100, last = pts.at(-1), first = pts[0], diff = last.v - first.v;
  return `<div class="plotb"><h4>${title}</h4><p class="ploth"><b>${last.v}${unit === '%' ? '%' : ''}</b> ${unit === '%' ? '' : 'words a minute'}<small>${last.name}${pts.length > 1 ? `. ${diff > 0 ? `Up ${diff}` : diff < 0 ? `Down ${-diff}` : 'The same'} since ${first.name.replace('Week', 'the week')}` : ''}</small></p>
  <div class="plot" tabindex="0" role="group" aria-label="${title}. Use the left and right arrow keys to read each point." data-pts="${esc(JSON.stringify(pts.map(p => [+X(p.i).toFixed(2), +Y(p.v).toFixed(2), `${p.name}: ${p.v}${short}`])))}">
  ${[hi, (hi + lo) / 2, lo].map(v => `<span class="gl" style="top:${Y(v)}%"><em>${v}${unit === '%' ? '%' : ''}</em></span>`).join('')}<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.map(p => `${X(p.i)},${Y(p.v)}`).join(' ')}"/></svg>
  ${pts.map(p => `<i style="left:${X(p.i)}%;top:${Y(p.v)}%"></i>`).join('')}${[0, Math.floor((list.length - 1) / 2), list.length - 1].map(i => `<span class="xl" style="left:${X(i)}%">${list[i].tick}</span>`).join('')}<div class="cross" hidden></div><div class="ptip" role="status" hidden></div></div></div>`;
}
function progressCharts() {
  const span = SPAN[S.set.chart] ? S.set.chart : 'd', l = chartSlots(span), any = l.filter(o => o.h);
  return `<section class="sub panel charts"><div class="charth"><h3>Speed and accuracy over time</h3>${seg('chart', [['d', '14 days'], ['w', '12 weeks'], ['m', '12 months']])}</div><div class="plots">${plot(l, 'wpm', 'Speed', 'wpm')}${plot(l, 'acc', 'Accuracy', '%', 1)}</div>
  ${any.length ? `<details><summary>Show as a table</summary><div class="adtab"><table><thead><tr><th scope="col">When</th><th scope="col">Words a minute</th><th scope="col">Correct</th></tr></thead><tbody>${any.map(o => `<tr><td>${o.name}</td><td>${o.wpm ?? '–'}</td><td>${o.acc}%</td></tr>`).join('')}</tbody></table></div></details>` : ''}<p class="nos">Accuracy counts every game. Speed counts ${isIOS ? 'the games' : 'stages and the games'} where you type without waiting.${tapping() ? ' These are your tapped rounds.' : ''}</p></section>`;
}
// the nearest point to the pointer, or the next one with the arrow keys
function plotAt(p, x, step) {
  const l = JSON.parse(p.dataset.pts); let i = step ? Math.max(0, Math.min(l.length - 1, (p.at ?? (step > 0 ? -1 : l.length)) + step)) : l.reduce((a, q, j) => Math.abs(q[0] - x) < Math.abs(l[a][0] - x) ? j : a, 0);
  p.at = i; const tip = $('.ptip', p), c = $('.cross', p); tip.hidden = c.hidden = false; tip.textContent = l[i][2]; c.style.left = l[i][0] + '%'; tip.style.left = Math.max(22, Math.min(78, l[i][0])) + '%'; tip.style.top = (l[i][1] > 40 ? l[i][1] - 6 : l[i][1] + 32) + '%';
}
const plotOff = p => { p.at = undefined; $('.ptip', p).hidden = $('.cross', p).hidden = true; };
for (const t of ['pointermove', 'pointerdown']) main.addEventListener(t, e => { const p = e.target.closest?.('.plot'); if (p) { const r = p.getBoundingClientRect(); plotAt(p, (e.clientX - r.left) / r.width * 100); } });
main.addEventListener('pointerout', e => { const p = e.target.closest?.('.plot'); if (p && e.pointerType === 'mouse' && !p.contains(e.relatedTarget)) plotOff(p); });
main.addEventListener('focusout', e => { if (e.target.matches?.('.plot')) plotOff(e.target); });
main.addEventListener('keydown', e => { if (!e.target.matches?.('.plot') || !/^Arrow(Left|Right)$/.test(e.key)) return; e.preventDefault(); plotAt(e.target, 0, e.key === 'ArrowRight' ? 1 : -1); });
