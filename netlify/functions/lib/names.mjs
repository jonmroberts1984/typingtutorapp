// Usernames. Players type their own or take a suggestion made from these lists, which are the same as in site/js/store.js.
export const FIRST = 'Turbo Cosmic Shadow Rocket Thunder Pixel Frosty Mighty Swift Golden Neon Lucky Brave Electric Mystic Silent Blazing Super Stormy Clever'.split(' ')
export const LAST = 'Falcon Comet Wizard Striker Dragon Ninja Racer Knight Phoenix Panther Pilot Viking Ranger Meteor Captain Tiger Goalie Robot Shark Raider'.split(' ')
export const isName = n => { const [a, b, c, d] = String(n).split(' '); return FIRST.includes(a) && LAST.includes(b) && /^[1-9]\d{1,3}$/.test(c) && d === undefined }

// what makes two usernames the same: 'Star Fox_7' and 'starfox7' are one
export const keyOf = x => String(x ?? '').slice(0, 60).toLowerCase().replace(/[^a-z0-9]/g, '')

// Words that can't be in a username. ANY is looked for anywhere, with look-alike digits read as letters; WORD only as a whole word, because it hides in harmless ones
const ANY = 'fuck fuk shit cunt bitch bastard wank twat pussy penis vagina dildo porn hentai whore slut nigger nigga faggot retard rapist hitler nazi kkk paedo jizz blowjob boner asshole arsehole dickhead killyourself suicide cocaine heroin sexy onlyfans keyblitz admin moderator'.split(' ')
const WORD = 'ass arse sex cum tit tits boob boobs dick cock fag homo spic kike chink paki coon gook tranny rape anal anus nude nudes naked hoe thot crap piss weed meth isis pedo kys mod mods staff support owner official system null undefined'.split(' ')
const LOOK = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b' }
const squash = s => s.replace(/(.)\1+/g, '$1')
function rude(name) {
  const plain = name.toLowerCase(), read = plain.replace(/[0134578]/g, d => LOOK[d]), l = read.replace(/1/g, 'l')
  for (const s of [plain, read, l]) { const run = s.replace(/[^a-z]/g, ''); if (ANY.some(w => run.includes(w) || squash(run).includes(squash(w)) && w.length > 3)) return true }
  const words = s => s.split(/[^a-z]+|(?<=[a-z])(?=\d)/).filter(Boolean)
  const camel = name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase() // BigTiger is two words
  return [plain, read, camel, camel.replace(/[0134578]/g, d => LOOK[d]), plain.replace(/[^a-z]/g, ''), read.replace(/[^a-z]/g, '')].some(s => words(s).some(w => WORD.includes(w)))
}
// the username as it will be kept, or why it can't be. Nothing here can spot a real name, so the page asks players not to use one
export function choose(x) {
  const name = String(x ?? '').slice(0, 60).replace(/\s+/g, ' ').trim()
  if (isName(name)) return { name }
  if (!name) return { error: 'Type a username, or press Suggest one.' }
  if (name.length < 3 || name.length > 20) return { error: 'Use 3 to 20 letters and numbers.' }
  if (!/^[A-Za-z0-9]+([ _-][A-Za-z0-9]+)*$/.test(name)) return { error: 'Use only letters, numbers, and single spaces, - or _ between them.' }
  if (!/[a-z].*[a-z]/i.test(name)) return { error: 'Use at least two letters.' }
  if (name.replace(/\D/g, '').length > 3) return { error: 'Use no more than 3 numbers. Never put a phone number or birthday in a username.' }
  if (rude(name)) return { error: 'That username isn’t allowed. Try another one.' }
  return { name }
}
