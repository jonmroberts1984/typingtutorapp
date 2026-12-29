// Typing engine, on-screen keyboard, stages, bosses, practice and Speed Run.
const $ = (s, r = document) => r.querySelector(s), playEl = $('#play'), modal = $('#modal');
const FN = { LP: 'left pinky', LR: 'left ring finger', LM: 'left middle finger', LI: 'left pointer finger', RI: 'right pointer finger', RM: 'right middle finger', RR: 'right ring finger', RP: 'right pinky', TH: 'thumb' };
const ROWS = [['`LP', '1LP', '2LR', '3LM', '4LI', '5LI', '6RI', '7RI', '8RM', '9RR', '0RP', '-RP', '=RP', 'Back*1.6'], ['Tab*1.5', 'qLP', 'wLR', 'eLM', 'rLI', 'tLI', 'yRI', 'uRI', 'iRM', 'oRR', 'pRP', '[RP', ']RP', '\\RP'], ['Caps*1.8', 'aLP', 'sLR', 'dLM', 'fLI', 'gLI', 'hRI', 'jRI', 'kRM', 'lRR', ';RP', "'RP", 'Enter*1.8'], ['ShiftL*2.3', 'zLP', 'xLR', 'cLM', 'vLI', 'bLI', 'nRI', 'mRI', ',RM', '.RR', '/RP', 'ShiftR*2.3']];
const FINGER = { ' ': 'TH' }; ROWS.flat().forEach(k => { if (!k.includes('*')) FINGER[k[0]] = k.slice(1); });
const SHIFTED = { '?': '/', '!': '1' };
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const baseKey = c => SHIFTED[c] || c.toLowerCase();
const needShift = c => c in SHIFTED || /[A-Z]/.test(c);
const board = () => S.set.help === 'none' && !tapping() ? '' : `<div class="kb ${S.set.help === 'blank' ? 'blank' : ''}" aria-hidden="true">${ROWS.map(r => `<div>${r.map(k => { const [n, w] = k.split('*'); return w ? `<span class="m" data-k="${n}" style="flex-grow:${w}">${n.replace(/[LR]$/, '')}</span>` : `<span data-k="${esc(k[0])}" class="${'fj'.includes(k[0]) ? 'bump' : ''}" style="--fc:var(--${k.slice(1)})">${esc(k[0].toUpperCase())}</span>`; }).join('')}</div>`).join('')}<div><span class="m bk" data-k="Back">Back</span><span class="m pad" style="flex-grow:3.6"></span><span class="m" data-k=" " style="flex-grow:6;--fc:var(--TH)">Space</span><span class="m pad" style="flex-grow:3.6"></span></div></div>
<div class="hands" aria-hidden="true">${['L', 'R'].map(h => `<svg viewBox="0 0 190 104"><g ${h === 'R' ? 'transform="matrix(-1 0 0 1 190 0)"' : ''}>${[['P', 14, 36], ['R', 46, 16], ['M', 78, 8], ['I', 110, 18]].map(f => `<rect class="f" data-f="${h + f[0]}" x="${f[1]}" y="${f[2]}" width="27" height="90" rx="13" fill="var(--${h + f[0]})"/>`).join('')}<rect class="f" data-f="TH" x="146" y="52" width="27" height="70" rx="13" fill="var(--TH)" transform="rotate(28 150 80)"/><path d="M12 84h128q14 4 10 30H12z" fill="#dfe6ea"/></g></svg>`).join('')}</div>`;
function light(c) {
  playEl.querySelectorAll('.kb .on,.hands .on').forEach(e => e.classList.remove('on'));
  if (!c) return;
  const k = baseKey(c), f = FINGER[k], on = (a, v) => playEl.querySelectorAll(`[data-${a}="${CSS.escape(v)}"]`).forEach(e => e.classList.add('on'));
  on('k', k); if (f) on('f', f);
  if (needShift(c)) { const r = f[0] === 'L'; on('k', r ? 'ShiftR' : 'ShiftL'); on('f', r ? 'RP' : 'LP'); }
}
const keyName = c => c === ' ' ? 'space bar' : ({ ';': '; (semicolon)', ',': ', (comma)', '.': '. (period)', '/': '/ (slash)', "'": "' (apostrophe)" }[c] || c);
function coach(c, wrong) {
  const el = $('.coach'); if (!el || !c) return; const f = FINGER[baseKey(c)];
  el.style.setProperty('--fc', `var(--${f})`);
  el.innerHTML = isIOS ? `${wrong ? 'Missed. Tap ' : 'Next: '}<em></em>` : `${wrong ? 'Missed. Hit ' : 'Next: '}<em></em> with your ${FN[f]}${needShift(c) ? `, holding Shift with your ${f[0] === 'L' ? FN.RP : FN.LP}` : ''}`;
  $('em', el).textContent = keyName(c);
}

// ---- sound: small synth notes, only after a key press or click ----
let ac;
function tone(f, t, d, type = 'triangle', v = .09) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, ac.currentTime + t); g.gain.exponentialRampToValueAtTime(.0001, ac.currentTime + t + d); o.connect(g).connect(ac.destination); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + d); }
function sound(n) {
  if (!S.set.sound) return;
  try {
    ac = ac || new AudioContext(); if (ac.state === 'suspended') ac.resume();
    ({ key: () => tone(520, 0, .05, 'triangle', .05), miss: () => tone(130, 0, .14, 'square', .05), word: () => { tone(660, 0, .08); tone(880, .06, .1); }, kick: () => { tone(180, 0, .12, 'sawtooth'); tone(330, .03, .1); }, win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .11, .22)), award: () => [784, 988, 1319].forEach((f, i) => tone(f, .1 + i * .09, .25)), lose: () => [330, 262, 196].forEach((f, i) => tone(f, i * .16, .25)) })[n]();
  } catch { }
}
const confetti = () => { for (let i = 0; i < 50; i++) { const b = document.createElement('div'); b.className = 'bit'; b.style.cssText = `left:${rnd(100)}%;background:${pick(['#ffd02e', '#ff5a3c', '#1f7ae0', '#5cc454', '#fff'])};animation-delay:${Math.random() * .7}s`; document.body.append(b); setTimeout(() => b.remove(), 3300); } };
function toast(pic, title, text) { const d = document.createElement('div'); d.className = 'toast'; d.innerHTML = `${pic}<div><b>${esc(title)}</b>${esc(text)}</div>`; $('#toasts').append(d); setTimeout(() => d.remove(), 5000); }

// ---- shared session bookkeeping ----
let game = null; // the thing receiving keys: {key(ch), stop(), pause(bool)}
class Tally {
  constructor() { this.hit = this.miss = this.ms = this.combo = 0; this.last = 0; this.bad = {}; }
  tick() { const n = performance.now(); if (this.last) { const d = Math.min(n - this.last, 5000); this.ms += d; const k = dayKey(); S.days[k] = Math.round(((S.days[k] || 0) + d / 1000) * 10) / 10; } this.last = n; }
  good(c) { this.tick(); this.hit++; this.combo++; S.combo = Math.max(S.combo, this.combo); S.xp++; const k = c.toLowerCase(), v = S.keys[k] || (S.keys[k] = [0, 0]); v[0]++; sound('key'); }
  wrong(c) { this.tick(); this.miss++; this.combo = 0; const k = c.toLowerCase(), v = S.keys[k] || (S.keys[k] = [0, 0]); v[1]++; this.bad[k] = (this.bad[k] || 0) + 1; sound('miss'); }
  get acc() { const n = this.hit + this.miss; return n ? Math.floor(this.hit / n * 100) : 100; }
  get wpm() { return this.ms > 1500 ? Math.round((this.hit - 1) / 5 / (this.ms / 60000)) : 0; }
}
const record = (id, t) => { if (t.hit > 9 && !tapped) S.log = [...S.log, { t: Date.now(), id, wpm: t.wpm, acc: t.acc }].slice(-60); };
const score = (g, s) => { if (stash) return false; if (tapped) g = 'tap-' + g; const old = best(S, g); if (s > 0) S.hi[g] = topFive([...(S.hi[g] || []), { t: Date.now(), s }]); if (tapped) return s > old; const a = rankOf(g, old), b = rankOf(g, Math.max(old, s)); if (!allTitan(S) && rankStep(b) > rankStep(a)) toast(emblem(b), a.t < 0 ? 'Ranked' : 'Rank up', `${LADDERS[g][0]}: ${b.name}`); return s > old; };

let paused = false;
addEventListener('keydown', e => {
  if (e.key === 'Escape' && game) { e.preventDefault(); return leave(); }
  if (!game || e.ctrlKey || e.metaKey || e.altKey) return;
  if (paused) { e.preventDefault(); return resume(); }
  let c = e.key; if (c === '’' || c === '‘') c = "'";
  if (c === 'Backspace' || c === 'Tab') { if (c === 'Backspace') { e.preventDefault(); game.back?.(); } return; }
  if (c.length !== 1) return;
  e.preventDefault(); if (e.repeat) return;
  press(c, e.getModifierState('CapsLock'));
});
function press(c, caps) {
  const el = $('.coach');
  const k = playEl.querySelector(`.kb [data-k="${CSS.escape(baseKey(c))}"]`); if (k) { k.classList.add('down'); setTimeout(() => k.classList.remove('down'), 90); }
  const g = game; g.key(c);
  if (caps && game === g && el) el.textContent = 'Caps Lock is on. Tap it once to turn it off.';
}
function pause() { if (!game || paused) return; paused = true; game.pause?.(true); const v = document.createElement('div'); v.className = 'veil'; v.innerHTML = '<h2>Paused</h2><p>Tap here or press any key to carry on.</p>'; v.onclick = resume; playEl.append(v); }
function resume() { if (!paused) return; paused = false; $('.veil', playEl)?.remove(); if (game) { if (game.t) game.t.last = 0; game.pause?.(false); } }
addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => document.hidden && pause());
function open(g, html, colours = {}) {
  modal.hidden = true; paused = false; game?.stop?.(); unstash(); if (cheating()) stash = structuredClone(S); $('#toasts').textContent = ''; document.querySelectorAll('.bit').forEach(b => b.remove()); game = g; fitKeys(g); playEl.innerHTML = html; playEl.hidden = false;
  if (colours.r != null) Object.assign(colours, sceneLook(colours.r));
  for (const k of ['pg', 'sk', 'gr']) playEl.style.setProperty('--' + k, colours[k] || '');
  $('.quit', playEl).onclick = leave; document.activeElement?.blur(); window.focus();
}
// a run with admin powers keeps only the practice: time and key counts
let uncounted = false;
function unstash() { uncounted = !!stash; if (stash) { S = { ...stash, days: S.days, keys: S.keys, set: S.set }; stash = null; } }
function leave() { game?.stop?.(); game = null; unstash(); paused = false; modal.hidden = true; playEl.hidden = true; save(); award(); show(view); }
function finish() { game?.stop?.(); game = null; unstash(); save(); }
const topBar = (title, right) => `<div class="top"><button class="quit">Leave</button><h2>${esc(title)}</h2>${right}</div>`;
function drawText(el, txt) { let i = 0; el.innerHTML = (txt.match(/[^ ]+ ?| /g) || []).map(w => `<span class="w">${[...w].map(c => `<span class="c" data-i="${i++}">${c === ' ' ? '&nbsp;' : esc(c)}</span>`).join('')}</span>`).join(''); }
const cell = i => $(`.text [data-i="${i}"]`, playEl);

const VIEW = [['tree', 'goalpost', 'tree', 'flower'], ['pine', 'tree', 'pine', 'pine'], ['acacia', 'rock', 'acacia', 'rock'], ['peak', 'snowpine', 'peak', 'snowman'], ['spike', 'castle', 'spike', 'spike']];
const backdrop = r => world() !== 'lands' ? panel(r, 'xMidYMin slice') : VIEW[r].map((k, i) => `<div class="scn back" style="left:${[1, 30, 53, 74][i]}%;width:${k === 'flower' || k === 'lava' ? 8 : 15}%">${svg(SCN[k])}</div>`).join('');

// ---- stages, bosses, tricky keys ----
const LIVES = 10; // every wrong key costs one; at zero the run is over
const livesRow = n => `<span class="hearts" role="img" aria-label="${n} of ${LIVES} lives left">${Array.from({ length: LIVES }, (_, i) => heart(i < n)).join('')}</span>`;
function startStage(st, custom) {
  const R = REGIONS[st.region], T = new Tally(), count = custom ? 5 : [4, 5, 7][S.set.len] + (st.boss ? 1 : 0);
  const lines = custom || stageLines(st, count), total = lines.join('').length;
  let L = 0, i = 0, done = 0, hearts = LIVES, tipping = true, heal = 0;
  const me = hero(S.set.hero);
  const goalArt = st.boss ? bossArt(st.boss) : st.hero ? chest() : ball();
  open({
    t: T,
    key(c) {
      if (c === ' ' && i === 0) return; // a space after finishing a line is a good habit, not a mistake
      const want = lines[L][i], el = cell(i);
      if (c === want) {
        T.good(c); el.className = 'c done'; i++; done++;
        if (S.set.easy && !custom && T.combo % 15 === 0 && hearts < LIVES) { hearts++; drawHearts(); sound('award'); coach(want); $('.coach').textContent = '15 right in a row. You won a life back!'; tipping = true; heal = done + 8; }
        if (i >= lines[L].length) { L++; i = 0; if (L >= lines.length) return end(true); sound('word'); newLine(); }
        else mark();
        tipping = tipping && done < Math.max(6, heal);
        if (!tipping) coach(lines[L][i]);
        if (st.boss && (i === 0 || want === ' ')) { sound('kick'); anim('#foe', 'hit'); anim('#runner', 'lunge'); }
        scene();
      } else {
        T.wrong(want); el.classList.remove('bad'); void el.offsetWidth; el.classList.add('bad'); tipping = false; coach(want, true);
        if (!custom) { if (!god()) hearts--; drawHearts(); anim('#runner', 'hit'); if (!hearts) return end(false); }
        scene();
      }
    }
  }, `${topBar(custom ? 'Tricky keys' : st.boss ? BOSSES[st.boss] : `Stage ${st.n + 1}: unlock ${HEROES[st.hero].n}`, custom ? '<span class="n" id="acc">100% correct</span>' : `<span id="lv">${livesRow(LIVES)}</span>`)}
  <div class="scene"><div class="grass"></div>${backdrop(st.region)}<div class="act" id="runner" style="left:12%">${me}</div><div class="act" id="foe" style="left:85%${st.boss ? ';width:clamp(100px,19vh,190px)' : ''}">${goalArt}</div>${st.boss ? `<div class="bossbar"><span>${BOSSES[st.boss]}</span><i><b style="width:100%"></b></i></div>` : ''}<div class="combo" hidden></div></div>
  <div class="desk"><p class="coach">${esc(custom ? 'These are the keys that trip you up most. A few careful goes will fix them.' : st.tip)}</p><div class="text"></div><div class="next"></div>${board()}</div>`, { sk: ['#f08a5d', '#3d8f80', '#f3b36a', '#9fd0e0', '#d9532c'][st.region], gr: R.ground, pg: '#10252c', r: st.region });
  const anim = (s, c) => { const e = $(s, playEl); e.classList.remove(c); void e.offsetWidth; e.classList.add(c); };
  const mark = () => { cell(i).classList.add('cur'); light(lines[L][i]); };
  const newLine = () => { drawText($('.text', playEl), lines[L]); $('.next', playEl).textContent = lines[L + 1] || ''; mark(); };
  const drawHearts = () => { $('#lv').innerHTML = livesRow(hearts); };
  const scene = () => {
    const p = done / total; if (st.boss) $('.bossbar b', playEl).style.width = (1 - p) * 100 + '%'; else $('#runner', playEl).style.left = 12 + p * 62 + '%';
    if (custom) $('#acc').textContent = T.acc + '% correct';
    const c = $('.combo', playEl); c.hidden = T.combo < 10; c.textContent = T.combo + 'x streak';
  };
  newLine();
  function end(won) {
    const a = T.acc, pass = won, n = !pass ? 0 : hearts >= 8 ? 3 : hearts >= 5 ? 2 : 1, old = S.st[st.id], again = () => startStage(st, custom && trickyLines(tricky(), topStage(), 5));
    record(custom ? 'tricky' : st.id, T);
    if (pass) S.xp += 10 + n * 10;
    if (pass && !custom) S.st[st.id] = { stars: Math.max(n, old?.stars || 0), acc: Math.max(a, old?.acc || 0), wpm: Math.max(T.wpm, old?.wpm || 0) };
    finish(); sound(pass ? 'win' : 'lose'); if (pass) confetti(); award(); save();
    const bad = Object.entries(T.bad).sort((x, y) => y[1] - x[1]).slice(0, 3).map(x => keyName(x[0]));
    const nx = STAGES[st.n + 1], title = !won ? st.boss ? `${BOSSES[st.boss]} wins` : 'Out of lives' : custom ? 'Practice done' : st.boss ? `${BOSSES[st.boss]} is beaten!` : old || uncounted ? 'Stage cleared!' : `${rarity(st.hero)[0]} hero: ${HEROES[st.hero].n}`;
    const note = !won ? `All ${LIVES} lives gone, so this run is over.${bad.length ? ` Keys that cost you most: ${bad.join(', ')}` : ''}` : bad.length ? `Keys to watch: ${bad.join(', ')}` : 'Not a single slip!';
    result({
      pic: custom ? ball() : st.boss ? bossArt(st.boss) : pass ? hero(st.hero) : chest(), title, stars: custom ? null : n, glow: pass && st.hero && rarity(st.hero)[1], note, figs: [[a + '%', 'correct'], [T.wpm, 'words a minute']],
      go: !won ? null : nx && !custom ? ['Next stage', () => startStage(nx)] : ['Play again', again], alt: pass && nx && !custom ? ['Play again', again] : null
    });
  }
}
function result({ glow, pic, title, stars, note, figs, go, alt }) {
  modal.innerHTML = `<div class="box" role="dialog" aria-modal="true" aria-label="Result"><div class="hero" style="--r:${glow || 'transparent'}">${pic}</div><h2>${esc(title)}</h2>${stars == null ? '' : starRow(stars, 'big')}<dl>${figs.map(f => `<div><dd>${esc(f[0])}</dd><dt>${esc(f[1])}</dt></div>`).join('')}</dl><p>${esc(note)}</p>${uncounted ? '<p class="unc">Admin powers were on, so this run didn’t count.</p>' : ''}<div class="row">${go ? `<button class="btn" id="go">${go[0]}</button>` : ''}${alt ? `<button class="btn alt" id="alt">${alt[0]}</button>` : ''}<button class="btn ${go ? 'alt' : ''}" id="home">${go ? 'Back' : view === 'map' ? 'Back to map' : view === 'arcade' ? 'Back to arcade' : 'Back'}</button></div></div>`;
  modal.hidden = false; if (go) $('#go').onclick = go[1]; if (alt) $('#alt').onclick = alt[1]; $('#home').onclick = leave;
  setTimeout(() => !modal.hidden && $(go ? '#go' : '#home')?.focus(), 900); // late, so leftover typing doesn't press it
}
const tricky = () => Object.entries(S.keys).filter(([k, v]) => k !== ' ' && v[0] + v[1] >= 8 && v[1] / (v[0] + v[1]) > .04).sort((a, b) => b[1][1] / (b[1][0] + b[1][1]) - a[1][1] / (a[1][0] + a[1][1])).slice(0, 3).map(x => x[0]);
const known = () => isIOS || S.set.letters === 'all' ? 17 : Math.min(17, topStage());
const arcadeBag = () => { const w = arcadeWords(known()); let b = []; return () => { if (!b.length) b = shuffle(w); return b.pop(); }; };

// ---- Speed Run: one minute ----
function speedRun() {
  const T = new Tally(), next = arcadeBag(); let txt = '', i = 0, left = 60, last = 0, live = false, id = 0;
  const more = () => { txt = line(next, 26); i = 0; drawText($('.text', playEl), txt + ' '); mark(); }, mark = () => { cell(i).classList.add('cur'); light((txt + ' ')[i]); };
  open({
    t: T, stop: () => clearInterval(id), pause: () => { last = performance.now(); },
    key(c) {
      if (c === ' ' && i === 0) return;
      const want = (txt + ' ')[i], el = cell(i);
      if (!live) { live = true; last = performance.now(); id = setInterval(tick, 100); }
      if (c === want) { T.good(c); el.className = 'c done'; if (++i > txt.length) more(); else mark(); } else { T.wrong(want); el.classList.remove('bad'); void el.offsetWidth; el.classList.add('bad'); }
    }
  }, `${topBar('Speed Run', '<span class="n" id="sp">0 wpm</span><span class="n" id="tm">60</span>')}<div class="scene"><div class="grass"></div>${backdrop(2)}<div class="act" id="runner" style="left:8%;width:clamp(120px,22vh,200px);aspect-ratio:1.5">${car(S.set.hero, PAINTS[S.set.paint][1], 0, 1)}</div></div><div class="desk"><p class="coach">The clock starts with your first key. Wrong keys don’t count, so stay tidy.</p><div class="text"></div>${board()}</div>`, { r: 2, sk: '#f3b36a', gr: '#c96f2e', pg: '#10252c' });
  more();
  const wpm = () => Math.round(T.hit / 5 / Math.max(.05, (60 - left) / 60));
  function tick() {
    if (paused) return; const n = performance.now(); left = Math.max(0, left - (n - last) / 1000 * (admin() ? ADM.rate : 1)); last = n;
    $('#tm').textContent = Math.ceil(left); if (left < 57) $('#sp').textContent = wpm() + ' wpm'; $('#runner', playEl).style.left = 8 + (60 - left) / 60 * 82 + '%';
    if (left <= 0) {
      const s = Math.round(T.hit / 5 * Math.min(1, T.acc / 90)), top = score('speed', s); S.xp += 10; record('speed', T); finish(); sound('win'); if (top) confetti(); award(); save();
      result({ pic: hero(S.set.hero), title: top ? 'New high score!' : 'Time!', figs: [[s, 'words a minute'], [T.acc + '%', 'correct']], note: T.acc < 90 ? 'Under 90% correct lowers your score. Accuracy is the secret to speed.' : 'Clean run. Can you beat it?', go: ['Go again', speedRun] });
    }
  }
}
