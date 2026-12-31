// Stages, words, sentences, awards. Stage ids (s1..s25) and award ids are saved in progress: never change them.
const REGIONS = [
  { name: 'Stormwatch Plains', sky: '#f08a5d', ground: '#2f7d6b', dark: '#174a45', path: '#d8c08a', boss: 'slime' },
  { name: 'Hollow Woods', sky: '#2f7d6b', ground: '#14504a', dark: '#08302f', path: '#a99a6c', boss: 'tree' },
  { name: 'Sunken Desert', sky: '#14504a', ground: '#c96f2e', dark: '#7a3a12', path: '#f0cf96', boss: 'mummy' },
  { name: 'Frost Peaks', sky: '#c96f2e', ground: '#5fa9c4', dark: '#1d5877', path: '#e6f7fb', boss: 'golem' },
  { name: 'Ember Citadel', sky: '#5fa9c4', ground: '#5c1c28', dark: '#2b0c14', path: '#ff9a4d', boss: 'dragon' }
];
const BOSSES = {
  slime: 'The Ooze King', tree: 'Old Grumblebark', mummy: 'King Dustwrap', golem: 'Frostbite the Golem', dragon: 'Cinder the Dragon'
};
const STAGES = [
  { keys: 'fj', hero: 'ninja', tip: 'Rest your pointer fingers on F and J. Feel the little bumps? They tell you where home is.' },
  { keys: 'dk', hero: 'keeper', tip: 'Middle fingers go on D and K, right next to F and J.' },
  { keys: 'sl', hero: 'builder', tip: 'Ring fingers go on S and L. They feel weak at first. That goes away.' },
  { keys: 'a;', hero: 'knight', tip: 'Pinkies go on A and ; and now all eight fingers are home.' },
  { boss: 'slime', keys: 'asdfjkl;', tip: 'Every word you finish is a hit. Every wrong key costs a life, so go steady.' },
  { keys: 'gh', hero: 'archer', tip: 'Stretch your pointer fingers inwards for G and H, then go straight back home.' },
  { keys: 'ei', hero: 'wizard', tip: 'Middle fingers reach up for E and I.' },
  { keys: 'ru', hero: 'viking', tip: 'Pointer fingers reach up for R and U.' },
  { keys: 'ty', hero: 'druid', tip: 'Pointer fingers reach up and inwards for T and Y.' },
  { boss: 'tree', keys: 'gheiruty', tip: 'Eyes on the words, not on your hands. Your fingers know the way.' },
  { keys: 'wo', hero: 'pirate', tip: 'Ring fingers reach up for W and O.' },
  { keys: 'qp', hero: 'explorer', tip: 'Pinkies reach up for Q and P.' },
  { keys: 'vm', hero: 'robot', tip: 'Pointer fingers reach down for V and M.' },
  { keys: 'bn', hero: 'rider', tip: 'B is a long stretch for your left pointer finger. N is an easy one for the right.' },
  { boss: 'mummy', keys: 'woqpvmbn', tip: 'The mummy is slow, so you can be too. Slow and correct beats fast and wrong.' },
  { keys: 'c,', hero: 'boarder', tip: 'Middle fingers reach down for C and the comma.' },
  { keys: 'x.', hero: 'astro', tip: 'Ring fingers reach down for X and the period.' },
  { keys: 'z/', hero: 'icemage', tip: 'Pinkies reach down for Z and the slash. That is the whole alphabet!' },
  { keys: '', caps: true, hero: 'hockey', tip: 'For a capital, hold Shift with the opposite pinky, tap the letter, then let go.' },
  { boss: 'golem', keys: 'c,x.z', tip: 'Every letter you know is in this fight.' },
  { keys: "?!'", phrases: true, hero: 'samurai', tip: 'Shift helps with ? and ! too. The apostrophe is right beside your pinky.' },
  { keys: '12345', digits: true, hero: 'superhero', tip: 'Left hand climbs up two rows for 1 to 5. Come home after every number.' },
  { keys: '67890', digits: true, hero: 'cyber', tip: 'Right hand climbs up for 6 to 0.' },
  { keys: '', sentences: true, hero: 'champion', tip: 'Real sentences now. Read a word ahead while your fingers catch up.' },
  { boss: 'dragon', keys: '', sentences: true, tip: 'The last battle. Sit up, eyes on the words, and trust your fingers.' }
].map((s, i) => ({ ...s, id: 's' + (i + 1), n: i, region: Math.floor(i / 5) }));

const WORDS = (`dad sad ask all fall lad salad flask add adds falls asks alas salads flasks a
gas had has half glad flag hall glass dash flash hill shall
he she kid kids side like life field dish hide slide ride hedge keg legs leg egg eggs shield lake ideal
feel seed seeds deal idea shed desk hides fields slides jade glide rug hug gulf
red run rug ride fur urge rush fire jar jars dragon rider user sugar fur hurdle girl hard guard largest reader fresh
tree try yes yet day they the that this year yard street track light right night fight shy guest quest treasure safety study
win wow how who two low slow row grow world would goal goals gold show throw follow tower water sword word words forest
play player help jump jumps quiet quick quite park pitch top stop step spot speed sprint pass kept leap opposite
move movie victory very river over give save saves dive mud map me my game games team match monster home master volley
ball boot run win ninja nine ten moon sun sunny loot bonus button build builder bridge banana robot begin night brave battle boss number been open turn
car cars cave code click class coach corner cross score scores soccer cup champion castle cute catch kick kicks attack defence rocket coin coins chest crystal magic
box six next fix mix extra exit axe pixel expert boxes explore taxi
zip zap zone zoom prize puzzle size maze zigzag blaze frozen amaze
goalkeeper
level power key keys unlock hero hearts heart arrow potion lantern helmet cape secret island adventure
turbo boost wheel engine drift race racer bounce spin flip crash garage
friend happy funny smile laugh story school lunch pizza noodle cookie apple orange summer winter snow storm thunder rainbow
skill skills rally relay trophy medal final winner league header striker keeper tackle dribble corner pitch jersey referee penalty
knight wizard ninja pirate viking robot samurai archer armour gauntlet dungeon tower temple bridge village kingdom
block blocks craft pickaxe respawn lobby combo bonus turbo nitro rocket orbit planet galaxy comet laser gadget puzzle zigzag wizards extra vortex hex exact`)
  .split(/\s+/).filter((w, i, a) => w !== 'sheikh' && a.indexOf(w) === i);
const NAMES = 'Sam Max Leo Mia Zoe Ben Kate Jack Finn Ruby Adam Lily Owen Emma Hugo Nora Paris London Canada Brazil Japan Egypt Rome Texas Monday Friday April July'.split(' ');
const PHRASES = ["What a save!", "Is it a trap?", "Let's go!", "It's a goal!", "Who's there?", "Don't stop!", "We can't lose!", "That's my sword!", "Can robots swim?", "You're fast!", "Where's the key?", "He's got it!", "Look out!", "Ready? Go!", "Isn't it fun?", "I'm on a roll!"];
const SENTENCES = [
  'The knight ran over the hill.', 'A soccer match lasts ninety minutes.', 'She kicked the ball into the top corner.', 'The wizard hid the map in his hat.',
  'The hero found a golden key.', 'You have three lives left.', 'We won the match in the last minute.', 'Slow and steady fingers win the race.',
  'My rocket car can fly over the goal.', 'The robot needs a new battery.', 'The dragon guards a chest of gold.', 'Three goals by one player is a hat trick.',
  'Pass the ball, then run into space.', 'Light is the fastest thing we know of.', 'I built a tall tower by the lake.', 'The goalkeeper made an amazing save.',
  'Pack my box with five dozen jugs of milk.', 'Jupiter is the biggest planet.', 'The bridge will open at midnight.', 'Every hero starts at level one.'
];
const STARTERS = ['striker', 'scout', 'racer'];
const OLD_HEROES = {'puppy': 'striker', 'kitten': 'scout', 'frog': 'racer', 'bunny': 'ninja', 'pig': 'keeper', 'hamster': 'builder', 'sheep': 'knight', 'fox': 'archer', 'raccoon': 'wizard', 'owl': 'viking', 'bear': 'druid', 'lion': 'pirate', 'zebra': 'explorer', 'elephant': 'robot', 'monkey': 'rider', 'penguin': 'boarder', 'polar': 'astro', 'wolf': 'icemage', 'leopard': 'hockey', 'redpanda': 'samurai', 'tiger': 'superhero', 'panda': 'cyber', 'dragonet': 'champion'}; // saves from the first version
const PAINTS = [['Red', '#e8402a', 1], ['Blue', '#1f7ae0', 2], ['Yellow', '#ffcc1f', 4], ['Mint', '#22b795', 6], ['Black', '#2a2f3a', 9], ['Gold', '#d99a12', 13]];

// c(state) => [have, need]
const stars = s => Object.values(s.st).reduce((a, x) => a + x.stars, 0);
const doneN = s => STAGES.filter(x => s.st[x.id]).length;
const best = (s, g) => (s.hi[g] || []).reduce((a, x) => Math.max(a, x.s), 0);
const keysHit = s => Object.values(s.keys).reduce((a, k) => a + k[0], 0);
const boss = i => s => [s.st['s' + i] ? 1 : 0, 1];
const AWARDS = [
  ['tut', 'Trained up', 'Finish the tutorial', 'star', 0, s => [s.tut, 1]],
  ['first', 'Player one', 'Clear your first stage', 'chest', 0, s => [doneN(s), 1]],
  ['perfect', 'Not one slip', 'Finish a stage with 100% accuracy', 'star', 2, s => [Object.values(s.st).some(x => x.acc >= 100) ? 1 : 0, 1]],
  ['stars15', 'Star power', 'Earn 15 stars', 'star', 0, s => [stars(s), 15]],
  ['stars40', 'Constellation', 'Earn 40 stars', 'star', 1, s => [stars(s), 40]],
  ['stars75', 'Flawless campaign', 'Earn all 75 stars', 'star', 2, s => [stars(s), 75]],
  ['boss1', 'Ooze cruise', 'Beat the Ooze King', 'sword', 0, boss(5)],
  ['boss2', 'Timber', 'Beat Old Grumblebark', 'sword', 0, boss(10)],
  ['boss3', 'Under wraps', 'Beat King Dustwrap', 'sword', 1, boss(15)],
  ['boss4', 'Ice breaker', 'Beat Frostbite the Golem', 'sword', 1, boss(20)],
  ['boss5', 'Dragon tamer', 'Beat Cinder the Dragon', 'sword', 2, boss(25)],
  ['combo25', 'On a roll', '25 correct keys in a row', 'flame', 0, s => [s.combo, 25]],
  ['combo75', 'Hot hands', '75 correct keys in a row', 'flame', 1, s => [s.combo, 75]],
  ['combo200', 'Unstoppable', '200 correct keys in a row', 'flame', 2, s => [s.combo, 200]],
  ['wpm10', 'Warming up', 'Reach 10 words a minute in Speed Run', 'bolt', 0, s => [best(s, 'speed'), 10]],
  ['wpm20', 'Sprinter', 'Reach 20 words a minute in Speed Run', 'bolt', 1, s => [best(s, 'speed'), 20]],
  ['wpm35', 'Lightning hands', 'Reach 35 words a minute in Speed Run', 'bolt', 2, s => [best(s, 'speed'), 35]],
  ['goal', 'Match winner', 'Win a game of Turbo Ball', 'ball', 0, s => [s.wins, 1]],
  ['wins10', 'Top of the league', 'Win 10 games of Turbo Ball', 'ball', 1, s => [s.wins, 10]],
  ['hard', 'Giant killer', 'Beat the Pro rival at Turbo Ball', 'ball', 2, s => [s.hardWin, 1]],
  ['wave4', 'Gatekeeper', 'Reach wave 4 in Slime Storm', 'shield', 0, s => [s.wave, 4]],
  ['wave8', 'Fortress', 'Reach wave 8 in Slime Storm', 'shield', 2, s => [s.wave, 8]],
  ['pets10', 'Full squad', 'Unlock 10 heroes', 'chest', 1, s => [STAGES.filter(x => x.hero && s.st[x.id]).length, 10]],
  ['pets20', 'Hall of heroes', 'Unlock all 20 heroes', 'chest', 2, s => [STAGES.filter(x => x.hero && s.st[x.id]).length, 20]],
  ['arcade5', 'Button masher', 'Score in 5 different arcade games', 'bolt', 0, s => [Object.keys(s.hi).filter(k => !k.startsWith('tap-')).length, 5]],
  ['arcade15', 'Arcade legend', 'Score in all 15 arcade games', 'bolt', 2, s => [Object.keys(s.hi).filter(k => !k.startsWith('tap-')).length, 15]],
  ['day3', 'Back again', 'Practise 3 days in a row', 'sun', 0, s => [s.bestStreak, 3]],
  ['day7', 'Full week', 'Practise 7 days in a row', 'sun', 1, s => [s.bestStreak, 7]],
  ['day21', 'No days off', 'Practise 21 days in a row', 'sun', 2, s => [s.bestStreak, 21]],
  ['daily1', 'Challenge accepted', 'Finish a daily challenge', 'flame', 0, s => [doneDays(s).length, 1]],
  ['daily7', 'Daily hero', 'Finish the daily challenge 7 days in a row', 'flame', 1, s => [bestDaily(s), 7]],
  ['daily30', 'Unbreakable', 'Finish the daily challenge 30 days in a row', 'flame', 2, s => [bestDaily(s), 30]],
  ['keys1k', 'Key masher', 'Type 1,000 correct keys', 'key', 0, s => [keysHit(s), 1000]],
  ['keys10k', 'Machine', 'Type 10,000 correct keys', 'key', 2, s => [keysHit(s), 10000]]
].map(([id, name, how, icon, tier, c]) => ({ id, name, how, icon, tier, c }));

// ---- profile: ranks, titles, banners ----
// ten tiers of three levels: 30 ranks
const TIERS = [['Bronze', '#c9793f', '#7a4320'], ['Silver', '#c3d0d9', '#6d808c'], ['Gold', '#ffc62e', '#a86f06'], ['Platinum', '#5fe0d4', '#1d7f7a'], ['Diamond', '#5aa8ff', '#1f4fa8'], ['Master', '#ff7fc0', '#9c2468'], ['Champion', '#c07bff', '#5f2aa0'], ['Mythic', '#3fe08a', '#127a48'], ['Titan', '#ff5a4d', '#8c1420'], ['Legend', '#ffe9a0', '#c98a06']];
// best score needed to enter each tier, about 8, 14, 20, 28, 33, 38, 44, 50 and 62 words a minute, then a cap that spaces out the Legend levels. Never raise one: ranks come from the best score and must not drop
const LADDERS = {
  turbo: ['Turbo Ball', 'points', [1, 500, 900, 1400, 1700, 2000, 2200, 2400, 2550, 2650, 2740]],
  slime: ['Slime Storm', 'points', [1, 600, 1800, 3500, 6500, 9000, 11000, 14000, 17000, 25000, 40000]],
  speed: ['Speed Run', 'wpm', [1, 8, 14, 20, 28, 33, 38, 44, 50, 60, 75]],
  penalty: ['Penalty Shootout', 'points', [1, 2500, 5000, 7500, 11000, 13000, 15500, 18000, 21000, 26000, 35000]],
  stopper: ['Shot Stopper', 'points', [1, 1300, 2600, 4800, 8000, 11000, 15000, 19000, 24000, 30000, 40000]],
  bossrush: ['Boss Rush', 'points', [1, 2400, 3600, 5500, 9500, 11000, 13000, 15000, 17000, 21000, 28000]],
  meteor: ['Meteor Shield', 'points', [1, 800, 2000, 3000, 4200, 5000, 6000, 7000, 8000, 10000, 13000]],
  race: ['Drag Race', 'points', [1, 600, 1100, 1700, 2400, 2700, 3000, 3500, 3700, 3745, 3775]],
  climb: ['Rocket Climb', 'metres', [1, 1000, 2000, 2800, 3500, 3800, 4200, 4700, 5200, 6000, 7500]],
  tower: ['Block Tower', 'points', [1, 1100, 1900, 2900, 4400, 5500, 6800, 8000, 9500, 12500, 17000]],
  vault: ['Memory Vault', 'points', [1, 1000, 2000, 3200, 4500, 5200, 6000, 7000, 8000, 9600, 12000]],
  beats: ['Beat Lanes', 'points', [1, 1500, 2700, 6500, 10000, 13000, 17000, 23000, 30000, 38000, 50000]],
  whack: ['Slime Whack', 'points', [1, 1500, 2900, 5500, 12000, 15000, 19000, 24000, 30000, 40000, 60000]],
  ninja: ['Ninja Slice', 'points', [1, 1800, 5000, 9000, 14000, 17000, 20000, 24000, 28000, 36000, 48000]],
  dungeon: ['Dungeon Dash', 'gold', [1, 1300, 2200, 3000, 4000, 4500, 5000, 5700, 6500, 8500, 11500]]
};
const RANKS = TIERS.length * 3, rankFrom = (g, n) => { const c = LADDERS[g][2], t = Math.floor((n - 1) / 3), d = (n - 1) % 3; return Math.ceil(c[t] + (c[t + 1] - c[t]) / 3 * d); };
// one number per rank, 0 (unranked) to 30 (Legend III), so ranks can be compared and averaged
const rankStep = r => r.t < 0 ? 0 : r.t * 3 + r.d;
const stepRank = n => { if (!n) return { t: -1, d: 0, name: 'Unranked' }; const t = Math.floor((n - 1) / 3), d = (n - 1) % 3 + 1; return { t, d, name: `${TIERS[t][0]} ${'I'.repeat(d)}` }; };
function rankOf(g, s) {
  let n = 0; while (n < RANKS && s >= rankFrom(g, n + 1)) n++;
  return { ...stepRank(n), next: !n ? 'Play one game to get a rank' : n === RANKS ? 'Top rank reached' : `${rankFrom(g, n + 1).toLocaleString()} ${LADDERS[g][1]} for ${stepRank(n + 1).name}` };
}
const gameRanks = s => Object.keys(LADDERS).map(id => ({ id, name: LADDERS[id][0], best: best(s, id), real: rankOf(id, best(s, id)) })).sort((a, b) => rankStep(b.real) - rankStep(a.real)).map(g => ({ ...g, r: g.real }));
// overall rank: the average of the best five games, counting an empty slot as zero
const earnedRank = s => { const top = gameRanks(s).slice(0, 5).map(g => rankStep(g.real)), sum = top.reduce((a, b) => a + b, 0); return stepRank(sum ? Math.max(1, Math.floor(sum / 5)) : 0); };
const overallRank = earnedRank;
// title id = the award that unlocks it
const TITLES = { rookie: 'Rookie', first: 'Player One', perfect: 'Perfectionist', stars40: 'Star Chaser', stars75: 'Flawless', boss1: 'Ooze Slayer', boss2: 'Lumberjack', boss3: 'Tomb Breaker', boss4: 'Icebreaker', boss5: 'Dragon Slayer', combo75: 'Hot Hands', combo200: 'Unstoppable', wpm20: 'Sprinter', wpm35: 'Lightning Hands', goal: 'Match Winner', wins10: 'League Leader', hard: 'Giant Killer', wave4: 'Gatekeeper', wave8: 'The Wall', pets20: 'Hall of Famer', arcade5: 'Button Masher', arcade15: 'Arcade Legend', day7: 'All Week Warrior', day21: 'No Days Off', daily7: 'Daily Hero', daily30: 'Unbreakable', keys10k: 'The Machine' };
const BANNERS = [
  ['Dusk', 'linear-gradient(115deg,#1c3a52 0 38%,#a14f55 38% 58%,#f08a5d 58% 76%,#ffd9a0 76%)', 1], ['Pitch', 'repeating-linear-gradient(90deg,#1f7a4d 0 70px,#268a58 70px 140px)', 2], ['Glacier', 'linear-gradient(60deg,#1d5877 0 30%,#2f7fa6 30% 52%,#5fa9c4 52% 74%,#bfe8f7 74%)', 3],
  ['Checkers', 'repeating-conic-gradient(#e9eff1 0 25%,#1a262c 0 50%) 0 0/72px 72px', 5], ['Ember', 'linear-gradient(120deg,#2b0c14 0 34%,#7a1a24 34% 54%,#d9422c 54% 74%,#ffb03a 74%)', 7], ['Hazard', 'repeating-linear-gradient(135deg,#22292f 0 44px,#ffc62e 44px 88px)', 10], ['Trophy gold', 'linear-gradient(110deg,#8a5a06 0 26%,#c98a06 26% 48%,#ffc62e 48% 72%,#fff0b0 72%)', 14]
];

// ---- making practice text ----
const rnd = n => Math.floor(Math.random() * n), pick = a => a[rnd(a.length)];
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; };
const REACH = { g: 'fgf', h: 'jhj', e: 'ded', i: 'kik', r: 'frf', u: 'juj', t: 'ftf', y: 'jyj', w: 'sws', o: 'lol', q: 'aqa', p: ';p;', v: 'fvf', m: 'jmj', b: 'fbf', n: 'jnj', c: 'dcd', ',': 'k,k', x: 'sxs', '.': 'l.l', z: 'aza', '/': ';/;', 1: 'a1a', 2: 's2s', 3: 'd3d', 4: 'f4f', 5: 'f5f', 6: 'j6j', 7: 'j7j', 8: 'k8k', 9: 'l9l', 0: ';0;', "'": ";';", '?': '?', '!': '!' };
const lettersTo = n => new Set(STAGES.slice(0, n + 1).flatMap(s => [...s.keys]));
const wordsWith = set => WORDS.filter(w => [...w].every(c => set.has(c)));
function patterns(a, b) {
  return b ? [a + a + a, b + b + b, a + b + a, b + a + b, a + a + b, b + b + a, a + b + b, b + a + a] : [a + a + a, a + a];
}
function line(next, len = 24) {
  let s = '', w, last = '', guard = 0;
  while (s.length < len - 3 && guard++ < 60) { w = next(); if (w === last) continue; last = w; s += (s ? ' ' : '') + w; }
  return s;
}
function weighted(words, keys) {
  const hot = words.filter(w => [...keys].some(k => w.includes(k)));
  return () => pick(hot.length > 3 && Math.random() < .8 ? hot : words);
}
const cap = w => w[0].toUpperCase() + w.slice(1);
function stageLines(st, count) {
  const set = lettersTo(st.n), words = wordsWith(set), out = [];
  if (st.sentences) return shuffle(SENTENCES).slice(0, count);
  if (st.phrases) {
    out.push("? ! ' ?? !! ;'; ?!");
    const p = shuffle(PHRASES);
    while (out.length < count) out.push(p.pop() + ' ' + p.pop());
    return out;
  }
  if (st.caps) {
    out.push('Ff Jj Dd Kk Ss Ll Aa', 'Gg Hh Tt Yy Bb Nn');
    while (out.length < count) out.push(line(() => Math.random() < .6 ? pick(NAMES) : cap(pick(words))));
    return out;
  }
  if (st.digits) {
    const d = [...st.keys], all = [...set].filter(c => /\d/.test(c)), things = wordsWith(lettersTo(17)).filter(w => /s$/.test(w) && w.length > 3 && w.length < 8 && !/ss$/.test(w));
    out.push(d.map(k => REACH[k]).join(' '), line(() => pick(d) + pick(d)));
    while (out.length < count) out.push(line(() => pick(d) + (Math.random() < .5 ? pick(all) : '') + ' ' + pick(things)));
    return out;
  }
  if (st.boss) { const next = weighted(words, st.keys); while (out.length < count) out.push(line(next)); return out; }
  const [a, b] = st.keys, pats = patterns(a, b);
  const known = [...lettersTo(st.n)];
  if (st.n < 3) { // no vowels yet: patterns built from every key so far
    const pairs = STAGES.slice(0, st.n + 1).map(s => s.keys), all = pairs.flatMap(p => patterns(p[0], p[1]));
    out.push(line(() => pick([a + a + a, b + b + b])), line(() => pick(pats)));
    while (out.length < count) out.push(line(() => Math.random() < .5 ? pick(pats) : pick(all)));
    return out;
  }
  out.push(line(() => pick(pats)));
  const reach = [REACH[a], REACH[b]].filter(Boolean);
  if (reach.length) out.push(line(() => pick([...reach, ...reach, ...pats])));
  const next = weighted(words, st.keys), punct = [a, b].find(c => ',.;/'.includes(c) );
  while (out.length < count) {
    let i = 0;
    out.push(line(() => { const w = next(); return punct && punct !== '/' && ++i % 2 ? w + punct : w; }));
  }
  return out;
}
function arcadeWords(n) { // n = highest stage index whose keys are known
  const set = lettersTo(Math.min(n, 17)), w = wordsWith(set).filter(x => x.length > 1);
  if (w.length >= 12) return w;
  return STAGES.slice(0, Math.max(2, Math.min(n + 1, 4))).flatMap(s => patterns(...s.keys)).filter(x => !x.includes(';')).concat(w);
}
function trickyLines(keys, n, count) {
  const words = wordsWith(lettersTo(n)), out = [line(() => pick(keys.flatMap(k => [REACH[k] || k + k + k, k + k])))];
  const next = weighted(words, keys.join('')); while (out.length < count) out.push(words.length ? line(next) : line(() => pick(keys.map(k => k + k + k))));
  return out;
}
