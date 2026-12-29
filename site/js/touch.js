// iPhone, iPad and other touch screens: the keyboard on screen can be tapped, for anyone without a real one attached.
const setTap = on => document.body.classList.toggle('tap', on), tapping = () => document.body.classList.contains('tap');
setTap(matchMedia('(hover:none) and (pointer:coarse)').matches);
addEventListener('keydown', e => { if (!isIOS && e.isTrusted && e.key.length === 1 && !e.target.closest?.('input')) setTap(false); }, true); // a real keyboard: back to the usual layout
let shift = false, tapped = false; // tapped: this round has been played on the screen, so its score is kept apart
const setShift = on => { shift = on; playEl.querySelectorAll('[data-k^=Shift]').forEach(k => k.classList.toggle('held', on)); };
const UP = Object.fromEntries(Object.entries(SHIFTED).map(([a, b]) => [b, a]));
playEl.addEventListener('pointerdown', e => {
  const k = e.target.closest('.kb [data-k]'); if (!k || !game) return; e.preventDefault(); if (e.pointerType === 'touch') setTap(true);
  if (paused) return; const c = k.dataset.k;
  if (c.startsWith('Shift')) return setShift(!shift);
  if (c === 'Back') return game.back?.(); if (c.length > 1) return;
  const ch = shift ? UP[c] || c.toUpperCase() : c; setShift(false); tapped = true; press(ch);
});
// Safari lets sound start only at the end of a touch, and stops it when the page is left
for (const t of ['touchend', 'click']) addEventListener(t, () => { if (S.set.sound) try { ac = ac || new AudioContext(); if (ac.state !== 'running') ac.resume(); } catch { } }, { passive: true });
// numbers show only once a stage needs them, so the letters can be bigger
const fitKeys = g => { playEl.classList.toggle('nonum', isIOS || (topStage() < 20 && S.set.letters !== 'all')); playEl.classList.toggle('hasback', !!g?.back); shift = false; tapped = isIOS; };
