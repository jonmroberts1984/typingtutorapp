// Twelve arcade games on one shared frame. Games with lives follow the house rule: 10 lives, a wrong key costs one, no second try.
function arcade(o) {
  const T = new Tally(); let hearts = LIVES, pts = 0, left = o.time || 0, over = false, stop;
  const G = {
    T, get pts() { return pts; }, get left() { return left; }, get hearts() { return hearts; }, live: !o.waits,
    add(n) { pts += Math.round(n); hud(); },
    lose(n = 1) { if (!o.lives || over) return; hearts = Math.max(0, hearts - n); hud(); if (!hearts) G.end(); },
    miss(ch) { T.wrong(ch); coach(ch, true); G.lose(); },
    say(m, ms = 800) { const e = $('#gm'); e.textContent = m; setTimeout(() => { if (e.textContent === m) e.textContent = ''; }, ms); },
    el(html, cls = '') { const e = document.createElement('div'); e.className = 'mover ' + cls; e.innerHTML = html; G.sc.append(e); return e; },
    put(e, x, y, w, extra = '') { e.style.width = w + 'px'; e.style.transform = `translate(${x - w / 2}px,${y - w / 2}px) ${extra}`; }, // x, y are the middle
    size() { G.W = G.sc.clientWidth; G.H = G.sc.clientHeight; },
    end(title, note) {
      if (over) return; over = true;
      const top = score(o.id, pts); S.xp += 10 + Math.min(40, T.hit / 8 | 0); record(o.id, T); finish(); sound(top ? 'win' : 'lose'); if (top) confetti(); award(); save();
      result({ pic: hero(S.set.hero), title: title || (top ? 'New high score!' : o.lives ? 'Out of lives' : 'Time!'), figs: [[pts.toLocaleString(), o.unit || 'points'], [T.acc + '%', 'correct']], note: note || (top && title ? 'New high score!' : `Best: ${best(S, (tapped ? 'tap-' : '') + o.id).toLocaleString()}`), go: o.lives ? null : ['Play again', o.again] });
    }
  };
  const hud = () => { if (o.lives) $('#lv').innerHTML = livesRow(hearts); $('#sc').textContent = pts.toLocaleString(); if (o.time) $('#tm').textContent = Math.ceil(left); };
  open({ t: T, stop: () => stop?.(), key(c) { if (over) return; G.live = true; o.key(c, G); } },
    `${topBar(o.name, `${o.lives ? '<span id="lv"></span>' : ''}<span class="n" id="sc">0</span>${o.time ? '<span class="n" id="tm"></span>' : ''}`)}
  <div class="scene arc ${o.cls || ''}">${o.back ?? `<div class="grass" style="height:${o.floor ?? 34}%"></div>${backdrop(o.r)}`}<div class="goalmsg" id="gm"></div></div>
  <div class="desk"><p class="coach">${esc(o.tip)}</p>${o.text ? '<div class="text"></div><div class="next"></div>' : ''}${board()}</div>`, { r: o.r, sk: ['#f08a5d', '#3d8f80', '#f3b36a', '#9fd0e0', '#d9532c'][o.r], gr: REGIONS[o.r].ground, pg: '#10252c' });
  G.sc = $('.scene', playEl); G.size(); hud(); o.start(G);
  stop = loop(d => {
    if (over) return; G.size();
    if (!G.live) { o.idle?.(G); return; }
    if (o.time) { left = Math.max(0, left - d); $('#tm').textContent = Math.ceil(left); if (!left) return G.end(); }
    o.tick(d, G);
  });
}
// one word (or line) at a time, typed in the panel under the scene. key() answers 'hit', 'miss', 'word' or nothing
function prompter(G, next, opt = {}) {
  let w = '', after = next(), i = 0, clean = true; const P = {
    get w() { return w; }, get clean() { return clean; },
    fresh() { w = after; do after = next(); while (after === w); i = 0; clean = true; drawText($('.text', playEl), w); $('.next', playEl).textContent = opt.secret ? '' : after; mark(); },
    hide() { playEl.querySelectorAll('.text .c').forEach((e, k) => { if (k >= i) e.textContent = '•'; }); },
    key(c) {
      if (c === ' ' && i === 0) return;
      const el = cell(i);
      if (c === w[i]) { G.T.good(c); el.className = 'c done'; el.textContent = c === ' ' ? '\u00a0' : c; if (++i === w.length) { sound('word'); return 'word'; } mark(); return 'hit'; }
      if (opt.secret) el.textContent = w[i]; el.classList.remove('bad'); void el.offsetWidth; el.classList.add('bad'); clean = false; const want = w[i]; G.miss(want); return 'miss';
    }
  };
  const mark = () => { cell(i).classList.add('cur'); light(opt.secret ? null : w[i]); };
  P.fresh(); return P;
}
const letterPool = () => { const l = [...lettersTo(Math.max(1, known()))].filter(c => /[a-z]/.test(c)), hot = tricky().filter(c => l.includes(c)); return () => hot.length && Math.random() < .25 ? pick(hot) : pick(l); };
// things on screen that each carry one letter: press it to hit the most urgent one
function hitLetter(G, list, c) {
  if (c === ' ') return null;
  const live = list.filter(f => !f.gone).sort((a, b) => a.left - b.left), f = live.find(f => f.ch === c);
  if (f) { if (!f.bad) G.T.good(c); return f; }
  const near = live.find(f => !f.bad); if (near) G.miss(near.ch); return null;
}
const aim = list => { const f = list.filter(f => !f.gone && !f.bad).sort((a, b) => a.left - b.left)[0]; light(f?.ch); };
const letterTag = (ch, bad) => `<b class="let ${bad ? 'bad' : ''}">${esc(ch.toUpperCase())}</b>`;
// things that carry a whole word: the first letter locks on. onKill(f) when the word is finished
function wordTargets(G, list, onKill) {
  let cur = null; const tag = f => { $('.tag', f.el).innerHTML = `<s>${esc(f.w.slice(0, f.i))}</s>${esc(f.w.slice(f.i))}`; };
  return {
    tag, drop(f) { if (cur === f) { cur = null; light(); } },
    key(c) {
      if (!cur) {
        if (c === ' ') return; const live = [...list].sort((a, b) => a.left - b.left), f = live.find(f => f.w[0] === c);
        if (!f) { if (live[0]) G.miss(live[0].w[0]); return; } cur = f; f.el.classList.add('lockd');
      }
      if (c !== cur.w[cur.i]) return G.miss(cur.w[cur.i]);
      G.T.good(c); cur.i++; tag(cur);
      if (cur.i < cur.w.length) return light(cur.w[cur.i]);
      const f = cur; cur = null; light(); sound('word'); onKill(f);
    }
  };
}
const freshWord = (bag, list) => { for (let n = 0; n < 30; n++) { const w = bag(); if (!list.some(f => f.w[0] === w[0])) return w; } return null; };
const bar = (id, label, cls = '') => `<div class="gauge ${cls}"><span>${label}</span><i><b id="${id}"></b></i></div>`;
const fill = (id, p) => { $('#' + id).style.width = Math.max(0, Math.min(1, p)) * 100 + '%'; };

// ---- 1. Penalty Shootout ----
function penalty() {
  let P, t = 0, lim = 1, n = 0, anim = 1, side = 1, saved = false, kp, bl;
  const next = () => { P.fresh(); lim = t = 1.6 + P.w.length * Math.max(.4, 1.9 * Math.pow(.965, n)); };
  arcade({ id: 'penalty', name: 'Penalty Shootout', r: 0, lives: 1, text: 1, waits: 1, again: penalty, tip: 'Finish the word before the timer runs out to beat the keeper. A clean word goes top corner.',
    back: '<div class="grass" style="height:100%;background:repeating-linear-gradient(#1f7a4d 0 34px,#268a58 34px 68px)"></div><div class="bignet"></div>',
    start(G) { G.el(bar('pt', 'Shot timer')).className = 'mover wide'; kp = G.el(hero('goalie')); bl = G.el(ball()); P = prompter(G, arcadeBag()); next(); this.draw(G, 0); }, idle(G) { this.draw(G, 0); },
    key(c, G) { if (P.key(c) === 'word') { n++; G.add(100 + t / lim * 100 + (P.clean ? 50 : 0)); G.say(P.clean ? 'TOP CORNER!' : 'GOAL!'); sound('kick'); this.shoot(false); next(); } },
    shoot(s) { anim = 0; saved = s; side = Math.random() < .5 ? -1 : 1; },
    draw(G, d) {
      const { W, H } = G; anim = Math.min(1, anim + d * 1.7); const k = anim < 1 ? Math.sin(anim * Math.PI / 2) : 0, sway = Math.sin(performance.now() / 600) * W * .05;
      G.put(kp, W / 2 + (anim < 1 ? (saved ? side : -side) * W * .15 * k : sway), H * .43, Math.min(H * .42, 120), anim < 1 ? `rotate(${(saved ? side : -side) * 55 * k}deg)` : '');
      G.put(bl, W / 2 + side * W * .17 * k, H * .84 - H * .56 * k, Math.min(H * .19, 54) * (1 - .4 * k), `rotate(${k * 500}deg)`);
    },
    tick(d, G) { t -= d; fill('pt', t / lim); if (t <= 0) { this.shoot(true); G.say('SAVED!'); sound('lose'); next(); G.lose(); } this.draw(G, d); } });
}
// ---- 2. Shot Stopper ----
function stopper() {
  const L = [], ch = letterPool(); let wait = 0, n = 0, kp;
  arcade({ id: 'stopper', name: 'Shot Stopper', r: 3, lives: 1, again: stopper, tip: 'Shots are flying at your goal. Press the letter on each ball to save it.',
    back: '<div class="grass" style="height:100%;background:repeating-linear-gradient(90deg,#1f7a4d 0 10%,#268a58 10% 20%)"></div><div class="net" style="left:0;bottom:12%;height:76%"></div>',
    start(G) { kp = G.el(hero('goalie')); kp.y = .5; },
    key(c, G) { const f = hitLetter(G, L, c); if (f) { f.gone = 1; n++; G.add(20 + G.T.combo); kp.y = f.y; sound('kick'); } },
    tick(d, G) {
      const dur = Math.max(1.7, 7 * Math.pow(.978, n)); wait -= d; if (wait <= 0) { const f = { ch: ch(), y: .18 + Math.random() * .64, left: 1, dur }; f.el = G.el(ball() + letterTag(f.ch)); L.push(f); wait = dur * .31; }
      for (const f of [...L]) {
        if (f.gone) { f.out = (f.out || 0) + d; f.left += d * 1.6; f.y -= d * .7; } else f.left -= d / f.dur;
        G.put(f.el, G.W * (.12 + f.left * .92), G.H * f.y, Math.min(G.H * .24, 66)); $('svg', f.el).style.transform = `rotate(${f.left * 900}deg)`;
        if (f.out > .5 || (!f.gone && f.left <= 0)) { f.el.remove(); L.splice(L.indexOf(f), 1); if (!f.gone) { G.say('GOAL AGAINST'); sound('lose'); G.lose(); } }
      }
      G.put(kp, G.W * .12, G.H * (kp.cur = (kp.cur ?? .5) + (kp.y - (kp.cur ?? .5)) * Math.min(1, d * 12)), Math.min(G.H * .42, 110)); aim(L);
    } });
}
// ---- 3. Boss Rush ----
function bossRush() {
  const order = Object.keys(BOSSES); let P, n = 0, hp = 4, max = 4, t = 12, every = 12, foe, me, shake = 0, jab = 0;
  const bring = G => { foe?.remove(); foe = G.el(bossArt(order[n % 5]), 'foe'); max = hp = 4 + Math.floor(n * 1.5); every = Math.max(4, 13 * Math.pow(.92, n)); t = every; $('#bn').textContent = BOSSES[order[n % 5]]; };
  arcade({ id: 'bossrush', name: 'Boss Rush', r: 4, lives: 1, text: 1, waits: 1, again: bossRush, tip: 'Every word is a hit, and a clean word hits twice. Beat the boss before its attack bar fills.',
    start(G) { G.el(`<b class="bn" id="bn"></b>${bar('bh', 'Health')}${bar('ba', 'Attack', 'hot')}`).className = 'mover wide'; me = G.el(hero(S.set.hero)); P = prompter(G, arcadeBag()); bring(G); this.draw(G); }, idle(G) { this.draw(G); },
    key(c, G) {
      if (P.key(c) !== 'word') return; const dmg = P.clean ? 2 : 1; hp -= dmg; shake = jab = 1; sound('kick'); G.add(P.w.length * 10 * dmg);
      if (hp <= 0) { n++; G.add(200 * n); G.say('BOSS DOWN!', 1100); sound('win'); bring(G); } else if (P.clean) G.say('CRITICAL!', 450);
      P.fresh();
    },
    draw(G) { const s = Math.min(G.H * .5, 170); G.put(me, G.W * (.2 + jab * .12), G.H * .7, s * .9); G.put(foe, G.W * .78 + Math.sin(shake * 20) * shake * 14, G.H * .64, s * 1.15); fill('bh', hp / max); fill('ba', 1 - t / every); },
    tick(d, G) { shake = Math.max(0, shake - d * 3); jab = Math.max(0, jab - d * 5); t -= d; if (t <= 0) { t = every; G.say('HIT!', 600); sound('lose'); G.lose(); } this.draw(G); } });
}
// ---- 4. Meteor Shield ----
const meteorG = '<path d="M20 26L44 8l30 6 18 28-8 32-28 16-34-8L8 52z" fill="#9a6a4a"/><path d="M74 14l18 28-8 32-28 16q26-38 18-76z" fill="#000" opacity=".22"/><circle cx="38" cy="38" r="9" fill="#6e4630"/><circle cx="56" cy="62" r="11" fill="#6e4630"/><circle cx="28" cy="62" r="6" fill="#6e4630"/>';
function meteors() {
  const L = [], bag = arcadeBag(); let wait = 0, n = 0, col = 0;
  const K = {}; let W;
  arcade({ id: 'meteor', name: 'Meteor Shield', r: 2, lives: 1, cls: 'tall', again: meteors, tip: 'Type the word on a meteor to blast it before it hits the shield. The first letter locks on.',
    back: `<div class="skyfill"></div>${`<svg class="panelbg" viewBox="0 0 1200 350" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${PANEL.space(3, '#5cc8ff')}</svg>`}<div class="dome"></div>`,
    start(G) { W = wordTargets(G, L, f => { n++; G.add(f.w.length * 12 + G.T.combo); f.el.remove(); L.splice(L.indexOf(f), 1); const b = G.el('<div class="boom"></div>'); G.put(b, f.x * G.W, f.py, 90); setTimeout(() => b.remove(), 350); }); },
    key(c) { W.key(c); },
    tick(d, G) {
      const dur = Math.max(6, 22 * Math.pow(.975, n)); wait -= d; if (!L.length) wait = Math.min(wait, .6);
      if (wait <= 0) { const w = freshWord(bag, L); wait = dur * .3; if (w) { col = (col + 1 + rnd(3)) % 5; const f = { w, i: 0, left: 1, dur, x: .12 + col * .19 }; f.el = G.el(`<div class="tag"></div>${svg(meteorG)}`); L.push(f); W.tag(f); } }
      const z = Math.min(G.H * .2, G.W * .11, 80);
      for (const f of [...L]) { f.left -= d / f.dur; f.py = G.H * (.16 + (1 - f.left) * .66); G.put(f.el, f.x * G.W, f.py, z); if (f.left <= 0) { f.el.remove(); L.splice(L.indexOf(f), 1); W.drop(f); sound('lose'); G.say('IMPACT!', 500); G.lose(); } }
    } });
}
// ---- 5. Drag Race ----
function dragRace() {
  const LEN = 90, base = [7, 16, 30][S.set.rival], cars = [['#1f7ae0', .82], ['#7b45b5', 1], ['#22b795', 1.18]].map(([c, k]) => ({ c, v: base * k * 5 / 60 * (.92 + Math.random() * .16), x: 0 })); let P, x = 0, sm = 0, t = 0, me; const mult = S.set.rival + 1;
  const bag = arcadeBag();
  arcade({ id: 'race', name: 'Drag Race', r: 2, text: 1, waits: 1, again: dragRace, tip: `Every correct key drives you forward. Beat three ${RIVALS[S.set.rival][0]} rivals to the line.`,
    back: '<div class="track"></div>',
    start(G) { cars.forEach(c => { c.el = G.el(car('rival', c.c, 0, 1)); }); me = G.el(car(S.set.hero, PAINTS[S.set.paint][1], 0, 1)); P = prompter(G, () => line(bag, 22)); this.draw(G, 0); }, idle(G) { this.draw(G, 0); },
    key(c, G) { const r = P.key(c); if (r === 'hit' || r === 'word') { x++; G.add(5 * mult); } if (r === 'word') P.fresh(); },
    draw(G, d) { sm += (x - sm) * Math.min(1, d * 8); const w = Math.min(G.H * .3, G.W * .17), X = p => w / 2 + 8 + (G.W * .92 - w) * Math.min(1, p / LEN); [...cars.slice(0, 2), { el: me, x: sm }, cars[2]].forEach((c, i) => { c.el.style.zIndex = i + 1; G.put(c.el, X(c.x), G.H * (.18 + i * .235) + w * .12, w); }); },
    tick(d, G) {
      t += d; for (const c of cars) c.x += c.v * d * (1 + .25 * Math.sin(t * 1.3 + c.v * 9)); this.draw(G, d);
      if (x >= LEN) { const place = 1 + cars.filter(c => c.x >= LEN).length; G.add([600, 300, 150, 50][place - 1] * mult + Math.max(0, 120 - t) * 2 * mult); G.end(['You win the race!', '2nd place', '3rd place', '4th place'][place - 1], place === 1 && S.set.rival < 2 ? `Try the ${RIVALS[S.set.rival + 1][0]} rivals next.` : ''); }
      else if (cars.every(c => c.x >= LEN * 1.35)) G.end('4th place', 'The others finished well ahead. Try an easier rival, or keep a steady rhythm.');
    } });
}
// ---- 6. Rocket Climb ----
const rocketG = '<path d="M50 0q22 20 22 52v22H28V52Q28 20 50 0z" fill="#eef3f6"/><path d="M50 0q22 20 22 52v22H58q6-40-8-74z" fill="#b4c2cf"/><circle cx="50" cy="38" r="10" fill="#1f7ae0"/><circle cx="50" cy="38" r="6" fill="#8fdcff"/><path d="M28 52L10 82l18-6zM72 52l18 30-18-6z" fill="#e8402a"/><path d="M38 76h24l-12 24z" fill="#ff7a1a"/><path d="M44 76h12l-6 13z" fill="#ffe27a"/>';
function climb() {
  let P, fuel = 1, alt = 0, v = 0, ship; const bits = [];
  arcade({ id: 'climb', name: 'Rocket Climb', r: 1, lives: 1, text: 1, waits: 1, unit: 'metres', cls: 'tall', again: climb, tip: 'Correct keys are fuel. Finish words to top up, and climb as high as you can before the tank runs dry.',
    back: '<div class="skyfill" id="sky"></div>',
    start(G) { for (let i = 0; i < 26; i++) { const b = G.el('<i class="dot"></i>'); b.p = [Math.random(), Math.random(), 2 + rnd(5)]; bits.push(b); } G.el(bar('fu', 'Fuel')).className = 'mover wide'; ship = G.el(svg(rocketG)); P = prompter(G, arcadeBag()); this.draw(G, 0); }, idle(G) { this.draw(G, 0); },
    key(c, G) { const r = P.key(c); if (r === 'hit' || r === 'word') { fuel = Math.min(1, fuel + .07 + (r === 'word' ? .05 : 0)); v = Math.min(60, v + 6); } if (r === 'word') P.fresh(); },
    draw(G, d) { for (const b of bits) { b.p[1] += d * (v + 6) / 90 * b.p[2] / 4; if (b.p[1] > 1) { b.p[1] = 0; b.p[0] = Math.random(); } G.put(b, b.p[0] * G.W, b.p[1] * G.H, b.p[2]); } G.put(ship, G.W / 2 + Math.sin(alt / 60) * G.W * .06, G.H * (.66 - Math.min(.2, v / 300)), Math.min(G.H * .42, 120)); fill('fu', fuel); },
    tick(d, G) { v = Math.max(8, v - v * d * .5); alt += v * d; if (alt - G.pts >= 1) G.add(alt - G.pts); fuel -= d * .04 * (1 + alt / 1200); this.draw(G, d); if (fuel <= 0) G.end('Out of fuel'); } });
}
// ---- 7. Block Tower ----
function tower() {
  const C = ['#e8402a', '#ffc62e', '#22b795', '#3a8dff', '#b45cf0'], st = []; let P, slips = 0, cam = 0, falling = [];
  arcade({ id: 'tower', name: 'Block Tower', r: 0, time: 90, text: 1, waits: 1, unit: 'points', cls: 'tall', again: tower, tip: 'Each word drops a block. Slips push it off centre, and a block that hangs too far falls off. 90 seconds.',
    start(G) { P = prompter(G, arcadeBag()); G.base = G.el('<div class="slab"></div>'); this.draw(G, 0); }, idle(G) { this.draw(G, 0); },
    key(c, G) {
      const r = P.key(c); if (r === 'miss') slips++; if (r !== 'word') return;
      const prev = st.at(-1)?.x || 0, off = slips ? (Math.random() < .5 ? -1 : 1) * Math.min(.75, slips * .24) : 0, b = { x: prev + off, y: 3.5, el: G.el(`<div class="blk" style="--c:${C[(st.length + falling.length) % 5]}"></div>`) };
      if (Math.abs(off) > .6) { b.fall = off > 0 ? 1 : -1; falling.push(b); G.say('IT FELL!', 600); sound('lose'); } else { if (!off) b.x = prev * .5; st.push(b); G.add(50 + (off ? 0 : 25) + st.length * 2); sound('kick'); if (!off && st.length % 5 === 0) G.say(st.length + ' HIGH!', 600); }
      slips = 0; P.fresh();
    },
    draw(G, d) {
      const s = Math.min(G.H * .15, 58), want = Math.max(0, st.length - 4); cam += (want - cam) * Math.min(1, d * 4); const Y = k => G.H * .9 - (k - cam) * s;
      G.put(G.base, G.W / 2, Y(-.5) + s * .1, s * 5); G.base.style.height = s + 'px';
      st.forEach((b, k) => { b.y = Math.max(0, b.y - d * 14); b.el.style.height = s + 'px'; b.el.style.width = s * 1.9 + 'px'; b.el.style.transform = `translate(${G.W / 2 + b.x * s * 1.9 - s * .95}px,${Y(k + 1) - b.y * s}px)`; });
      for (const b of [...falling]) { b.t = (b.t || 0) + d; b.el.style.height = s + 'px'; b.el.style.width = s * 1.9 + 'px'; b.el.style.transform = `translate(${G.W / 2 + (b.x + b.fall * b.t) * s * 1.9}px,${Y(st.length + 1) + b.t * b.t * 700}px) rotate(${b.fall * b.t * 300}deg)`; if (b.t > 1.2) { b.el.remove(); falling.splice(falling.indexOf(b), 1); } }
    },
    tick(d, G) { this.draw(G, d); } });
}
// ---- 8. Memory Vault ----
function vault() {
  let P, n = 0, show = 2.6, door, glow = 0; const all = shuffle(arcadeWords(known())), next = () => { const len = 3 + Math.floor(n / 4), fit = all.filter(w => w.length <= len && w.length > len - 3); return pick(fit.length > 3 ? fit : all); };
  arcade({ id: 'vault', name: 'Memory Vault', r: 4, lives: 1, text: 1, waits: 1, again: vault, tip: 'Memorise the code word. It vanishes, and then you type it from memory. No key hints here.',
    start(G) { G.el(bar('vt', 'Memorise')).className = 'mover wide'; door = G.el(svg('<rect x="6" y="6" width="88" height="88" rx="10" fill="#5a6878"/><rect x="13" y="13" width="74" height="74" rx="6" fill="#8d9bab"/><circle cx="50" cy="50" r="29" fill="#39424f"/><circle cx="50" cy="50" r="23" fill="#b8c4d0"/><g id="wheel"><path d="M46 24h8v52h-8zM24 46h52v8H24z" fill="#39424f"/></g><circle cx="50" cy="50" r="9" fill="#ffc62e"/>')); P = prompter(G, next, { secret: 1 }); G.live = true; },
    key(c, G) { if (P.key(c) !== 'word') return; n++; glow = 1; G.add(40 + P.w.length * 15 + (P.clean ? 30 : 0)); G.say(n % 5 ? 'UNLOCKED' : `VAULT ${n / 5} CRACKED!`, 600); show = Math.max(.7, 2.6 - n * .07); P.fresh(); },
    tick(d, G) { if (show > 0) { show -= d; if (show <= 0) P.hide(); } fill('vt', show / 2.6); glow = Math.max(0, glow - d * 1.6); G.put(door, G.W / 2, G.H * .57, Math.min(G.H * .72, 220)); const w = $('#wheel', door); w.style.transformOrigin = '50px 50px'; w.style.transform = `rotate(${n * 90 - glow * 90}deg)`; } });
}
// ---- 9. Beat Lanes ----
const LANES = ['LP', 'LR', 'LM', 'LI', 'RI', 'RM', 'RR', 'RP'], SCALE = [262, 294, 330, 392, 440, 523, 587, 659];
function beats() {
  const L = [], ch = letterPool(); let wait = .5, n = 0;
  arcade({ id: 'beats', name: 'Beat Lanes', r: 1, lives: 1, cls: 'tall', again: beats, tip: 'One lane for each finger. Press the letter as it crosses the bright bar.',
    back: `<div class="lanes">${LANES.map(f => `<i style="--fc:var(--${f})"></i>`).join('')}<b></b></div>`, start() { },
    key(c, G) {
      if (c === ' ') return; const inBar = L.filter(f => !f.gone && f.left < .36).sort((a, b) => a.left - b.left), f = inBar.find(f => f.ch === c);
      if (!f) { const near = inBar[0] || L.filter(f => !f.gone)[0]; if (near) { if (near.ch === c) { G.say('EARLY', 350); G.T.wrong(c); G.lose(); } else G.miss(near.ch); } return; }
      G.T.good(c); f.gone = 1; n++; const off = Math.abs(f.left - .17); G.add((off < .07 ? 50 : 25) + G.T.combo); G.say(off < .07 ? 'PERFECT' : 'GOOD', 300); f.el.classList.add('popd'); if (S.set.sound && ac) tone(SCALE[f.lane], 0, .35, 'triangle', .12); setTimeout(() => f.el.remove(), 160); L.splice(L.indexOf(f), 1);
    },
    tick(d, G) {
      const dur = Math.max(1.9, 5.5 * Math.pow(.984, n)); wait -= d;
      if (wait <= 0) { const c = ch(), lane = LANES.indexOf(FINGER[c]), f = { ch: c, lane, left: 1, dur }; f.el = G.el(`<b class="note" style="--fc:var(--${LANES[lane]})">${c.toUpperCase()}</b>`); L.push(f); wait = dur * .34; }
      const w = $('.lanes', playEl).offsetWidth / 8, x0 = (G.W - w * 8) / 2;
      for (const f of [...L]) { f.left -= d / f.dur; G.put(f.el, x0 + w * (f.lane + .5), G.H * (1 - f.left) , Math.min(w * .8, 62)); if (f.left < .02) { f.el.remove(); L.splice(L.indexOf(f), 1); G.say('MISSED', 350); G.lose(); } }
      aim(L);
    } });
}
// ---- 10. Slime Whack ----
function whack() {
  const holes = Array(6).fill(null), ch = letterPool(), COL = ['#6fc23c', '#3fa9d6', '#e8663c', '#a566e0', '#d9a520', '#22b795']; let wait = 0, n = 0;
  const list = () => holes.filter(Boolean);
  arcade({ id: 'whack', name: 'Slime Whack', r: 1, lives: 1, cls: 'tall', floor: 74, again: whack, tip: 'Slimes pop out of the holes. Press the letter to whack each one before it ducks.',
    start(G) { G.h = holes.map(() => G.el('<div class="hole"></div>')); },
    key(c, G) { const f = hitLetter(G, list(), c); if (f) { f.gone = .22; n++; G.add(20 + G.T.combo + f.left * 20); sound('kick'); } },
    tick(d, G) {
      const dur = Math.max(1.5, 5 * Math.pow(.98, n)), s = Math.min(G.H * .34, G.W * .2, 130), X = i => G.W * (.2 + (i % 3) * .3), Y = i => G.H * (i < 3 ? .42 : .82); wait -= d;
      G.h.forEach((h, i) => { G.put(h, X(i), Y(i) + s * .3, s * 1.15); h.style.zIndex = 0; });
      if (wait <= 0) { const free = holes.map((h, i) => h ? -1 : i).filter(i => i >= 0); let c, k = 0; do c = ch(); while (++k < 20 && list().some(f => f.ch === c)); if (free.length && k < 20) { const i = pick(free); holes[i] = { ch: c, left: 1, dur, el: G.el(slime(COL[i]) + letterTag(c)) }; } wait = dur * .38; }
      holes.forEach((f, i) => {
        if (!f) return; if (f.gone) f.gone -= d; else f.left -= d / f.dur; const up = f.gone ? 1 : Math.min(1, (1 - f.left) * 8, f.left * 8);
        G.put(f.el, X(i), Y(i) + (1 - up) * s * .3, s, `scale(${f.gone ? 1.25 : .4 + up * .6},${f.gone ? .35 : .4 + up * .6})`);
        if (f.gone < .01 && f.gone !== undefined || f.left <= 0) { f.el.remove(); holes[i] = null; if (f.gone === undefined) { sound('lose'); G.lose(); } }
      });
      aim(list());
    } });
}
// ---- 11. Ninja Slice ----
const FRUIT = () => pick([ball(), chest(), svg('<path d="M50 6l38 34-38 54L12 40z" fill="#2ee6d6"/><path d="M50 6l38 34-38 54z" fill="#17a596"/><path d="M12 40h76" stroke="#fff" stroke-width="3" opacity=".6"/>'), svg('<path d="M50 6l13 28 31 4-23 21 6 31-27-15-27 15 6-31L6 38l31-4z" fill="#ffc62e"/><path d="M50 6l13 28 31 4-23 21 6 31-27-15z" fill="#d99a12"/>')]);
const BOMB = () => svg('<circle cx="48" cy="58" r="36" fill="#22262c"/><path d="M66 30l12-14" stroke="#8a5a30" stroke-width="7"/><circle cx="82" cy="13" r="8" fill="#ff7a1a"/><circle cx="82" cy="13" r="4" fill="#ffe27a"/>');
function ninja() {
  const L = [], ch = letterPool(); let wait = 0, n = 0;
  arcade({ id: 'ninja', name: 'Ninja Slice', r: 3, lives: 1, cls: 'tall', again: ninja, tip: 'Slice flying loot by pressing its letter. Leave the bombs alone: a red letter costs two lives.',
    start() { },
    key(c, G) {
      const f = hitLetter(G, L, c); if (!f) return;
      if (f.bad) { f.el.innerHTML = '<div class="boom"></div>'; f.gone = .3; G.say('BOOM!', 600); sound('lose'); G.T.combo = 0; return G.lose(2); }
      n++; f.gone = .3; const pic = $('svg', f.el).outerHTML; f.el.innerHTML = `<div class="half">${pic}</div><div class="half r">${pic}</div>`; G.add(25 + G.T.combo); sound('word');
    },
    tick(d, G) {
      const dur = Math.max(2.4, 6 * Math.pow(.982, n)); wait -= d;
      if (wait <= 0) { let c, k = 0; do c = ch(); while (++k < 20 && L.some(f => f.ch === c)); if (k < 20) { const bad = n > 4 && Math.random() < .2, f = { ch: c, bad, left: 1, dur, x0: .15 + Math.random() * .7, dx: (Math.random() - .5) * .3, top: .15 + Math.random() * .2 }; f.el = G.el((bad ? BOMB() : FRUIT()) + letterTag(c, bad)); L.push(f); } wait = dur * .31; }
      const s = Math.min(G.H * .26, 88);
      for (const f of [...L]) {
        if (f.gone) f.gone -= d; else f.left -= d / f.dur; const p = 1 - f.left, y = 1.15 - (1.15 - f.top) * 4 * p * (1 - p);
        G.put(f.el, G.W * (f.x0 + f.dx * p), G.H * y, s);
        if (f.gone < .02 || f.left <= 0) { f.el.remove(); L.splice(L.indexOf(f), 1); if (!f.gone && !f.bad) { sound('lose'); G.lose(); } }
      }
      aim(L);
    } });
}
// ---- 12. Dungeon Dash ----
function dungeon() {
  const words = arcadeWords(known()), D = []; let gap = 100, room = 0, W, me, drg, run = 0;
  const doors = G => {
    D.splice(0).forEach(f => f.el.remove()); room++; const used = [];
    [[2, 4], [4, 6], [6, 20]].forEach(([a, b], i) => { let fit = words.filter(w => w.length >= a && w.length < b && !used.some(u => u[0] === w[0])); if (!fit.length) fit = words.filter(w => !used.some(u => u[0] === w[0])); if (!fit.length) return; const w = pick(fit); used.push(w); D.push({ w, i: 0, left: i, k: i, gold: [20, 60, 150][w.length < 4 ? 0 : w.length < 6 ? 1 : 2] }); });
    D.forEach(f => { f.el = G.el(`<div class="tag"></div>${svg(`<path d="M10 98V40Q10 4 50 4t40 36v58z" fill="#39424f"/><path d="M18 98V42q0-30 32-30t32 30v56z" fill="#7a4a24"/><path d="M50 12q32 0 32 30v56H50z" fill="#5c3719"/><circle cx="50" cy="60" r="19" fill="#ffc62e"/><text x="50" y="67" text-anchor="middle" font-family="Russo One,Arial Black,sans-serif" font-size="19" fill="#43301f">${f.gold}</text>`)}`, 'door'); W.tag(f); });
  };
  arcade({ id: 'dungeon', name: 'Dungeon Dash', r: 4, lives: 1, cls: 'tall', waits: 1, again: dungeon, unit: 'gold', tip: 'The dragon is chasing you! Pick a door and type its word. Long words pay more gold but take longer.',
    start(G) { G.el(bar('dg', 'Head start')).className = 'mover wide'; me = G.el(hero(S.set.hero)); drg = G.el(bossArt('dragon')); W = wordTargets(G, D, f => { G.add(f.gold); gap = Math.min(100, gap + 12 + f.w.length * 4); run = 1; if (room % 5 === 0) G.say('FLOOR ' + (room / 5 + 1), 700); doors(G); }); doors(G); this.draw(G); }, idle(G) { this.draw(G); },
    key(c) { W.key(c); },
    draw(G) { const s = Math.min(G.H * .36, 120); D.forEach(f => G.put(f.el, G.W * (.44 + f.k * .2), G.H * .62, Math.min(G.W * .15, G.H * .42, 125))); G.put(me, G.W * .27 + run * 30, G.H * .74, s * .85); G.put(drg, G.W * (.17 - gap / 100 * .11), G.H * .66, s * 1.3); fill('dg', gap / 100); },
    tick(d, G) { run = Math.max(0, run - d * 3); gap -= d * (3.2 + room * .16); if (gap <= 0) { gap = 70; G.say('CHOMP!', 700); sound('lose'); G.lose(3); } this.draw(G); } });
}

const mini = (inner, bg) => `<div class="pic" style="background:${bg}">${inner}</div>`, sp = (h, x, y, w) => `<div class="mover" style="left:${x}%;top:${y}px;width:${w}px">${h}</div>`;
const GAMES = [
  ['turbo', 'Turbo Ball', 'Rocket-car soccer. Five clean words charges a super shot.', () => turboBall(), () => mini(sp(car(S.set.hero, PAINTS[S.set.paint][1], 0, 1), 8, 22, 128) + sp(ball(), 70, 48, 44), 'linear-gradient(#0f2740 0 38%,#268a58 38%)'), 'rival'],
  ['slime', 'Slime Storm', 'Type each word before the slime reaches you. Waves get faster.', () => slimeStorm(), () => mini(sp(slime('#6fc23c'), 10, 22, 82) + sp(slime('#e8663c'), 42, 36, 64) + sp(slime('#3fa9d6'), 69, 18, 74), '#14504a')],
  ['speed', 'Speed Run', 'One minute on the clock. What’s your top speed?', () => speedRun(), () => mini(sp(svg('<path d="M42 4h16v12H42z" fill="#0b1a20"/><circle cx="50" cy="56" r="40" fill="#0b1a20"/><circle cx="50" cy="56" r="32" fill="#fff"/><path d="M50 56V24a32 32 0 0 1 28 48z" fill="#ff5a3c"/><path d="M47 30h6v28h-6z" fill="#0b1a20"/>'), 34, 10, 98), '#c96f2e')],
  ['penalty', 'Penalty Shootout', 'Beat the keeper before the shot timer runs out.', penalty, () => mini(sp(hero('goalie'), 50, 6, 84) + sp(ball(), 22, 62, 42), 'repeating-linear-gradient(#1f7a4d 0 24px,#268a58 24px 48px)')],
  ['stopper', 'Shot Stopper', 'You’re in goal. Press the letter on each ball to save it.', stopper, () => mini(sp(ball() + letterTag('K'), 14, 30, 56) + sp(ball() + letterTag('F'), 44, 54, 48) + sp(ball() + letterTag('J'), 72, 18, 44), '#1d5877')],
  ['bossrush', 'Boss Rush', 'All five bosses, back to back. How many can you take down?', bossRush, () => mini(sp(bossArt('dragon'), 8, 14, 96) + sp(bossArt('golem'), 40, 20, 84) + sp(bossArt('mummy'), 70, 22, 80), '#5c1c28')],
  ['meteor', 'Meteor Shield', 'Blast falling meteors before they hit the shield.', meteors, () => mini(sp(svg(meteorG), 14, 12, 58) + sp(svg(meteorG), 46, 46, 48) + sp(svg(meteorG), 72, 20, 66), '#0b1024')],
  ['race', 'Drag Race', 'Every key drives you forward. Beat three rivals to the line.', dragRace, () => mini(sp(car('rival', '#7b45b5', 0, 1), 34, 0, 98) + sp(car(S.set.hero, PAINTS[S.set.paint][1], 0, 1), 10, 48, 112), 'linear-gradient(#39424f 0 48%,#fff 48% 51%,#39424f 51%)'), 'rival'],
  ['climb', 'Rocket Climb', 'Keys are fuel. Climb as high as you can before the tank is dry.', climb, () => mini(sp(svg(rocketG), 36, 8, 98), '#1c3a52')],
  ['tower', 'Block Tower', 'Stack a block with every word. Typos knock it off centre.', tower, () => mini(['#e8402a', '#ffc62e', '#22b795', '#3a8dff'].map((c, i) => `<div class="blk" style="--c:${c};position:absolute;width:74px;height:29px;left:calc(50% - ${[37, 43, 32, 40][i]}px);bottom:${i * 29}px"></div>`).join(''), '#7a4320')],
  ['vault', 'Memory Vault', 'The code word vanishes. Type it from memory.', vault, () => mini(sp(svg('<rect x="6" y="6" width="88" height="88" rx="10" fill="#5a6878"/><circle cx="50" cy="50" r="33" fill="#39424f"/><circle cx="50" cy="50" r="26" fill="#b8c4d0"/><path d="M46 22h8v56h-8zM22 46h56v8H22z" fill="#39424f"/><circle cx="50" cy="50" r="9" fill="#ffc62e"/>'), 34, 10, 100), '#3a2740')],
  ['beats', 'Beat Lanes', 'A rhythm game with one lane for each finger.', beats, () => mini(`<div class="lanes">${LANES.map(f => `<i style="--fc:var(--${f})"></i>`).join('')}<b></b></div>` + [['LR', 14.5, 20, 'S'], ['LI', 39.5, 74, 'F'], ['RM', 64.5, 44, 'K'], ['RP', 89, 12, 'P']].map(([f, x, y, c]) => sp(`<b class="note" style="--fc:var(--${f});font-size:15px">${c}</b>`, x - 2, y, 27)).join(''), '#0f1d30')],
  ['whack', 'Slime Whack', 'Whack each slime by its letter before it ducks.', whack, () => mini(sp('<div class="hole"></div>', 9, 44, 96) + sp('<div class="hole"></div>', 53, 44, 96) + sp(slime('#a566e0') + letterTag('D'), 12, 16, 78) + sp(slime('#6fc23c') + letterTag('L'), 56, 16, 78), '#174a45')],
  ['ninja', 'Ninja Slice', 'Slice the flying loot. Don’t touch the bombs!', ninja, () => mini(sp(chest() + letterTag('H'), 10, 36, 60) + sp(BOMB() + letterTag('E', 1), 42, 10, 60) + sp(ball() + letterTag('G'), 72, 44, 52), '#8c1c2c')],
  ['dungeon', 'Dungeon Dash', 'Outrun the dragon. Longer words pay more gold.', dungeon, () => mini(sp(bossArt('dragon'), 2, 14, 100) + sp(hero(S.set.hero), 44, 30, 78) + sp(chest(), 76, 58, 50), '#2b1420')]
];
