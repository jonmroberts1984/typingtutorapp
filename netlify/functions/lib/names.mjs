// The same lists as in site/js/store.js. The server keeps a player's name only if it comes from them, so a real name is never stored.
export const FIRST = 'Turbo Cosmic Shadow Rocket Thunder Pixel Frosty Mighty Swift Golden Neon Lucky Brave Electric Mystic Silent Blazing Super Stormy Clever'.split(' ')
export const LAST = 'Falcon Comet Wizard Striker Dragon Ninja Racer Knight Phoenix Panther Pilot Viking Ranger Meteor Captain Tiger Goalie Robot Shark Raider'.split(' ')
export const isName = n => { const [a, b, c, d] = String(n).split(' '); return FIRST.includes(a) && LAST.includes(b) && /^[1-9]\d{1,3}$/.test(c) && d === undefined }

// a username however it was typed ('turbofalcon27', 'Turbo Falcon 27') in its stored form, or null when it isn't made from the lists
const FORMS = new RegExp(`^(${FIRST.join('|')})(${LAST.join('|')})([1-9]\\d{1,3})$`, 'i')
export function canon(x) {
  const m = String(x ?? '').slice(0, 60).replace(/[^a-z0-9]/gi, '').match(FORMS), of = (l, w) => l.find(y => y.toLowerCase() === w.toLowerCase())
  return m ? `${of(FIRST, m[1])} ${of(LAST, m[2])} ${m[3]}` : null
}
