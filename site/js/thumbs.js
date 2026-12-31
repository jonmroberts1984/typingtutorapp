// Lessons for the keyboard built into iPhones and iPads. They use the device's own keyboard, and show only there.
const isPad = /iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1); // Safari on an iPad says it is a Mac
const isIOS = isPad || /iPhone|iPod/.test(navigator.userAgent), device = isPad ? 'iPad' : 'iPhone', NUM = isPad ? '.?123' : '123';
const THUMBS = [
  { id: 'letters', name: isPad ? 'Two hands' : 'Two thumbs', tip: isPad ? 'Lay the iPad flat, or prop it up a little. Your left hand types the left half and your right hand types the right half.' : 'Hold the iPhone in both hands. Your left thumb types the left half and your right thumb types the right half.', say: ['we go', 'big fun', 'jump high', 'game time', 'quick pizza'] },
  { id: 'words', name: 'Words and spaces', tip: isPad ? 'Tap the space bar with a thumb. Look at the word box, not at your fingers, as soon as you can.' : 'Tap the space bar with whichever thumb is free. Look at the word box, not at your thumbs, as soon as you can.', say: ['the red car', 'my cat can jump', 'we like to play', 'one more big win'] },
  { id: 'caps', name: 'Capital letters', tip: 'Tap Shift, the up arrow, then the letter. It turns itself off after one letter. Tap it twice quickly for all capitals.', say: ['Max', 'I like Mars', 'Robin and Alice', 'GO TEAM'] },
  { id: 'stops', name: 'Periods and commas', tip: isPad ? 'The comma and period are beside M. Shortcut: tap the space bar twice after a word to get a period.' : 'Shortcut: tap the space bar twice after a word to get a period. The comma is behind the 123 key.', say: ['We won.', 'Go left. Go right.', 'red, blue, green', 'I ran, then I hid.'] },
  { id: 'numbers', name: 'Numbers', tip: `Tap ${NUM} at the bottom left to see the numbers. Tap ABC to go back to letters.`, say: ['7', '10 9 8', 'level 25', '3 goals in 12 games'] },
  { id: 'marks', name: 'Questions and shouts', tip: `The ? ! and ’ are ${isPad ? 'near the comma and period, or' : ''} behind the ${NUM} key.`, say: ['Yes!', 'Who won?', "It's my turn!", "Can't catch me!"] },
  { id: 'symbols', name: 'Symbols', tip: isPad ? `Symbols are behind ${NUM}. There’s a second page of them behind the #+= key.` : 'Tap 123 for the first page of symbols, then #+= for the second page.', say: ['10 + 5 = 15', '50% off', 'me & you', '(top secret)', '#1 player'] },
  { id: 'fix', name: 'Fix a mistake', tip: 'Press and hold the space bar, then slide to move the cursor. Stop just after the wrong letter, delete it and type the right one.', fix: 1, say: [['I love gomes', 'I love games'], ['The dragin is red', 'The dragon is red'], ['We wun the match', 'We won the match']] },
  { id: 'all', name: 'Put it together', tip: 'Everything in one go. Take your time: a careful message beats a fast one.', say: ['Hi! Are you ready?', "Let's meet at 4.", 'I scored 3 goals, and we won!', 'See you soon. Bring 2 snacks!'] }
];
// how to find one character on this device's keyboard
function whereIs(c) {
  if (c === ' ') return 'Tap the space bar'; if (/[A-Z]/.test(c)) return `Tap Shift, then ${c}`;
  if (/[a-z]/.test(c)) return `Tap ${c.toUpperCase()} with your ${'qwertasdfgzxcv'.includes(c) ? 'left' : 'right'} ${isPad ? 'hand' : 'thumb'}`;
  const n = c === "'" ? '’ (apostrophe)' : c === '.' ? '. (period)' : c === ',' ? ', (comma)' : c;
  if (isPad && ',.'.includes(c)) return `Tap ${n}, beside M`; if (isPad && '!?'.includes(c)) return `Tap Shift, then ${c}, beside M`;
  return `Tap ${NUM}, ${!isPad && '#%+='.includes(c) ? 'then #+=, ' : ''}then ${n}`;
}
const thumbsDone = () => THUMBS.filter(l => S.ios[l.id]).length;
function thumbsPage() {
  return `<div class="wrap"><h2>${device} keyboard</h2><p class="lead">Nine short lessons for the keyboard on your ${device} screen: ${isPad ? 'both hands' : 'two thumbs'}, capitals, numbers, symbols and fixing mistakes. </p>
    <ol class="lessons">${THUMBS.map((l, i) => `<li><button data-thumb="${i}"><i>${i + 1}</i><span><b>${l.name}</b><small>${S.ios[l.id] ? '' : 'Not played yet'}</small></span>${S.ios[l.id] ? starRow(S.ios[l.id]) : ''}</button></li>`).join('')}</ol></div>`;
}
const straight = s => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\u00a0/g, ' ');
function thumbLesson(i) {
  const l = THUMBS[i]; let n = 0, slips = 0, was = '', want = '', busy = false;
  open(null, `${topBar(l.name, `<span class="n" id="tn"></span>`)}<div class="thumbs"><p class="ttip">${esc(l.tip)}</p><p class="ttext" id="tt"></p><input id="tin" type="text" aria-label="Type here" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="done"><p class="thint" id="th" aria-live="polite"></p></div>`, { pg: '#10252c' });
  const box = $('#tin'), same = v => { let k = 0; while (k < v.length && v[k] === want[k]) k++; return k; };
  const paint = v => {
    const k = same(v), slip = k < v.length && !(v.length === k + 1 && v[k] === ' ' && want[k] === '.'); // the first of two spaces that make a period
    $('#tt').innerHTML = `<span class="ok">${esc(want.slice(0, k))}</span><span class="${slip ? 'no' : 'at'}">${esc(want[k] || '')}</span>${esc(want.slice(k + 1))}`;
    $('#th').textContent = l.fix ? (slip || v.length < want.length ? `Change it to: ${want}` : '') : slip ? `Oops. Tap Delete${v.length - k > 1 ? ` ${v.length - k} times` : ''}, then try again.` : k < want.length ? whereIs(want[k]) : ''; return slip;
  };
  const next = () => { const s = l.say[n]; want = l.fix ? s[1] : s; box.value = was = l.fix ? s[0] : ''; $('#tn').textContent = `${n + 1} of ${l.say.length}`; paint(was); };
  box.oninput = () => {
    if (busy) return; const v = straight(box.value), slip = paint(v);
    if (slip && !l.fix && v.length > was.length && same(was) === was.length) { slips++; sound('miss'); } else sound('key');
    was = v; if (v.trimEnd() !== want) return;
    n++; if (!l.fix) dailyKeys(want.length, slip ? 0 : want.length); sound('word'); if (n < l.say.length) { busy = true; return setTimeout(() => { busy = false; if (document.contains(box)) next(); }, 350); }
    const stars = slips < 2 ? 3 : slips < 6 ? 2 : 1, first = !S.ios[l.id]; S.ios[l.id] = Math.max(S.ios[l.id] || 0, stars); if (first) S.xp += 20; box.blur(); finish(); award(); sound('win'); confetti();
    result({ pic: hero(S.set.hero), title: 'Lesson done!', stars, figs: l.fix ? [[l.say.length, 'fixed']] : [[slips, slips === 1 ? 'slip' : 'slips']], note: thumbsDone() === THUMBS.length ? `You’ve finished every ${device} lesson!` : 'Good typing. Ready for more?', go: THUMBS[i + 1] ? ['Next lesson', () => thumbLesson(i + 1)] : null, alt: ['Play again', () => thumbLesson(i)] });
  };
  box.onkeydown = e => { if (e.key === 'Enter') e.preventDefault(); };
  next(); box.focus({ preventScroll: true }); box.setSelectionRange(box.value.length, box.value.length);
}
// On these devices the lessons are the only course: the campaign, which teaches a real keyboard, is for computers
if (isIOS) { setTap(true); document.body.classList.add('ios'); $('#nav [data-v=map]').outerHTML = `<button data-v="thumbs">Lessons</button>`; }
const nextThumb = () => { const i = THUMBS.findIndex(l => !S.ios[l.id]); return i < 0 ? show('thumbs', true) : thumbLesson(i); };
const thumbsCard = () => !isIOS ? '' : `<section><h3>Lessons</h3><button class="camp thumbc" data-v="thumbs"><span><b>${device} keyboard lessons</b><small>Learn to type on the screen with ${isPad ? 'both hands' : 'two thumbs'}. ${thumbsDone() ? `${thumbsDone()} of ${THUMBS.length} done.` : 'Nine short lessons.'}</small></span></button></section>`;
