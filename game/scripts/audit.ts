import { readFile, readdir, stat, access } from 'node:fs/promises';
import { resolve, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ARENA_ASSETS } from '../shared/config';

const root=fileURLToPath(new URL('../',import.meta.url));
const publicDir=resolve(root,'client/public');
const required=[
  ARENA_ASSETS.environment,...ARENA_ASSETS.players,...ARENA_ASSETS.weapons,
  ...ARENA_ASSETS.bosses,...ARENA_ASSETS.enemies,ARENA_ASSETS.fallback,
  ...Object.values(ARENA_ASSETS.audio),
  '/assets/fonts/rajdhani-600.woff2','/assets/fonts/rajdhani-700.woff2',
  '/assets/fonts/space-grotesk-400.woff2','/assets/fonts/space-grotesk-600.woff2',
  '/assets/fonts/space-grotesk-700.woff2','/favicon.svg',
];
let failures=0;
for(const url of required) {
  const path=resolve(publicDir,'.'+url);
  try {
    const file=await readFile(path);
    if(!file.length)throw new Error('Empty asset');
    const ext=extname(path);
    const prefix=file.toString('ascii',0,4);
    if(ext==='.png'&&file.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw new Error('Invalid PNG');
    if(ext==='.webp'&&(prefix!=='RIFF'||file.toString('ascii',8,12)!=='WEBP'))throw new Error('Invalid WebP');
    if(ext==='.ogg'&&prefix!=='OggS')throw new Error('Invalid OGG');
    if(ext==='.wav'&&(prefix!=='RIFF'||file.toString('ascii',8,12)!=='WAVE'))throw new Error('Invalid WAV');
    if(ext==='.woff2'&&prefix!=='wOF2')throw new Error('Invalid WOFF2');
  } catch(error) {console.error(`MISSING/INVALID ${url}:`,error);failures++;}
}
for(const file of ['dist/client/index.html','dist/server/index.mjs','ASSET_CREDITS.md','LICENSE','package-lock.json']) {
  try {await access(resolve(root,file));}
  catch {console.error(`MISSING required build/source file: ${file}`);failures++;}
}
const index=await readFile(resolve(root,'client/index.html'),'utf8');
for(const url of [...index.matchAll(/(?:href|src)="(\/[^"?#]+)"/g)].map(match=>match[1]).filter((v):v is string=>!!v)) {
  if(url==='/src/main.ts')continue; // Vite's source entry is bundled in production.
  try {await access(resolve(publicDir,'.'+url));}
  catch {console.error(`MISSING HTML reference ${url}`);failures++;}
}
const css=await readFile(resolve(root,'client/src/style.css'),'utf8');
for(const url of [...css.matchAll(/url\(['"]?(\/[^)'"#]+)['"]?\)/g)].map(match=>match[1]).filter((v):v is string=>!!v)) {
  try {await access(resolve(publicDir,'.'+url));}
  catch {console.error(`MISSING CSS reference ${url}`);failures++;}
}
const browserCode=await readFile(resolve(root,'client/src/main.ts'),'utf8');
if(/\b(?:https?|wss?):\/\/(?:localhost|127\.0\.0\.1)\b/i.test(browserCode)){
  console.error('Browser networking must use relative URLs, not absolute loopback URLs');failures++;
}
const ignored=new Set(['node_modules','dist','data','releases','.git']);
let files=0,bytes=0,assets=0,assetBytes=0;
async function walk(path:string) {
  for(const entry of await readdir(path,{withFileTypes:true})) {
    if(entry.isDirectory()) {if(!ignored.has(entry.name))await walk(resolve(path,entry.name));continue;}
    const full=resolve(path,entry.name);const info=await stat(full);
    files++;bytes+=info.size;
    if(relative(publicDir,full).startsWith('assets/')) {assets++;assetBytes+=info.size;}
  }
}
await walk(root);
console.info(`Audited ${required.length} runtime asset references; ${files} source files / ${bytes} bytes; ${assets} assets / ${assetBytes} bytes.`);
if(failures)process.exitCode=1;
