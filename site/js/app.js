// Screens: map, arcade, locker, awards, grown-ups, and the welcome box.
let view = 'home';
const main = $('#main'), hi = () => S.set.name || 'player';
const POS = [[11, 60], [30, 76], [49, 58], [67, 75], [87, 62]];
const seg = (k, opts) => `<span class="seg" role="group">${opts.map(([v, l]) => `<button data-set="${k}" data-val="${v}" aria-pressed="${String(S.set[k]) === String(v)}">${l}</button>`).join('')}</span>`;
const meter = (t, p) => `<div class="meter"><span>${t}</span><i><b style="width:${Math.min(100, p * 100)}%"></b></i></div>`;
const V = {
  home: homePage, about: aboutPage, thumbs: thumbsPage,
  map() {
    const nx = nextStage(), mins = Math.floor(today() / 60), l = level(), str = streak(), all = doneN(S) === 25;
    return `<div id="hero">${heroPanel()}<div class="sun"></div>${[[4, 70, 210], [40, 50, 260], [68, 62, 190]].map(([x, , w]) => `<div class="scn far" style="left:${x}%;bottom:-46px;width:${w}px">${svg(SCN.peak)}</div>`).join('')}
    <div class="in"><div><h2>${all ? `Citadel cleared, ${esc(hi())}` : `Your move, ${esc(hi())}`}</h2>${meter(`Level ${l}`, (xpNow() - levelXp(l)) / (levelXp(l + 1) - levelXp(l)))}${meter(`Today: ${mins} of ${S.set.goal} minutes${str > 1 ? `, ${str} days in a row` : ''}`, today() / 60 / S.set.goal)}
    <button class="btn" data-stage="${nx.n}">${all ? 'Fight the dragon again' : doneN(S) ? `Play stage ${nx.n + 1}` : 'Start campaign'}</button> <button class="btn alt" data-tut="1">Tutorial</button><div class="pickbg"><span>Background</span>${seg('bg', Object.entries(WORLDS).map(([k, w]) => [k, w[0]]))}</div><div class="pickbg"><span>Difficulty</span>${seg("easy", [[false, "Normal"], [true, "Easy"]])}</div></div><div class="me">${hero(S.set.hero)}</div></div></div>
    ${REGIONS.map((r, ri) => `<section class="region" style="background:${world() === 'lands' ? r.sky : 'none'};--glow:${GLOW[ri]}">${panel(ri)}<svg class="land" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 24Q22 8 46 20T100 14V101H0z" fill="${r.ground}"/><path d="M0 97Q30 88 60 95T100 92V101H0z" fill="${r.dark}" opacity=".35"/></svg>
    ${DECOR[ri].map(([k, x, b, w]) => `<div class="scn" style="left:${x}%;bottom:${b}px;width:${w}px;height:${w}px">${svg(SCN[k])}</div>`).join('')}
    <svg class="road" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M-2 68C3 68 5 60 11 60S23 76 30 76S42 58 49 58S60 75 67 75S79 62 87 62S97 68 102 68" fill="none" stroke="${r.path}" stroke-width="24" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg><h3>${r.name}</h3>
    ${STAGES.slice(ri * 5, ri * 5 + 5).map((s, i) => {
      const o = unlocked(s.n), d = S.st[s.id], label = s.boss ? 'Boss' : s.caps ? 'Shift' : s.sentences ? 'Aa.' : s.digits ? s.keys[0] + '-' + s.keys.at(-1) : s.keys.toUpperCase().split('').join(' ');
      return `<button class="node ${s.boss ? 'boss' : ''} ${o ? '' : 'lock'} ${s === nx ? 'now' : ''}" style="left:${POS[i][0]}%;top:${POS[i][1]}%" data-stage="${s.n}" ${o ? '' : 'disabled'} aria-label="Stage ${s.n + 1}: ${esc(s.boss ? BOSSES[s.boss] : HEROES[s.hero].n)}${o ? '' : ', locked'}"><kbd>${esc(label)}</kbd>${o ? (s.boss ? bossArt(s.boss) : d ? hero(s.hero) : chest()) : lock}${d ? starRow(d.stars) : ''}</button>`;
    }).join('')}</section>`).join('')}`;
  },
  arcade() {
    const tr = tricky(), hs = g => { const l = S.hi[(tapping() ? 'tap-' : '') + g] || []; return l.length ? `<details><summary>Best: <b>${l[0].s.toLocaleString()}</b></summary><ol aria-label="High scores">${l.map((x, i) => `<li><span>${i + 1}. ${new Date(x.t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span><b>${x.s.toLocaleString()}</b></li>`).join('')}</ol></details>` : '<p class="nos">No score yet</p>'; };
    return `<div class="wrap"><h2>Arcade</h2><p class="lead">${GAMES.length} games, ${GAMES.filter(g => S.hi[(tapping() ? 'tap-' : '') + g[0]]?.length).length} played. Tap a best score to see your top five.${tapping() ? ` Scores you get by tapping the screen are kept apart, so they don’t change your ranks.` : ``}</p><p class="opts2"><span>Letters ${seg('letters', [['learned', 'Ones I’ve unlocked'], ['all', 'Whole alphabet']])}</span><span>Rivals ${seg('rival', RIVALS.map((r, i) => [i, r[0]]))}</span></p>
    <div class="games">${SHELVES.map(([t, ids]) => `<h3 class="lk">${t}</h3>` + ids.map(id => GAMES.find(g => g[0] === id)).map(([id, name, text, , art, extra]) => `<article class="game">${art()}<div class="body"><h3>${name}</h3><p class="gt">${text}</p>${extra ? `<p class="nos">Rival: ${RIVALS[S.set.rival][0]}</p>` : ''}${hs(id)}<button class="btn" data-go="${id}">Play</button></div></article>`).join('')).join('')}</div>
    <section class="sub panel trk"><h3>Tricky keys</h3><p style="margin-bottom:12px">${tr.length ? `Right now these trip you up most: <b>${tr.map(k => esc(keyName(k))).join(', ')}</b>` : 'Play a few stages and this will find the keys you miss most, then build practice just for them.'}</p>${tr.length ? '<button class="btn" data-go="tricky">Practise them</button>' : ''}</section></div>`;
  },
  ranks() {
    const all = gameRanks(S), me = overallRank(S), played = all.filter(g => g.real.t >= 0), col = t => t < 0 ? '#4a626b' : TIERS[t][1], num = n => n.toLocaleString();
    const chip = g => `<button data-go="${g.id}" aria-label="Play ${g.name}, ${g.r.name}">${g.name}${g.r.t >= 0 ? ` <b>${'I'.repeat(g.r.d)}</b>` : ''}</button>`;
    const row = t => { const l = all.filter(g => g.r.t === t), here = me.t === t, at = rankStep(me);
      return `<li class="${here ? 'here' : ''}" style="--r:${col(t)}"><div class="em">${emblem({ t, d: here ? me.d : t < 0 ? 0 : 3 })}</div><h3>${t < 0 ? 'Unranked' : TIERS[t][0]}</h3><div class="rungs">${t < 0 ? '' : `<ol class="lv3">${[1, 2, 3].map(d => { const n = t * 3 + d; return `<li class="${n === at ? 'on' : n < at ? 'past' : ''}"><small>${n}</small>${TIERS[t][0]} ${'I'.repeat(d)}</li>`; }).join('')}</ol>`}${l.length ? `<div class="chips">${l.map(chip).join('')}</div>` : ''}</div>${here ? `<div class="you">${hero(S.set.hero)}<b>${esc(S.set.name || 'You')}</b></div>` : ''}</li>`; };
    return `<div class="wrap"><h2>Ranks</h2><section class="overall" style="--r:${col(me.t)}"><div class="em">${emblem(me)}</div><div><p>Overall rank${me.t < 0 ? '' : `, ${rankStep(me)} of ${RANKS}`}</p><h3>${me.name}</h3><p>${allTitan(S) ? `From scores alone: ${earnedRank(S).name}, the average of your best five games.` : played.length < 5 ? `The average of your best five games. ${played.length ? `You have ${played.length} so far.` : 'Play any arcade game to start.'}` : 'The average of your best five games.'} Ranks never go down.</p></div></section>
    <h3 class="lk">Next goals</h3><div class="goals">${all.map(g => { const n = rankStep(g.real), lo = n ? rankFrom(g.id, n) : 0, up = n && n < RANKS ? rankFrom(g.id, n + 1) : lo + 1; return `<div style="--r:${col(g.r.t)}"><div class="em">${emblem(g.r)}</div><div><b>${g.name}</b><span>${g.r.name}${g.best ? `, best ${num(g.best)} ${LADDERS[g.id][1]}` : ''}</span><i><b style="width:${n === RANKS ? 100 : n ? Math.min(100, (g.best - lo) / (up - lo) * 100) : 0}%"></b></i><small>${g.r.next}</small></div><button class="btn alt" data-go="${g.id}" aria-label="Play ${g.name}">Play</button></div>`; }).join('')}</div>
    <h3 class="lk">All ranks</h3>
    <ol class="ladder">${[...TIERS.keys()].reverse().concat(-1).map(row).join('')}</ol></div>`;
  },
  profile() {
    const crew = players.map(id => { const s = peek(id), on = id === cur; return `<div class="pl"><button data-player="${id}" aria-pressed="${on}">${hero(s.set.hero)}<b>${esc(s.set.name || 'New player')}</b><small>${on ? 'Playing now' : s.xp ? 'Level ' + Math.floor((1 + Math.sqrt(1 + 4 * s.xp / 60)) / 2) : 'New player'}</small></button>${on ? '' : `<button class="rm" data-gone="${id}">Remove</button>`}</div>`; }).join('');
    const l = level(), hits = keysHit(S), miss = Object.values(S.keys).reduce((a, k) => a + k[1], 0), mins = Math.round(Object.values(S.days).reduce((a, b) => a + b, 0) / 60), num = n => n.toLocaleString();
    const got = AWARDS.filter(a => S.aw[a.id]).sort((a, b) => S.aw[b.id] - S.aw[a.id]).slice(0, 4), bosses = STAGES.filter(s => s.boss && S.st[s.id]).length;
    const stats = [['Turbo Ball', [['Matches', S.matches], ['Wins', S.wins], ['Win rate', S.matches ? Math.round(S.wins / S.matches * 100) + '%' : '–'], ['Goals', S.goals], ['Super shots', S.supers]]],
      ['Campaign', [['Stages cleared', doneN(S) + ' / 25'], ['Bosses beaten', bosses + ' / 5'], ['Stars', stars(S) + ' / 75'], ['Characters', [...LEGENDS, ...STARTERS, ...STAGES.map(s => s.hero).filter(Boolean)].filter(owned).length + ' / ' + (LEGENDS.length + 23)], ['Slimes zapped', S.slimes]]],
      ['Typing', [['Correct keys', hits], ['Accuracy', hits ? Math.floor(hits / (hits + miss) * 100) + '%' : '–'], ['Top speed', best(S, 'speed') + ' wpm'], ['Best streak', S.combo + ' keys'], ['Time played', mins < 60 ? mins + ' min' : Math.floor(mins / 60) + ' h ' + mins % 60 + ' min']]]];
    return `<section class="card" style="background:${(BANNERS[S.set.banner] || BANNERS[0])[1]}"><div class="in"><div class="stage3"><div class="floor"></div><div class="pc">${car('empty', PAINTS[S.set.paint][1])}</div><div class="ph">${hero(S.set.hero)}</div></div>
    <div class="plate"><div class="who"><span class="lvl"><small>Level</small>${l}</span><div><h2 id="pname">${esc(S.set.name || 'Player')}</h2><p class="ttl">${TITLES[S.set.title] || TITLES.rookie}</p></div></div>${meter(`${num(xpNow() - levelXp(l))} / ${num(levelXp(l + 1) - levelXp(l))} XP to level ${l + 1}`, (xpNow() - levelXp(l)) / (levelXp(l + 1) - levelXp(l)))}<button class="btn alt" data-v="locker">Change hero or car</button></div></div></section>
    <div class="wrap">${acctPanel()}<section class="players"${acct.name ? ` hidden` : ``}><h3>Players</h3><p>Sharing this ${isIOS ? device : `computer`}? Each player has their own scores, ranks, characters and progress.</p><div class="crew">${crew}${players.length < 8 ? '<div id="addp"><button class="btn alt" data-add="1">Add a player</button></div>' : ''}</div></section><div class="ranks">${gameRanks(S).slice(0, 3).map(({ id: g, best: b, r }) => { return `<article style="--r:${r.t < 0 ? '#4a626b' : TIERS[r.t][1]}"><div class="em">${emblem(r)}</div><div><h3>${LADDERS[g][0]}</h3><p class="rk">${r.name}</p><p>${b ? `Best: ${num(b)} ${LADDERS[g][1]}` : ''}</p><small>${r.next}</small></div></article>`; }).join('')}</div>
    <p style="margin-bottom:16px"><button class="btn alt" data-v="ranks">See all ranks</button></p><div class="career">${stats.map(([t, rows]) => `<section class="panel"><h3>${t}</h3><dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${typeof v === 'number' ? num(v) : v}</dd></div>`).join('')}</dl></section>`).join('')}</div>
    <section class="sub"><h3>Latest awards</h3>${got.length ? `<div class="cards">${got.map(a => `<div>${badge(a.icon, a.tier, 1)}<b>${a.name}</b><small>${a.how}</small></div>`).join('')}</div>` : `<p>None yet. ${isIOS ? 'Get 25 right keys in a row in an arcade game' : 'Clear stage 1'} to earn the first.</p>`}</section>
    <section class="sub panel"><h3>Customise</h3><div class="set"${acct.name ? ` hidden` : ``}><div><span>Player name<small id="nmnow">${esc(S.set.name)}</small></span><button class="btn alt" data-reroll="1">New name</button></div></div>
    <h4>Banner</h4><div class="bans">${BANNERS.map((b, i) => l >= b[2] ? `<button data-set="banner" data-val="${i}" aria-pressed="${S.set.banner === i}"><i style="background:${b[1]}"></i>${b[0]}</button>` : `<div><i style="background:${b[1]}"></i>Level ${b[2]}</div>`).join('')}</div>
    <h4>Title</h4><div class="titles">${Object.entries(TITLES).map(([id, t]) => { const a = AWARDS.find(x => x.id === id); return !a || S.aw[id] ? `<button data-set="title" data-val="${id}" aria-pressed="${S.set.title === id}">${t}</button>` : `<div>${t}<small>${a.how}</small></div>`; }).join('')}</div></section></div>`;
  },
  locker() {
    const card = (id, n) => { const o = owned(id); return o ? `<button data-set="hero" data-val="${id}" aria-pressed="${S.set.hero === id}" style="--r:${rarity(id)[1]}">${hero(id)}<b>${HEROES[id].n}</b>${HEROES[id].w ? `<small>${HEROES[id].w}</small>` : ''}<small class="rar">${rarity(id)[0]}</small></button>` : `<div class="off">${hero(id)}<b>${HEROES[id].n}</b><small>${HEROES[id].l ? `Reach level ${HEROES[id].l}` : `Clear stage ${n}${isIOS ? ` on a computer` : ``}`}</small></div>`; };
    return `<div class="wrap"><h2>Locker</h2><p class="lead">Pick your character. All-stars unlock as you level up. Clear stages${isIOS ? ` on a computer` : ``} to unlock story heroes.</p><h3 class="lk">All-stars</h3><div class="cards">${LEGENDS.map(id => card(id)).join('')}</div><h3 class="lk">Story heroes</h3><div class="cards">${STARTERS.map(s => card(s)).join('')}${STAGES.filter(s => s.hero).map(s => card(s.hero, s.n + 1)).join('')}</div>
    <section class="sub paints"><h3>Rocket car</h3><div class="cards">${PAINTS.map((p, i) => level() >= p[2] ? `<button data-set="paint" data-val="${i}" aria-pressed="${S.set.paint === i}">${car(S.set.hero, p[1])}<b>${p[0]}</b></button>` : `<div class="off">${car(S.set.hero, '#9fb0bb')}<b>${p[0]}</b><small>Reach level ${p[2]}</small></div>`).join('')}</div></section></div>`;
  },
  awards() {
    return `<div class="wrap"><h2>Awards</h2><p class="lead">${Object.keys(S.aw).length} of ${AWARDS.length} won, with ${stars(S)} of 75 stars.${isIOS ? ` Stage, boss, star and hero awards are won in the campaign, on a computer.` : ``}</p><div class="cards">${[...AWARDS].sort((a, b) => !!S.aw[b.id] - !!S.aw[a.id]).map(a => { const on = S.aw[a.id], [h, n] = a.c(S); return `<div class="${on ? '' : 'off'}">${badge(a.icon, a.tier, on)}<b>${a.name}</b><small>${a.how}</small>${on || n < 2 ? '' : meter(`${Math.min(h, n).toLocaleString()} / ${n.toLocaleString()}`, h / n)}</div>`; }).join('')}</div></div>`;
  },
  grown() {
    const l = S.log.slice(-20), rec = S.log.slice(-10), max = Math.max(10, ...l.map(x => x.wpm)), avg = rec.length ? Math.round(rec.reduce((a, x) => a + x.acc, 0) / rec.length) + '%' : '–';
    const total = Math.round(Object.values(S.days).reduce((a, b) => a + b, 0) / 60), bad = Object.entries(S.keys).filter(([, v]) => v[0] + v[1] > 4).map(([k, v]) => [k, v[1] / (v[0] + v[1])]).sort((a, b) => b[1] - a[1]).filter(x => x[1] >= .01).slice(0, 8);
    return `<div class="wrap"><h2>Parents and settings</h2><p class="lead">Ten minutes most days beats an hour at the weekend. Praise accuracy first: speed follows once the fingers know where to go.</p>
    <div class="figs"><div><b>${Math.floor(today() / 60)}</b>minutes today</div><div><b>${total}</b>minutes in all</div><div><b>${streak()}</b>days in a row</div><div><b>${avg}</b>correct lately</div><div><b>${isIOS ? `${thumbsDone()}/${THUMBS.length}` : `${doneN(S)}/25`}</b>${isIOS ? `lessons done` : `stages cleared`}</div></div>
    <section class="sub panel"><h3>Words a minute, last ${l.length || 20} rounds</h3>${l.length ? `<div class="chart">${l.map(x => `<span title="${x.acc}% correct">${x.wpm}<i style="height:${x.wpm / max * 80}%"></i></span>`).join('')}</div>` : `<p>Nothing to show until the first ${isIOS ? 'arcade game' : 'stage'} is played.</p>`}</section>
    <section class="sub panel"><h3>Keys missed most</h3>${bad.length ? bad.map(([k, r]) => `<div class="meter" style="max-width:none;margin-bottom:8px"><span>${esc(keyName(k))}: missed ${Math.round(r * 100)}% of the time</span><i><b style="width:${Math.max(2, r * 100)}%;background:var(--hot)"></b></i></div>`).join('') : '<p>No missed keys yet.</p>'}</section>
    <section class="sub panel"><h3>Settings</h3><div class="set">${isIOS ? `<div><span>Background</span>${seg('bg', Object.entries(WORLDS).map(([k, w]) => [k, w[0]]))}</div><div class="pickbg"><span>Difficulty</span>${seg("easy", [[false, "Normal"], [true, "Easy"]])}</div>` : ''}
    <div><span>Daily goal</span>${seg('goal', [[5, '5 min'], [10, '10 min'], [15, '15 min'], [20, '20 min']])}</div><div><span>Stage length</span>${seg('len', [[0, 'Short'], [1, 'Normal'], [2, 'Long']])}</div>
    <div><span>On-screen keyboard<small>Blank keys are a good next step once letters feel familiar.</small></span>${seg('help', [['full', 'Letters'], ['blank', 'Blank keys'], ['none', 'Hidden']])}</div><div><span>Sound</span>${seg('sound', [[true, 'On'], [false, 'Off']])}</div>
    <div><span>Difficulty<small>In Easy, 15 right keys in a row win back a life in the campaign.</small></span>${seg('easy', [[false, 'Normal'], [true, 'Easy']])}</div>
    <div><span>Stages</span>${seg('all', [[false, 'Unlock in order'], [true, 'All open']])}</div>
    <div><span>Where progress is saved<small>${me() ? `On this ${isIOS ? device : `computer`}, and in your account.` : `Only in this browser, on this ${isIOS ? device : `computer`}.`} <a href="privacy.html">Privacy</a></small></span></div><div><span>Delete everything<small>${me() ? `Logs out and removes every player from this ${isIOS ? device : `computer`}. The progress in the account stays there until you delete the account.` : `Removes every player on this ${isIOS ? device : `computer`}, with their scores and awards. It can’t be undone.`}</small></span><button class="btn alt" id="wipe">Delete everything</button></div></div></section></div>`;
  }
};
const PAGEBG = { home: '#0d2027', about: '#0d2027', thumbs: '#0d2027', map: '#2b0c14', arcade: '#14504a', profile: '#0d2027', ranks: '#0d2027', locker: '#1d3b4d', awards: '#5c2a1c', grown: '#0d2027' };
const paintWho = () => { paintAuth(); paintAdmin(); $('#who').innerHTML = `<span>${esc(acct.name || S.set.name || 'Player')}</span><small>${players.length > 1 ? 'Switch player' : me() ? 'Your profile' : 'Guest'}</small>`; };
function swap(id) { if (id === cur) return; $('#toasts').textContent = ''; switchPlayer(id); show('map', true); if (!S.set.ready) welcome(); }
$('#who').onclick = () => show('profile', true);
$('#bar h1').onclick = () => show('home', true);
function show(v, top) {
  if (isIOS && v === 'map') v = 'thumbs';
  paintWho(); view = v; main.className = 'page'; main.innerHTML = V[v]() + '<footer class="foot"><button data-v="about">About</button><button data-v="grown">Parents and settings</button><a href="privacy.html">Privacy</a></footer>'; applyWorld(); document.body.style.background = world() === 'lands' ? PAGEBG[v] : WORLDS[world()][1];
  document.querySelectorAll('#nav button').forEach(b => b.dataset.v === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  if (top) scrollTo(0, 0);
  if (v === 'map' && !top) $('.node.now')?.scrollIntoView({ block: 'center' });
}
$('#nav').onclick = e => { const v = e.target.dataset.v; if (v) show(v, true); };
main.onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.v) return show(d.v, true);
  if (d.tut) return ready(tutorial);
  if (d.player) return swap(d.player);
  if (d.gone) { if (!d.sure) { d.sure = 1; b.textContent = 'Press again to remove'; return; } removePlayer(d.gone); return show('profile'); }
  if (d.acct) return d.acct === 'signup' || d.acct === 'login' ? acctBox(d.acct) : acctAct(d.acct, b);
  if (d.add) return swap(addPlayer());
  if (d.reroll) { setOpt('name', newName()); $('#nmnow').textContent = $('#pname').textContent = S.set.name; return paintWho(); }
  if (d.play && isIOS) return ready(Object.assign(nextThumb, { game: 1 }));
  if (d.thumb) return ready(Object.assign(() => thumbLesson(+d.thumb), { game: 1 }));
  if (d.play) return ready(() => startStage(nextStage()));
  if (d.stage) return ready(() => startStage(S.set.ready && unlocked(+d.stage) ? STAGES[+d.stage] : nextStage()));
  if (d.go) { const g = GAMES.find(g => g[0] === d.go); return g ? ready(Object.assign(() => g[3](), { game: 1 })) : startStage({ ...STAGES[topStage()], boss: null, hero: null }, trickyLines(tricky(), topStage(), 5)); }
  if (d.set) { const v = d.val; setOpt(d.set, v === 'true' ? true : v === 'false' ? false : /^\d+$/.test(v) ? +v : v); const y = scrollY; show(view); scrollTo(0, y); main.querySelector(`[data-set="${d.set}"][data-val="${v}"]`)?.focus({ preventScroll: true }); return; }
  if (b.id === 'wipe') { if (!d.sure) { d.sure = 1; b.textContent = 'Press again to delete'; return; } if (me()) return acctAct('out', b, true); eraseAll(); show('home', true); }
};
function welcome(then) {
  let who = 'striker', start = 0, easy = S.set.easy, name = acct.name || S.set.name || newName();
  modal.innerHTML = `<div class="box" id="welcome" role="dialog" aria-modal="true" aria-label="Welcome"><h2>KeyBlitz 1.0</h2><p>${isIOS ? `Nine lessons and ${GAMES.length} arcade games. Pick your character to start.` : `Five bosses. Twenty locked heroes. Your keyboard is the only weapon.`}</p>
  <div class="pick"><span>You are</span><b id="wn" aria-live="polite">${name}</b><button class="btn alt" id="again"${acct.name ? ` hidden` : ``}>Another name</button></div>
  <div class="cards" data-g="hero">${[...STARTERS, LEGENDS[0]].map((p, i) => `<button data-v="${p}" aria-pressed="${!i}">${hero(p)}${HEROES[p].n}</button>`).join('')}</div>
  <div class="opts" data-g="start"><button data-v="0" aria-pressed="true">I hunt for each key</button><button data-v="5" aria-pressed="false">I know the home row (ASDF JKL;)</button><button data-v="18" aria-pressed="false">I can type without looking</button></div>
  <div class="opts" data-g="easy"><button data-v="0" aria-pressed="true">Normal: 10 lives</button><button data-v="1" aria-pressed="false">Easy: win lives back for 15 right keys in a row</button></div>
  <button class="btn" id="begin">Start</button><p class="tip1">No keyboard? Tap the keys on the screen. To learn real touch typing, use a computer.</p><p id="wlog"${acct.on && !me() ? `` : ` hidden`}>Have an account? <button id="wl">Log in</button></p></div>`;
  modal.hidden = false;
  modal.querySelectorAll('[data-g]').forEach(g => g.onclick = e => { const b = e.target.closest('button'); if (!b) return; g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); g.dataset.g === 'hero' ? who = b.dataset.v : g.dataset.g === 'easy' ? easy = b.dataset.v === '1' : start = +b.dataset.v; });
  $('#wl').onclick = () => acctBox('login');
  $('#again').onclick = () => { $('#wn').textContent = name = newName(); };
  $('#begin').onclick = () => { S.set = { ...S.set, name, hero: who, start, easy, ready: true, t: Date.now() }; save(); modal.hidden = true; if (!then) show('map', true); if (!then || !then.game) { if (!isIOS && !start && !S.tut) return tutorial(); } then?.(); };
}
lastLevel = level(); show('home', true); startAcct();
