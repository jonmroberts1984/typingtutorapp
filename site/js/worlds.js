// Backgrounds. 'lands' is the original hills; the others are one continuous scene behind the map and the stages.
const WORLDS = { arena: ['Arena', '#0d1726', '#0f1d30', '#1b2f45'], space: ['Space', '#090d1c', '#0b1024', '#232a4a'], city: ['City', '#0e1524', '#141f36', '#1d2740'], lands: ['Lands', '', '', ''] };
const GLOW = ['#ff7a3c', '#2fd3a5', '#ffc233', '#5cc8ff', '#ff4a5a'];
const world = () => WORLDS[S.set.bg] ? S.set.bg : 'arena';
const chance = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
// one 1200 x 350 panel; r is the region, so each stretch of the map has its own colour and layout
const PANEL = {
  arena(r, g) {
    const beam = (x, w, lean) => `<path d="M${x} 0h${w}l${lean} 350h${-w * 4}z" fill="${g}" opacity=".09"/>`;
    const hex = Array.from({ length: 34 }, (_, i) => { const x = Math.floor(i % 17) * 76 + (i > 16 ? 38 : 0) - 10, y = i > 16 ? 66 : 0, on = chance(i + r * 40) > .72; return `<path d="M${x} ${y + 22}l38-22 38 22v44l-38 22-38-22z" fill="${on ? g : 'none'}" fill-opacity=".13" stroke="#24405c" stroke-width="2"/>`; }).join('');
    const marks = ['<circle cx="600" cy="235" r="92"/><path d="M600 120v230"/>', '<path d="M0 150h190v160H0M1200 150h-190v160h190"/>', '<path d="M0 235h1200M300 120v230M900 120v230"/>', '<circle cx="260" cy="235" r="80"/><circle cx="940" cy="235" r="80"/>', '<path d="M600 130l110 105-110 105-110-105zM0 235h490M710 235h490"/>'][r];
    return `<path d="M0 110h1200v240H0z" fill="#12263a"/>${hex}<path d="M0 110h1200v5H0z" fill="${g}"/>${beam(180, 60, 40)}${beam(620, 70, -30)}${beam(1010, 60, 120)}<g fill="none" stroke="#fff" stroke-opacity=".13" stroke-width="6">${marks}</g>`;
  },
  space(r, g) {
    const st = Array.from({ length: 70 }, (_, i) => `<circle cx="${chance(i + r * 91) * 1200 | 0}" cy="${chance(i * 3 + r * 17 + 5) * 350 | 0}" r="${(chance(i * 7 + r) * 1.9 + .7).toFixed(1)}" fill="${i % 9 ? '#fff' : g}" opacity="${(.35 + chance(i + 9) * .6).toFixed(2)}"/>`).join('');
    const [x, y, s] = [[985, 95, 88], [215, 80, 62], [640, 80, 74], [1010, 90, 66], [300, 95, 92]][r];
    const ring = !(r % 2), rx = s * 1.75, ry = s * .36, at = `transform="translate(${x} ${y}) rotate(-16)" fill="none" stroke="#dfe8ff" stroke-width="7"`;
    return `${st}${ring ? `<ellipse rx="${rx}" ry="${ry}" ${at} opacity=".6"/>` : ''}<circle cx="${x}" cy="${y}" r="${s}" fill="${g}"/><path d="M${x} ${y - s}a${s} ${s} 0 0 1 0 ${2 * s}q${s * .75} ${-s} 0 ${-2 * s}z" fill="#0b1024" opacity=".45"/><g fill="#0b1024" opacity=".22"><circle cx="${x - s * .4}" cy="${y - s * .2}" r="${s * .2}"/><circle cx="${x - s * .1}" cy="${y + s * .45}" r="${s * .14}"/><circle cx="${x - s * .15}" cy="${y - s * .6}" r="${s * .1}"/></g>${ring ? `<path d="M${-rx} 0A${rx} ${ry} 0 0 0 ${rx} 0" ${at}/>` : ''}`;
  },
  city(r, g) {
    const row = (n, seed, base, hMin, hVar, fill, lit) => { let x = -20, o = ''; for (let i = 0; i < n; i++) { const w = 60 + chance(seed + i) * 70 | 0, h = hMin + chance(seed * 3 + i) * hVar | 0; o += `<path d="M${x} ${base}v${-h}h${w}v${h}z" fill="${fill}"/>`; if (lit) for (let k = 0; k < 9; k++) if (chance(seed + i * 11 + k) > .45) o += `<path d="M${x + 12 + (k % 3) * (w - 20) / 3 | 0} ${base - h + 16 + (k / 3 | 0) * 24}h9v12h-9z" fill="${k % 4 ? '#ffd98a' : g}" opacity=".8"/>`; x += w + 4; } return o; };
    return `${row(16, r * 50 + 3, 160, 50, 85, '#1c2a47')}${row(16, r * 50 + 21, 170, 20, 90, '#0f1930', 1)}<path d="M0 165h1200v185H0z" fill="#1a2438"/><path d="M0 165h1200v6H0z" fill="${g}"/><path d="M0 330h1200" stroke="#fff" stroke-opacity=".2" stroke-width="5" stroke-dasharray="46 34"/>`;
  }
};
const panel = (r, fit = 'xMidYMid slice') => world() === 'lands' ? '' : `<svg class="panelbg" viewBox="0 0 1200 350" preserveAspectRatio="${fit}" aria-hidden="true">${PANEL[world()](r, GLOW[r])}</svg>`;
// behind the welcome text: no bright horizon line, so the text stays clear
const heroPanel = () => panel(3, 'xMidYMin slice').replace(/<path d="M0 1(10|65)h1200v[56]H0z"[^>]*>/, '');
// sky and floor colours for a stage in the current background, or null for the hills
const sceneLook = r => world() === 'lands' ? null : { sk: WORLDS[world()][2], gr: WORLDS[world()][3] };
function applyWorld() { const w = world(), c = document.body.classList; for (const k in WORLDS) c.toggle('w-' + k, k === w); }
