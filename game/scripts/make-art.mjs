// Rebuild the original Boss Arena vector sprites. PNG outputs are committed so
// no rasterizer or desktop software is needed to run or deploy the game.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const root = resolve(import.meta.dirname, '..');
const src = join(root, 'art-source', 'sprites');
const dest = join(root, 'client', 'public', 'assets');
const palette = [
  ['#4de8f1', '#235d91'], ['#fbb86d', '#96552f'],
  ['#93f5c0', '#277c78'], ['#f28bdf', '#713789'],
  ['#9cb6ff', '#344c9b'], ['#fff19a', '#8d6b32'],
];
const bossColors = [
  ['#fa486d','#8d1638'], ['#ff8357','#9c3027'], ['#d66cff','#613b9e'],
  ['#ffb75c','#a93738'], ['#e84a89','#6f164d'], ['#fa5966','#bd8b45'],
];
const outer = '#060e1b';
function frame(size, accent, dark, inside) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  <defs>
    <linearGradient id="steel" x1="0" x2=".8" y1="0" y2="1"><stop stop-color="#617b90"/><stop offset=".24" stop-color="#273e56"/><stop offset=".62" stop-color="#0b1a2a"/><stop offset="1" stop-color="#344b60"/></linearGradient>
    <linearGradient id="plate" x1="0" x2=".9" y1="0" y2="1"><stop stop-color="${accent}"/><stop offset=".42" stop-color="${dark}"/><stop offset="1" stop-color="#111525"/></linearGradient>
    <radialGradient id="core"><stop stop-color="#f9ffff"/><stop offset=".22" stop-color="${accent}"/><stop offset=".6" stop-color="${dark}"/><stop offset="1" stop-color="#0d1627"/></radialGradient>
    <linearGradient id="sheen" x1="0" x2="1" y1="0" y2=".8"><stop stop-color="#d7faff" stop-opacity=".7"/><stop offset=".45" stop-color="${accent}" stop-opacity=".6"/><stop offset="1" stop-color="${dark}" stop-opacity="0"/></linearGradient>
  </defs>${inside}</svg>`;
}
const line = (x1,y1,x2,y2,color='#75e9fa',w=2,opacity=.7) => `<path d="M${x1} ${y1}L${x2} ${y2}" fill="none" stroke="${color}" stroke-width="${w}" opacity="${opacity}" stroke-linecap="round"/>`;
function player(i) {
  const [c,d] = palette[i];
  const content = `<g transform="translate(64 63)" stroke-linejoin="round">
    <ellipse cy="44" rx="39" ry="12" fill="#030910" opacity=".62"/>
    <!-- articulated boots, visibly distinct from the torso -->
    <path d="M-29 15L-22 23 -27 43 -36 47 -42 35 -38 15Z M29 15L22 23 27 43 36 47 42 35 38 15Z" fill="url(#steel)" stroke="${outer}" stroke-width="4"/>
    <path d="M-37 27L-25 25M37 27L25 25" stroke="${c}" stroke-width="3" opacity=".75"/>
    <!-- forearms, mechanical elbows -->
    <path d="M-38 -23L-48 -9 -44 18 -31 24 -25 7 -29 -19Z M38 -23L48 -9 44 18 31 24 25 7 29 -19Z" fill="url(#steel)" stroke="${outer}" stroke-width="4"/>
    <path d="M-43 2L-34 8 M43 2L34 8" stroke="${c}" stroke-width="3"/>
    <!-- multi-layer torso -->
    <path d="M0 -36L31 -24 35 9 20 30 0 38 -20 30 -35 9 -31 -24Z" fill="url(#steel)" stroke="${outer}" stroke-width="5"/>
    <path d="M0 -25L23 -19 26 2 15 20 0 27 -15 20 -26 2 -23 -19Z" fill="url(#plate)" stroke="#6b93a5" stroke-width="2"/>
    <path d="M-19 -15L-8 -8 -10 10 -19 9ZM19 -15L8 -8 10 10 19 9Z" fill="#142d3d" stroke="${c}" stroke-width="1.5"/>
    <path d="M-11 22L0 27 11 22" fill="none" stroke="${c}" stroke-width="2"/>
    <!-- shoulder armour -->
    <path d="M-32 -26L-46 -20 -49 -1 -34 4 -23 -7 -24 -23Z M32 -26L46 -20 49 -1 34 4 23 -7 24 -23Z" fill="url(#plate)" stroke="${outer}" stroke-width="4"/>
    <path d="M-43 -13L-32 -17M43 -13L32 -17" stroke="#c4effa" stroke-width="2" opacity=".75"/>
    <!-- helmet, visor and antenna -->
    <path d="M-19 -39L-12 -47 12 -47 19 -39 20 -19 12 -11 -12 -11 -20 -19Z" fill="url(#steel)" stroke="${outer}" stroke-width="4"/>
    <path d="M-16 -33L-10 -39 10 -39 16 -33 13 -23 -13 -23Z" fill="#070f1a" stroke="${c}" stroke-width="2"/>
    <path d="M-10 -32L10 -32M-6 -27L6 -27" stroke="${c}" stroke-width="2.7"/>
    <path d="M-3 -45L3 -45M0 -46L0 -53" stroke="#dbfbff" stroke-width="2"/>
    <!-- actual gun silhouette on right side -->
    <path d="M33 -18L48 -18 52 4 39 7 34 0Z" fill="#081320" stroke="#a0bfc6" stroke-width="2"/>
    <path d="M40 -31L49 -31 51 -17 43 -17Z" fill="url(#steel)" stroke="${outer}" stroke-width="2"/>
    <path d="M43 -29L48 -29M40 -5L49 -5" stroke="${c}" stroke-width="2"/>
  </g>`;
  return frame(128,c,d,content);
}
function limbs(c) {
  let out='';
  for (let s of [-1,1]) {
    out += `<g transform="scale(${s} 1)">
      <path d="M43 -43L67 -64 89 -59 91 -39 71 -22 57 -18Z M50 42L73 51 89 80 78 99 56 89 39 64Z" fill="url(#steel)" stroke="${outer}" stroke-width="6"/>
      <path d="M83 -61L100 -75 110 -65 100 -46 89 -38M83 79L99 96 89 108 75 99" fill="url(#plate)" stroke="${outer}" stroke-width="4"/>
      <path d="M70 -49L83 -48M68 67L78 81" stroke="${c}" stroke-width="3"/>
      <path d="M-76 -32L-88 -25 -92 -8 -82 7 -70 5M76 24L87 30 91 46 79 56" fill="none" stroke="#538aa1" stroke-width="4"/>
    </g>`;
  }
  return out;
}
function boss(i) {
  const [c,d] = bossColors[i];
  let custom = '';
  if (i===0) custom = `<path d="M-52 -63L-34 -81 -18 -75M52 -63L34 -81 18 -75" fill="none" stroke="${c}" stroke-width="7"/><path d="M-35 -10L35 -10" stroke="${c}" stroke-width="5"/>`;
  if (i===1) custom = `<path d="M-99 -37L-105 2 -82 22 -64 -15ZM99 -37L105 2 82 22 64 -15Z" fill="url(#plate)" stroke="${outer}" stroke-width="6"/><path d="M0 -82L30 -61 41 -33 0 -39 -41 -33 -30 -61Z" fill="url(#plate)" stroke="#a9d3de" stroke-width="3"/>`;
  if (i===2) custom = `<path d="M-44 -65L-58 -103 -38 -86 -25 -97 -16 -73M44 -65L58 -103 38 -86 25 -97 16 -73" fill="url(#plate)" stroke="${outer}" stroke-width="4"/><circle cx="-41" cy="4" r="12" fill="url(#core)"/><circle cx="41" cy="4" r="12" fill="url(#core)"/><path d="M-26 73Q0 97 26 73" fill="none" stroke="${c}" stroke-width="5"/>`;
  if (i===3) custom = `<g stroke="${outer}" stroke-width="5" fill="url(#steel)"><path d="M-67 -89L-40 -88 -41 -36 -63 -30Z"/><path d="M67 -89L40 -88 41 -36 63 -30Z"/><path d="M-87 -83L-79 -114 -52 -114 -48 -85Z"/><path d="M87 -83L79 -114 52 -114 48 -85Z"/></g><path d="M-68 -79L-52 -79 M68 -79L52 -79" stroke="${c}" stroke-width="4"/>`;
  if (i===4) custom = `<path d="M-79 -30L-113 -49 -105 -18 -115 7 -86 3M79 -30L113 -49 105 -18 115 7 86 3M-40 59L-53 104 -23 84M40 59L53 104 23 84" fill="url(#plate)" stroke="${outer}" stroke-width="5"/><path d="M-18 -49L-9 -67 0 -55 9 -67 18 -49" fill="none" stroke="${c}" stroke-width="6"/>`;
  if (i===5) custom = `<path d="M-85 -58L-116 -99 -108 -32 -93 -5M85 -58L116 -99 108 -32 93 -5M-45 58L-78 107 -36 85M45 58L78 107 36 85" fill="url(#plate)" stroke="${outer}" stroke-width="5"/><path d="M-16 -68L0 -101 16 -68M-58 -2L-78 -27M58 -2L78 -27" fill="none" stroke="${c}" stroke-width="5"/>`;
  let details='';
  for(let a=0;a<360;a+=45) {
    const rad=a*Math.PI/180;
    details += `<path d="M${(Math.cos(rad)*29).toFixed(1)} ${(Math.sin(rad)*29).toFixed(1)}L${(Math.cos(rad)*36).toFixed(1)} ${(Math.sin(rad)*36).toFixed(1)}" stroke="${c}" stroke-width="3"/>`;
  }
  const content=`<g transform="translate(120 120)" stroke-linejoin="round">
    <ellipse cy="83" rx="91" ry="26" fill="#030713" opacity=".7"/>
    ${limbs(c)}
    <!-- massive layered hull, inset armour and mechanical vents -->
    <path d="M0 -81L37 -72 62 -48 75 -9 63 50 39 76 0 84 -39 76 -63 50 -75 -9 -62 -48 -37 -72Z" fill="url(#steel)" stroke="${outer}" stroke-width="7"/>
    <path d="M0 -72L36 -60 56 -41 62 -10 56 42 32 62 0 72 -32 62 -56 42 -62 -10 -56 -41 -36 -60Z" fill="#101c2c" stroke="#6d8294" stroke-width="3"/>
    <path d="M0 -64L30 -57 48 -32 43 -3 24 15 0 22 -24 15 -43 -3 -48 -32 -30 -57Z" fill="url(#plate)" stroke="${outer}" stroke-width="5"/>
    <path d="M-56 -41L-41 -46 -32 -21 -42 -5 -57 -12Z M56 -41L41 -46 32 -21 42 -5 57 -12Z" fill="url(#steel)" stroke="${c}" stroke-width="2"/>
    <path d="M-57 18L-40 8 -30 29 -37 52 -53 41Z M57 18L40 8 30 29 37 52 53 41Z" fill="url(#plate)" stroke="${outer}" stroke-width="4"/>
    <path d="M-23 56L0 67 23 56 18 30 -18 30Z" fill="url(#steel)" stroke="${outer}" stroke-width="3"/>
    <path d="M-18 44L18 44M-15 52L15 52" stroke="${c}" stroke-width="3"/>
    ${custom}
    <circle r="36" fill="#0b1524" stroke="#758da0" stroke-width="3"/>
    <circle r="30" fill="none" stroke="${c}" stroke-width="4"/>
    <circle r="23" fill="url(#core)" stroke="#120b20" stroke-width="4"/>
    <circle r="10" fill="${c}" opacity=".85"/><circle r="4" fill="#fff"/>
    ${details}
    <path d="M-27 -64L-10 -60M10 -60L27 -64M-72 1L-60 6M72 1L60 6" stroke="${c}" stroke-width="3"/>
    <circle cx="-56" cy="-32" r="3" fill="#b9ebf3"/><circle cx="56" cy="-32" r="3" fill="#b9ebf3"/>
  </g>`;
  return frame(240,c,d,content);
}
function enemy(kind) {
  const colors={scout:['#ee5871','#712239'],brute:['#f18d60','#7d2537'],ranger:['#f3b475','#87434d'],drone:['#ff6b9f','#742974'],elite:['#e53d60','#732149'],minion:['#bd6cf2','#693078']};
  const [c,d]=colors[kind];
  let extra='';
  if(kind==='scout') extra=`<path d="M-32 -7L-55 -31 -48 -4 -53 20 -34 5M32 -7L55 -31 48 -4 53 20 34 5" fill="url(#steel)" stroke="${outer}" stroke-width="4"/>`;
  if(kind==='brute') extra=`<path d="M-40 -38L-56 -33 -57 25 -45 38 -32 22ZM40 -38L56 -33 57 25 45 38 32 22Z" fill="url(#plate)" stroke="${outer}" stroke-width="4"/><path d="M-29 -31L29 -31 36 15 0 43 -36 15Z" fill="url(#steel)" stroke="${c}" stroke-width="3"/>`;
  if(kind==='ranger') extra=`<path d="M-32 -40L-18 -40 -20 -54 -30 -54Z M32 -40L18 -40 20 -54 30 -54Z" fill="url(#steel)" stroke="${outer}" stroke-width="3"/><path d="M-7 -54L-6 -72 6 -72 7 -54Z" fill="url(#plate)" stroke="${outer}" stroke-width="3"/>`;
  if(kind==='drone') extra=`<path d="M-32 -25L-55 -33 -47 -10 -58 8 -38 15M32 -25L55 -33 47 -10 58 8 38 15" fill="url(#plate)" stroke="${outer}" stroke-width="4"/><path d="M-54 -34L-46 -40M54 -34L46 -40" stroke="${c}" stroke-width="5"/>`;
  if(kind==='elite') extra=`<path d="M-37 -21L-60 -52 -61 -23 -53 2 -37 12M37 -21L60 -52 61 -23 53 2 37 12" fill="url(#plate)" stroke="${outer}" stroke-width="4"/><path d="M-18 23L-34 54 -8 39M18 23L34 54 8 39" fill="url(#plate)" stroke="${outer}" stroke-width="4"/>`;
  if(kind==='minion') extra=`<path d="M-27 -22L-44 -38 -39 -13 -49 5 -31 12M27 -22L44 -38 39 -13 49 5 31 12" fill="url(#steel)" stroke="${outer}" stroke-width="3"/>`;
  const content=`<g transform="translate(60 62)" stroke-linejoin="round">
    <ellipse cy="27" rx="36" ry="9" fill="#030812" opacity=".55"/>
    <path d="M-24 13L-39 31 -31 39 -10 27ZM24 13L39 31 31 39 10 27Z" fill="url(#steel)" stroke="${outer}" stroke-width="4"/>
    ${extra}
    <path d="M0 -39L27 -30 39 -3 24 26 0 34 -24 26 -39 -3 -27 -30Z" fill="url(#steel)" stroke="${outer}" stroke-width="5"/>
    <path d="M0 -32L22 -24 29 -2 17 19 0 26 -17 19 -29 -2 -22 -24Z" fill="url(#plate)" stroke="#b0b6ba" stroke-width="2"/>
    <path d="M-26 -9L-12 -16 -6 -2 -16 6ZM26 -9L12 -16 6 -2 16 6Z" fill="#0d1829" stroke="${c}" stroke-width="1.5"/>
    <circle r="12" fill="url(#core)" stroke="#091018" stroke-width="3"/><circle r="4" fill="#fff"/>
    <path d="M-17 20L0 27 17 20" fill="none" stroke="${c}" stroke-width="2"/>
  </g>`;
  return frame(120,c,d,content);
}
function weapon(i) {
  const [c,d]=palette[i];
  const reach=48+i*6;
  return frame(96,c,d,`<g transform="translate(10 49) scale(.9)" stroke-linejoin="round">
    <path d="M12 -14L${reach} -17 ${reach+9} -12 ${reach+9} -5 ${reach} -2 12 2 5 -3 5 -11Z" fill="url(#steel)" stroke="${outer}" stroke-width="4"/>
    <path d="M18 -11L${reach-4} -11 ${reach-4} -5 18 -4Z" fill="url(#plate)" stroke="${c}" stroke-width="1"/>
    <path d="M22 1L31 1 28 17 18 20 16 12Z" fill="url(#steel)" stroke="${outer}" stroke-width="3"/>
    <path d="M37 -15L43 -22 50 -18 46 -13M37 0L43 8 50 6 47 -3" fill="url(#plate)" stroke="${outer}" stroke-width="2"/>
    <path d="M${reach-2} -13L${reach+7} -13M${reach-2} -4L${reach+7} -4" stroke="${c}" stroke-width="2"/>
    <circle cx="30" cy="-7" r="4" fill="url(#core)"/>
    ${i>2?`<path d="M34 -14L40 -26 49 -16M34 0L42 12 52 -1" fill="url(#plate)" stroke="${outer}" stroke-width="2"/>`:''}
    ${i>4?`<path d="M57 -16L69 -24 75 -14M57 0L69 8 76 -2" fill="url(#plate)" stroke="${outer}" stroke-width="2"/>`:''}
  </g>`);
}
const files=[];
for(let i=0;i<6;i++) files.push(['players',`soldier-${i+1}`,player(i)]);
for(let i=0;i<6;i++) files.push(['weapons',`weapon-${i+1}`,weapon(i)]);
for(let i=0;i<6;i++) files.push(['bosses',`boss-${i+1}`,boss(i)]);
for(const kind of ['scout','brute','ranger','drone','elite','minion']) files.push(['enemies',kind,enemy(kind)]);
files.push(['ui','avatar-fallback',frame(64,'#69dce9','#205a73',`<circle cx="32" cy="32" r="29" fill="#071727" stroke="#64bdc8" stroke-width="3"/><path d="M17 46L20 39 27 37 32 41 37 37 44 39 47 46" fill="#30485c" stroke="#98d9e6" stroke-width="2"/><path d="M23 23L27 17 37 17 41 23 39 34 32 38 25 34Z" fill="url(#steel)" stroke="#071727" stroke-width="2"/><path d="M25 27L39 27 36 32 28 32Z" fill="#071727" stroke="#7bf4f1" stroke-width="2"/>`)]);
for (const [dir,name,svg] of files) {
  mkdirSync(src,{recursive:true}); mkdirSync(join(dest,dir),{recursive:true});
  const input=join(src,`${name}.svg`); const output=join(dest,dir,`${name}.png`);
  const cleanSvg=svg.replace(/[ \t]+$/gm,'');
  writeFileSync(input,cleanSvg);
  writeFileSync(output, new Resvg(cleanSvg).render().asPng());
  console.log(`${dir}/${name}.png`);
}
