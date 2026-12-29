// Arcade: Turbo Ball (rocket-car soccer) and Slime Storm.
const RIVALS = [['Rookie', 9, 1], ['Star', 5.5, 2], ['Pro', 3.2, 3]];
function loop(step) { let last = performance.now(), on = true; const f = n => { if (!on) return; const d = Math.min((n - last) / 1000, .1); last = n; if (!paused) step(admin() ? d * ADM.rate : d); requestAnimationFrame(f); }; requestAnimationFrame(f); return () => { on = false; }; }

function turboBall() {
  const T = new Tally(), next = arcadeBag(), [rName, every, mult] = RIVALS[S.set.rival];
  let word, after = next(), i = 0, x = 0, v = 0, hop = 0, me = 0, them = 0, left = 90, foe = every, words = 0, freeze = 0, stop, mx = -30, rx = 30, boost = 0, live = false, charge = 0;
  open({
    t: T, stop: () => stop?.(),
    key(c) {
      if (freeze > 0 || (c === ' ' && i === 0)) return; live = true; const el = cell(i);
      if (c === word[i]) {
        T.good(c); el.className = 'c done';
        if (++i < word.length) mark(); else { v += 26 + word.length * 3.5 + Math.min(T.combo, 40) * .4; hop = 1; boost = .35; words++; charge++; if (charge >= 5) { charge = 0; S.supers++; v += 34; say('SUPER SHOT!'); sound('award'); } else sound('kick'); meter(); newWord(); }
      } else { T.wrong(word[i]); charge = 0; meter(); el.classList.remove('bad'); void el.offsetWidth; el.classList.add('bad'); coach(word[i], true); }
    }
  }, `${topBar('Turbo Ball', '<span class="n" id="sc">0 : 0</span><span class="n" id="tm">90</span>')}
  <div class="scene pitch" style="max-height:360px"><div class="crowd"></div><div class="mid"></div><div class="net" style="left:0"></div><div class="net" style="right:0"></div>
  <div class="mover" id="c1">${car(S.set.hero, PAINTS[S.set.paint][1], 0, 1)}</div><div class="mover" id="c2">${car('rival', '#7b45b5', 1, 1)}</div><div class="mover" id="bl">${ball()}</div><div class="charge"><span>Boost</span><i><b id="ch"></b></i></div><div class="goalmsg" id="gm"></div></div>
  <div class="desk"><p class="coach">Finish a word to hit the ball. Five clean words in a row is a super shot. Starts on your first key.</p><div class="text"></div><div class="next"></div>${board()}</div>`, { pg: '#10252c' });
  const mark = () => { cell(i).classList.add('cur'); light(word[i]); };
  const meter = () => { $('#ch').style.width = charge * 25 + '%'; }, say = m => { const e = $('#gm'); e.textContent = m; setTimeout(() => { if (e.textContent === m) e.textContent = ''; }, 800); };
  function newWord() { word = after; do after = next(); while (after === word); i = 0; drawText($('.text', playEl), word); $('.next', playEl).textContent = after; mark(); }
  newWord();
  const sceneEl = $('.scene', playEl), E = { a: $('#c1'), b: $('#c2'), l: $('#bl') };
  function put(d) {
    const W = sceneEl.clientWidth, H = sceneEl.clientHeight, cw = Math.min(H * .55, W * .24), bs = Math.min(H * .23, W * .1), X = p => W * (.5 + p / 100 * .41), g = H * .87;
    const wantMe = Math.max(-104, x - 24 + (boost > 0 ? 12 : 0)), wantR = Math.min(104, x + 26 - (foe < .3 ? 14 : 0));
    mx += (wantMe - mx) * Math.min(1, d * 7); rx += (wantR - rx) * Math.min(1, d * 6);
    hop = Math.max(0, hop - d * 1.5); const y = Math.sin(hop * Math.PI) * H * .3;
    E.a.style.width = E.b.style.width = cw + 'px'; E.l.style.width = bs + 'px';
    E.a.style.transform = `translate(${X(mx) - cw / 2}px,${g - cw * .66}px)`; E.b.style.transform = `translate(${X(rx) - cw / 2}px,${g - cw * .66}px)`;
    E.l.style.transform = `translate(${X(x) - bs / 2}px,${g - bs - y}px) rotate(${x * 7}deg)`;
  }
  stop = loop(d => {
    boost -= d;
    if (freeze > 0) { freeze -= d; if (freeze <= 0) { $('#gm').textContent = ''; x = v = 0; foe = every; if (left <= 0 || me >= 5 || them >= 5) return end(); } put(d); return; }
    if (live) {
      left = Math.max(0, left - d); foe -= d; $('#tm').textContent = Math.ceil(left);
      if (foe <= 0) { v -= 38 + Math.random() * 10; hop = 1; foe = every * (.8 + Math.random() * .4); }
      x += v * d; v *= Math.exp(-1.7 * d);
      if (Math.abs(x) >= 100) { const mine = x > 0; mine ? (me++, S.goals++) : them++; $('#gm').textContent = mine ? 'GOAL!' : 'They score'; sound(mine ? 'win' : 'lose'); if (mine) confetti(); $('#sc').textContent = `${me} : ${them}`; x = mine ? 104 : -104; v = 0; freeze = 1.5; }
      else if (left <= 0) { put(d); return end(); }
    }
    put(d);
  });
  function end() {
    const won = me > them, pts = (me * 100 + words * 10 + (won ? 150 : 0)) * mult, top = score('turbo', pts);
    S.xp += won ? 25 : 10; S.matches++; if (won) { S.wins++; if (S.set.rival === 2) S.hardWin = 1; }
    record('turbo', T); finish(); sound(won ? 'win' : 'lose'); if (won || top) confetti(); award(); save();
    result({ pic: won ? hero(S.set.hero) : ball(), title: won ? `You win ${me} : ${them}!` : me === them ? `A draw, ${me} : ${them}` : `${me} : ${them}. Rematch?`, figs: [[pts, top ? 'points, new high score!' : 'points'], [T.acc + '%', 'correct']], note: won && S.set.rival < 2 ? `Too easy? Try the ${RIVALS[S.set.rival + 1][0]} rival in the Arcade.` : `You were up against the ${rName} rival.`, go: ['Rematch', turboBall] });
  }
}

function slimeStorm() {
  const T = new Tally(), bag = arcadeBag(), COL = ['#6fc23c', '#3fa9d6', '#e8663c', '#a566e0', '#d9a520'];
  let foes = [], cur = null, hearts = LIVES, wave = 1, kills = 0, pts = 0, wait = 0, stop, uid = 0;
  open({
    t: T, stop: () => stop?.(), back() { if (cur) { cur.i = 0; tag(cur); cur.el.classList.remove('lockd'); cur = null; light(); } },
    key(c) {
      if (c === ' ' && !cur) return;
      if (!cur) {
        const f = foes.filter(f => f.w[0] === c).sort((a, b) => a.x - b.x)[0];
        if (!f) { const near = [...foes].sort((a, b) => a.x - b.x)[0]; if (near) { T.wrong(near.w[0]); lose(); } return; }
        cur = f; f.el.classList.add('lockd');
      }
      if (c !== cur.w[cur.i]) { T.wrong(cur.w[cur.i]); coach(cur.w[cur.i], true); return lose(); }
      T.good(c); cur.i++; tag(cur);
      if (cur.i < cur.w.length) return light(cur.w[cur.i]);
      pts += cur.w.length * 10 * wave; kills++; S.slimes++; cur.el.remove(); foes = foes.filter(f => f !== cur); cur = null; light(); sound('word');
      if (kills >= wave * 7) { wave++; S.wave = Math.max(S.wave, wave); msg('Wave ' + wave); wait = 1.6; }
      stats();
    }
  }, `${topBar('Slime Storm', '<span id="lv"></span><span class="n" id="wv">Wave 1</span><span class="n" id="sc">0</span>')}
  <div class="scene" style="max-height:none;flex:1 1 240px"><div class="grass" style="height:78%"></div>${world() !== 'lands' ? panel(1) : [[2, 74], [20, 77], [37, 73], [56, 76], [73, 73], [90, 76], [12, -6], [80, -8]].map(([x, b]) => `<div class="scn" style="left:${x}%;bottom:${b}%;width:9%">${svg(SCN.pine)}</div>`).join('')}<div class="act" style="left:7%;bottom:30%;width:clamp(64px,11vw,110px)">${hero(S.set.hero)}</div><div class="goalmsg" id="gm"></div></div>
  <div class="desk"><p class="coach">Type a slime’s word before it reaches you. Slimes and wrong keys each cost a life. Backspace switches target.</p>${board()}</div>`, { r: 1, sk: '#3d8f80', gr: '#14504a', pg: '#10252c' });
  const sc = $('.scene', playEl);
  const msg = m => { const g = $('#gm'); g.textContent = m; setTimeout(() => { if (g.textContent === m) g.textContent = ''; }, 1300); };
  const tag = f => { $('.tag', f.el).innerHTML = `<s>${esc(f.w.slice(0, f.i))}</s>${esc(f.w.slice(f.i))}`; };
  const stats = () => { $('#lv').innerHTML = livesRow(hearts); $('#wv').textContent = 'Wave ' + wave; $('#sc').textContent = pts; };
  const lose = () => { if (god()) return; hearts--; stats(); if (hearts <= 0) end(); };
  stats(); S.wave = Math.max(S.wave, 1);
  function spawn() {
    let w, n = 0; do w = bag(); while (++n < 25 && foes.some(f => f.w[0] === w[0])); if (n >= 25) return;
    const lanes = shuffle([0, 1, 2]).sort((a, b) => foes.filter(f => f.lane === a).length - foes.filter(f => f.lane === b).length);
    const el = document.createElement('div'); el.className = 'mover'; el.innerHTML = `<div class="tag"></div>${slime(COL[uid % 5])}`; sc.append(el);
    const f = { w, i: 0, x: 1.02, lane: lanes[0], el, id: uid++ }; foes.push(f); tag(f);
  }
  stop = loop(d => {
    wait -= d; const slow = Math.max(7, 24 * Math.pow(.9, wave - 1));
    if (foes.length === 0 && wait > 1) wait = 1;
    if (wait <= 0) { spawn(); wait = Math.max(1.4, 5.5 * Math.pow(.88, wave - 1)); }
    const W = sc.clientWidth, H = sc.clientHeight, z = Math.min(H * .25, W * .13, 96);
    for (const f of [...foes]) {
      f.x -= d / slow * .9; f.el.style.width = z + 'px';
      f.el.style.transform = `translate(${f.x * W - z / 2 - (f.x > .9 ? (f.x - .9) * W : 0)}px,${H * (.17 + f.lane * .28) + Math.abs(Math.sin(f.x * 60)) * -6}px)`;
      if (f.x < .15) { f.el.remove(); foes = foes.filter(g => g !== f); if (cur === f) { cur = null; light(); } T.combo = 0; sound('lose'); lose(); if (hearts <= 0) return; }
    }
  });
  function end() {
    const top = score('slime', pts); S.xp += 5 + wave * 5; record('slime', T); finish(); if (top) { confetti(); sound('win'); } award(); save();
    result({ pic: slime(), title: top ? 'New high score!' : 'Overrun!', figs: [[pts, 'points'], [wave, 'wave reached'], [T.acc + '%', 'correct']], note: 'Tip: zap the slime closest to you first.', go: null });
  }
}
