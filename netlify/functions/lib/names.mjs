// The same lists as in site/js/store.js. The server keeps a player's name only if it comes from them, so a real name is never stored.
export const FIRST = 'Turbo Cosmic Shadow Rocket Thunder Pixel Frosty Mighty Swift Golden Neon Lucky Brave Electric Mystic Silent Blazing Super Stormy Clever'.split(' ')
export const LAST = 'Falcon Comet Wizard Striker Dragon Ninja Racer Knight Phoenix Panther Pilot Viking Ranger Meteor Captain Tiger Goalie Robot Shark Raider'.split(' ')
export const isName = n => { const [a, b, c, d] = String(n).split(' '); return FIRST.includes(a) && LAST.includes(b) && /^[1-9]\d$/.test(c) && d === undefined }
