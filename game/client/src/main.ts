import './style.css';
import { mountGame } from './game';
import type { ArenaEffect, GameSnapshot, PublicStatus, RankEntry, ServerMessage } from '../../shared/types';

const byId=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const ranking=byId('ranking');
const activity=byId('activity-feed');
const badge=byId('status-badge');
const strip=byId('connection-strip');
const connectionDetail=byId('connection-detail');
const settings=byId('settings');
const form=byId<HTMLFormElement>('connect-form');
const creator=byId<HTMLInputElement>('creator-input');
const tokenInput=byId<HTMLInputElement>('token-input');
const localBrowser=location.hostname==='localhost'||location.hostname==='127.0.0.1';
let usernameOnly=localBrowser;
let shownAccessNotice=false;
let lastConnection:PublicStatus['connection']='idle';
byId('operator-key-field').classList.toggle('hidden',usernameOnly);
const message=byId('settings-message');
if(localBrowser)message.textContent='Checking local control access…';
const toast=byId('toast');
const soundButton=byId<HTMLButtonElement>('sound-toggle');
const connectButton=byId<HTMLButtonElement>('connect-button');
const disconnectButton=byId<HTMLButtonElement>('disconnect-button');
const settingsStatus=byId('settings-status');
const calloutBox=byId('callout');
const calloutTitle=byId('callout-title');
const calloutSub=byId('callout-sub');
let lastFeed='';
let socket:WebSocket|null=null;
let reconnectTimer:number|undefined;
let retry=0;
let calloutTimer:number|undefined;
let toastTimer:number|undefined;
let audioOn=false;

const {scene,game}=mountGame({callout,loadError:(asset)=>showToast(`Asset did not load: ${asset}`)});
const audioSettings=(()=>{
  try {return JSON.parse(localStorage.getItem('arena-audio')||'{}') as {music?:number;effects?:number};}
  catch {return {} as {music?:number;effects?:number};}
})();
const musicSlider=byId<HTMLInputElement>('music-volume');
const effectsSlider=byId<HTMLInputElement>('sfx-volume');
musicSlider.value=String(audioSettings.music??36);
effectsSlider.value=String(audioSettings.effects??55);
soundButton.classList.add('muted');
function saveVolumes() {
  const music=Number(musicSlider.value)/100,effects=Number(effectsSlider.value)/100;
  scene.setVolumes(music,effects);
  try {localStorage.setItem('arena-audio',JSON.stringify({music:Number(musicSlider.value),effects:Number(effectsSlider.value)}));}
  catch { /* private browsing */ }
}
musicSlider.addEventListener('input',saveVolumes);
effectsSlider.addEventListener('input',saveVolumes);
saveVolumes();
soundButton.addEventListener('click',()=>{
  if(!scene.sys.isActive()) {showToast('Audio is still loading. Try again in a moment.');return;}
  audioOn=scene.toggleAudio();
  soundButton.classList.toggle('muted',!audioOn);
  soundButton.setAttribute('aria-label',audioOn?'Mute audio':'Enable audio');
  showToast(audioOn?'Audio enabled':'Audio muted');
});
game.events.once('ready',()=>game.canvas?.addEventListener('webglcontextlost',(event)=>{
  event.preventDefault();
  showToast('Graphics context lost. Reload with ?renderer=canvas for Canvas mode.');
}));

function callout(title:string,sub:string,tone:'red'|'gold'|'cyan') {
  window.clearTimeout(calloutTimer);
  calloutTitle.textContent=title;
  calloutSub.textContent=sub;
  calloutBox.className=`callout ${tone}`;
  calloutTimer=window.setTimeout(()=>calloutBox.classList.add('hidden'),2400);
}
function showToast(text:string) {
  toast.textContent=text;
  toast.classList.remove('hidden');
  window.clearTimeout(toastTimer);
  toastTimer=window.setTimeout(()=>toast.classList.add('hidden'),3700);
}
function settingsMessage(text:string,error=false) {
  message.textContent=text;
  message.classList.toggle('error',error);
}
function renderStatus(data:PublicStatus) {
  lastConnection=data.connection;
  usernameOnly=data.remoteControlOpen||(!data.operatorRequired&&localBrowser);
  byId('operator-key-field').classList.toggle('hidden',usernameOnly);
  if(!shownAccessNotice) {
    shownAccessNotice=true;
    if(data.remoteControlOpen)settingsMessage('Preview controls are open: anyone with this URL can switch creators. Do not share this link.');
    else if(data.operatorRequired)settingsMessage('This server requires its operator key for LIVE controls, including on localhost.');
    else if(localBrowser)settingsMessage('Enter only the LIVE creator username. No operator key is needed on this device.');
    else settingsMessage('Remote controls are locked. Open localhost or explicitly enable a short-lived username-only preview.');
  }
  const live=data.connection==='connected';
  const networkIssue=data.connection==='reconnecting'&&data.detail.startsWith('This server cannot reach TikTok');
  const label=live?`LIVE · @${data.creator||''}`:networkIssue?'NETWORK ERROR':
    data.connection==='reconnecting'?'RECONNECTING':data.connection==='connecting'?'CONNECTING':
    data.connection==='offline'?'CREATOR OFFLINE':'AWAITING LIVE';
  badge.textContent='';const light=document.createElement('i');badge.append(light,document.createTextNode(` ${label}`));
  badge.className=`status-badge ${live?'live':'offline'}`;
  document.title=live?'Boss Arena | LIVE':'Boss Arena | Awaiting LIVE';
  byId('desktop-headline').textContent=live?'THE\nARENA\nIS LIVE.':'THE\nARENA\nAWAITS.';
  strip.className=`connection-strip ${live?'live':''}`;
  connectionDetail.textContent=data.detail;
  const combatState=document.querySelector('.auto-label b');
  if(combatState)combatState.textContent=live?'ACTIVE':'STANDBY';
  settingsStatus.textContent=live?`LIVE CONNECTED · @${data.creator}`:
    networkIssue?'SERVER CANNOT REACH TIKTOK · RETRYING':`LIVE INPUT · ${data.connection.toUpperCase()}`;
  settingsStatus.classList.toggle('live',live);
  settingsStatus.classList.toggle('error',networkIssue);
  // The modal covers the narrow status strip: show the real failure here too.
  if(networkIssue||data.connection==='reconnecting'||data.connection==='offline'||data.connection==='error')
    settingsMessage(data.detail,true);
  else if(live)settingsMessage(`Connected to @${data.creator}. Waiting for real audience events.`);
  else if(data.connection==='disconnected')settingsMessage('Disconnected from creator.');
  disconnectButton.disabled=data.connection==='idle'||data.connection==='disconnected';
  if(data.creator && creator.value!==data.creator && document.activeElement!==creator)creator.value=data.creator;
}
function formatDamage(value:number) {
  if(value>=1_000_000)return `${(value/1_000_000).toFixed(1)}M`;
  if(value>=1000)return `${(value/1000).toFixed(1)}K`;
  return String(Math.round(value));
}
const rankClasses=['rank-one','rank-two','rank-three','rank-four','rank-five'];
interface RankCard {root:HTMLElement;avatar:HTMLImageElement;name:HTMLElement;damage:HTMLElement;id:string|null;hasAvatar:boolean}
const rankCards:RankCard[]=[];
for(let i=0;i<5;i++) {
  const root=document.createElement('article');root.className=`rank-card ${rankClasses[i]}`;
  const top=document.createElement('div');top.className='rank-top';
  const number=document.createElement('span');number.className='rank-number';number.textContent=String(i+1);
  const avatar=document.createElement('img');avatar.className='rank-avatar';avatar.alt='';
  avatar.src='/assets/ui/avatar-fallback.png';
  avatar.onerror=()=>{avatar.onerror=null;avatar.src='/assets/ui/avatar-fallback.png';};
  const name=document.createElement('span');name.className='rank-name';name.textContent='—';
  const damage=document.createElement('div');damage.className='rank-damage';damage.textContent='0 DMG';
  top.append(number,avatar);root.append(top,name,damage);ranking.append(root);
  rankCards.push({root,avatar,name,damage,id:null,hasAvatar:false});
}
function renderRanking(entries:RankEntry[]) {
  entries.slice(0,5).forEach((entry,i)=>{
    const card=rankCards[i];if(!card)return;
    if(card.id!==entry.id) {
      if(card.id!==null) {
        card.root.classList.remove('overtake');void card.root.offsetWidth;card.root.classList.add('overtake');
      }
      card.id=entry.id;
      card.avatar.src=entry.avatar?`/api/avatar/${encodeURIComponent(entry.id)}`:'/assets/ui/avatar-fallback.png';
    } else if(card.hasAvatar!==entry.avatar) {
      // A subsequent LIVE event may supply the real portrait after the first like.
      card.avatar.src=entry.avatar?`/api/avatar/${encodeURIComponent(entry.id)}`:'/assets/ui/avatar-fallback.png';
    }
    card.hasAvatar=entry.avatar;
    if(card.name.textContent!==entry.username)card.name.textContent=entry.username;
    card.root.setAttribute('aria-label',`${i+1}. ${entry.username}, ${Math.round(entry.damage)} damage`);
    card.name.title=entry.username;
    const text=`${formatDamage(entry.damage)} DMG`;
    if(card.damage.textContent!==text)card.damage.textContent=text;
    card.root.style.opacity=entry.alive?'1':'.68';
  });
  for(let i=entries.length;i<5;i++) {
    const card=rankCards[i];if(!card)continue;
    if(card.id!==null)card.avatar.src='/assets/ui/avatar-fallback.png';
    card.id=null;card.hasAvatar=false;card.name.textContent='—';card.name.title='';card.damage.textContent='0 DMG';card.root.style.opacity='.56';
    card.root.removeAttribute('aria-label');
  }
}
function renderSnapshot(snapshot:GameSnapshot) {
  scene.setSnapshot(snapshot);
  byId('boss-level').textContent=`BOSS LV.${String(snapshot.boss.level).padStart(2,'0')}`;
  byId('boss-name').textContent=snapshot.boss.transition?'ARENA CLEARED':snapshot.boss.name;
  byId('boss-phase').textContent=snapshot.boss.transition?'VICTORY':`PHASE ${snapshot.boss.phase===2?'II':'I'}`;
  byId('boss-hp').textContent=`${Math.ceil(snapshot.boss.hp).toLocaleString('en-US')} / ${snapshot.boss.maxHp.toLocaleString('en-US')} HP`;
  byId('boss-health-fill').style.width=`${Math.max(0,Math.min(100,snapshot.boss.hp/snapshot.boss.maxHp*100))}%`;
  byId('fighter-count').textContent=`${String(snapshot.totals.players).padStart(2,'0')} FIGHTERS`;
  renderRanking(snapshot.ranking);
  const feedKey=snapshot.feed.map(item=>item.id).join(',');
  if(feedKey!==lastFeed) {
    lastFeed=feedKey;
    if(snapshot.feed.length) {
      const rows=snapshot.feed.slice(-3).map(item=>{
        const row=document.createElement('p');row.className=`feed-row ${item.tone}`;
        row.textContent=item.text;return row;
      });
      activity.replaceChildren(...rows);
    } else {
      const empty=document.createElement('p');empty.className='feed-empty';
      empty.textContent='Waiting for the first real LIVE fighter.';
      activity.replaceChildren(empty);
    }
  }
}
function renderEffects(effects:ArenaEffect[]) {scene.effects(effects);}
function socketUrl() {
  const url=new URL('/ws',location.href);url.protocol=location.protocol==='https:'?'wss:':'ws:';return url;
}
function openSocket() {
  if(socket?.readyState===WebSocket.OPEN||socket?.readyState===WebSocket.CONNECTING)return;
  try {socket=new WebSocket(socketUrl());}
  catch {queueReconnect();return;}
  socket.onopen=()=>{retry=0;window.clearTimeout(reconnectTimer);};
  socket.onmessage=(event:MessageEvent<string>)=>{
    try {
      const data=JSON.parse(event.data) as ServerMessage;
      if(data.type==='snapshot')renderSnapshot(data);
      if(data.type==='effects')renderEffects(data.effects);
      if(data.type==='status')renderStatus(data.data);
    }catch(error){console.warn('Invalid arena message:',error);}
  };
  socket.onclose=()=>{
    socket=null;
    connectionDetail.textContent='Arena server unavailable · reconnecting…';
    badge.className='status-badge offline';
    badge.textContent='SERVER OFFLINE';
    document.title='Boss Arena | Server Offline';
    byId('desktop-headline').textContent='ARENA\nSERVER\nOFFLINE.';
    const combatState=document.querySelector('.auto-label b');
    if(combatState)combatState.textContent='STANDBY';
    queueReconnect();
  };
  socket.onerror=()=>socket?.close();
}
function queueReconnect() {
  window.clearTimeout(reconnectTimer);
  const delay=Math.min(15_000,800*2**Math.min(retry++,5));
  reconnectTimer=window.setTimeout(openSocket,delay);
}
void fetch('/api/status').then(res=>res.json()).then((data:PublicStatus)=>renderStatus(data)).catch(()=>{
  connectionDetail.textContent='Arena backend is not available';queueReconnect();
});
openSocket();

byId('open-settings').addEventListener('click',()=>settings.classList.remove('hidden'));
byId('close-settings').addEventListener('click',()=>settings.classList.add('hidden'));
settings.addEventListener('click',(event)=>{if(event.target===settings)settings.classList.add('hidden');});
document.addEventListener('keydown',(event)=>{if(event.key==='Escape')settings.classList.add('hidden');});
try {tokenInput.value=sessionStorage.getItem('arena-operator-token')??'';}catch { /* private browsing */ }
async function api(path:string,body:Record<string,unknown>={}) {
  const token=usernameOnly?'':tokenInput.value.trim();
  if(token)try {sessionStorage.setItem('arena-operator-token',token);}catch { /* private browsing */ }
  const response=await fetch(path,{
    method:'POST',headers:{'Content-Type':'application/json',...(token?{'X-Admin-Token':token}:{})},
    body:JSON.stringify(body),
  });
  const data=await response.json() as {error?:string};
  if(!response.ok)throw new Error(data.error??`Server returned ${response.status}`);
  return data;
}
form.addEventListener('submit',event=>{
  event.preventDefault();
  connectButton.disabled=true;
  settingsMessage('Connecting… the creator must be broadcasting.');
  void api('/api/connect',{username:creator.value}).then(()=>{
    // A fast connector failure may arrive over WebSocket before HTTP 202.
    // Never overwrite that failure with a misleading success message.
    if(lastConnection==='connecting') {
      settingsMessage('Connection request accepted. Waiting for the LIVE server…');
      showToast('Connecting to LIVE creator…');
    }
  }).catch(error=>settingsMessage((error as Error).message,true)).finally(()=>{connectButton.disabled=false;});
});
disconnectButton.addEventListener('click',()=>{
  void api('/api/disconnect').then(()=>showToast('Disconnected from creator')).catch(error=>settingsMessage((error as Error).message,true));
});
