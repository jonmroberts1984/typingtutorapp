// Tutorial: a guided first run with no lives. Your own character does the talking.
const LESSONS = [
  { say: () => `Hi${S.set.name ? ' ' + esc(S.set.name) : ''}! In this game, typing is your controller. Tap the <b>space bar</b> with your thumb to begin.`, text: ' ' },
  { say: () => 'Feel the little bumps on <b>F</b> and <b>J</b>? They tell your hands where home is. Rest your pointer fingers there, then press each one.', text: 'fj' },
  { say: () => 'Now rest your other fingers along the same row. This is the <b>home row</b>. Press each key with the finger that lights up.', text: 'asdfjkl;' },
  { say: () => 'Every finger has its own colour, and its keys match. Reach up for a key, then go straight back home.', text: 'frfjuj' },
  { say: () => 'Time for real words. Keep your eyes up here and trust your fingers. Your thumb does the spaces.', text: 'ask a sad lad' },
  { say: () => 'Now make a mistake on purpose. Press any <b>wrong</b> key and watch the hearts.', text: 'f', oops: 1 },
  { say: () => 'That slime is blocking the road! Every correct key hits it. Slow and right beats fast and wrong.', text: 'a flask falls', foe: 1 }
];
function tutorial() {
  const T = new Tally(), help = S.set.help; let n = -1, i = 0, hearts = LIVES, wait = 0, timer = 0;
  S.set.help = 'full'; const kb = board(); S.set.help = help; // the lesson needs the keyboard, whatever the setting says
  open({
    t: T, stop: () => clearTimeout(timer),
    key(c) {
      const l = LESSONS[n]; if (wait || (c === ' ' && i === 0 && l.text !== ' ')) return;
      if (l.oops) {
        if (c === l.text) return bubble('That one was right! Try any key except <b>F</b>.');
        hearts--; $('#lv').innerHTML = livesRow(hearts); sound('miss'); anim('#runner', 'hit');
        bubble('See? One heart gone. You get <b>10 hearts</b> in a run. Lose them all and the run is over, so take your time.'); return next(4200);
      }
      const want = l.text[i], el = cell(i);
      if (c !== want) { T.wrong(want); el.classList.remove('bad'); void el.offsetWidth; el.classList.add('bad'); return coach(want, true); }
      T.good(c); el.className = 'c done'; i++;
      if (l.foe) { sound('kick'); anim('#foe', 'hit'); anim('#runner', 'lunge'); $('.bossbar b', playEl).style.width = (1 - i / l.text.length) * 100 + '%'; }
      if (i < l.text.length) return mark();
      light(); sound('word'); if (l.foe) $('#foe').innerHTML = '<div class="boom" style="width:100%;height:100%"></div>'; bubble(pick(['Nice!', 'Perfect!', 'You got it!', 'Great typing!'])); next(l.foe ? 1100 : 900);
    }
  }, `${topBar('Tutorial', `<span class="n" id="stp"></span><span id="lv"></span>`)}
  <div class="scene tut"><div class="grass"></div>${backdrop(0)}<div class="act" id="runner" style="left:12%">${hero(S.set.hero)}</div><div class="say" aria-live="polite"></div><div class="act" id="foe" style="left:88%" hidden>${slime('#6fc23c')}</div><div class="bossbar" hidden><span>Slime</span><i><b style="width:100%"></b></i></div></div>
  <div class="desk"><p class="coach"></p><div class="text"></div><p class="skip"><button id="skip">Skip this step</button></p>${kb}</div>`, { sk: '#f08a5d', gr: REGIONS[0].ground, pg: '#10252c', r: 0 });
  stash = null; // the tutorial always counts
  const anim = (s, c) => { const e = $(s, playEl); e.classList.remove(c); void e.offsetWidth; e.classList.add(c); };
  const bubble = h => { $('.say', playEl).innerHTML = h; };
  const mark = () => { const c = LESSONS[n].text[i]; cell(i).classList.add('cur'); light(c); coach(c); };
  const next = ms => { wait = 1; clearTimeout(timer); timer = setTimeout(step, ms); };
  function step() {
    if (++n >= LESSONS.length) return end(); const l = LESSONS[n]; i = 0; wait = 0;
    $('#stp').textContent = `${n + 1} of ${LESSONS.length}`; $('#lv').innerHTML = n > 4 ? livesRow(hearts) : ''; bubble(l.say());
    $('#foe').hidden = $('.bossbar', playEl).hidden = !l.foe; drawText($('.text', playEl), l.oops ? '' : l.text);
    if (l.oops) { light(); $('.coach').textContent = 'No lives are lost for real in the tutorial.'; } else mark();
  }
  $('#skip').onclick = e => { e.target.blur(); clearTimeout(timer); step(); };
  function end() {
    if (!S.tut) S.xp += 40; S.tut = 1; finish(); sound('win'); confetti(); award(); save(); view = 'map';
    result({ pic: hero(S.set.hero), title: 'You’re ready!', figs: [[T.acc + '%', 'correct'], [T.hit, 'keys typed']], note: 'Clear stages on the Map to learn new keys. Play the Arcade for high scores and ranks. Pick your character in the Locker.', go: ['Play stage ' + (nextStage().n + 1), () => startStage(nextStage())], alt: ['Tutorial again', tutorial] });
  }
  step();
}
