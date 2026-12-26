import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebcastEvent } from 'tiktok-live-connector';
import WebSocket from 'ws';
import { startApp } from '../server/src/index';
import type { ConnectorLike } from '../server/src/live';
import type { ServerMessage } from '../shared/types';

class FakeConnector extends EventEmitter implements ConnectorLike {
  constructor(readonly handle:string){super();}
  async connect(){return {roomId:`room-${this.handle}`};}
  async disconnect(){}
}
function nextMessage(ws:WebSocket,predicate:(item:ServerMessage)=>boolean,timeout=2500) {
  return new Promise<ServerMessage>((resolve,reject)=>{
    const timer=setTimeout(()=>{ws.off('message',listener);reject(new Error('Timed out waiting for WS message'));},timeout);
    const listener=(raw:WebSocket.RawData)=>{
      const item=JSON.parse(raw.toString()) as ServerMessage;
      if(predicate(item)){clearTimeout(timer);ws.off('message',listener);resolve(item);}
    };
    ws.on('message',listener);
  });
}
const location=()=>join(tmpdir(),`boss-arena-test-${randomUUID()}`);
const operator='secret-operator-key-long';
const user={id:'7291348295732190001',displayId:'pilot_one',nickname:'Pilot One',avatarThumb:{urlList:[]}};

test('LIVE server is idle until a direct localhost browser connects by username alone; only connector events reach WS combat',async()=>{
  const dataDir=location();let connector:FakeConnector|undefined;
  const app=await startApp({port:0,useVite:false,adminToken:null,allowRemoteUsernameOnly:false,dataDir,
    connectorFactory:handle=>(connector=new FakeConnector(handle))});
  const base=`http://127.0.0.1:${app.port}`;
  const ws=new WebSocket(`ws://127.0.0.1:${app.port}/ws`);
  const opened=new Promise<void>((resolve,reject)=>{ws.once('open',()=>resolve());ws.once('error',reject);});
  try {
    const health=await fetch(`${base}/api/health`);assert.equal(health.status,200);
    assert.match(health.headers.get('content-security-policy')??'',/img-src[^;]*blob:/,
      'Phaser loads same-origin image Blob URLs under the production CSP');
    assert.deepEqual(await health.json(),{ok:true,bossLevel:1});
    const idle=await (await fetch(`${base}/api/status`)).json() as {connection:string;players:number;creator:string|null;remoteControlOpen:boolean;operatorRequired:boolean};
    assert.equal(idle.connection,'idle');assert.equal(idle.players,0);assert.equal(idle.creator,null);
    assert.equal(idle.remoteControlOpen,false);assert.equal(idle.operatorRequired,false);
    const remoteAttempt=await fetch(`${base}/api/connect`,{method:'POST',headers:{
      'Content-Type':'application/json','Host':'preview.example','X-Forwarded-Host':'preview.example',
      'Origin':'https://preview.example'},body:'{"username":"creator"}'});
    assert.equal(remoteAttempt.status,403,'default server must not open remote controls without explicit opt-in');
    assert.equal(app.game.time,0,'combat must not advance while LIVE is disconnected');
    await opened;
    ws.send(JSON.stringify({kind:'gift',gift:'forged',diamonds:5000}));
    await new Promise(resolve=>setTimeout(resolve,40));
    assert.equal(app.game.players.size,0,'viewers cannot forge gameplay events via WS');
    const pong=nextMessage(ws,item=>item.type==='pong');ws.send('ping');
    assert.equal((await pong).type,'pong');

    const connected=nextMessage(ws,item=>item.type==='status'&&item.data.connection==='connected');
    const response=await fetch(`${base}/api/connect`,{method:'POST',headers:{'Content-Type':'application/json',
      'Sec-Fetch-Site':'same-origin','Sec-Fetch-Mode':'cors','Sec-Fetch-Dest':'empty'},
      body:JSON.stringify({username:'creator'})});
    assert.equal(response.status,202);
    await connected;
    assert.equal(connector?.handle,'creator');
    const snapshot=nextMessage(ws,item=>item.type==='snapshot'&&item.totals.players===1);
    connector!.emit(WebcastEvent.LIKE,{common:{msgId:'like-51',roomId:'room-creator'},user,count:51,total:'51'});
    connector!.emit(WebcastEvent.FOLLOW,{common:{msgId:'follow-1',roomId:'room-creator'},user});
    const view=await snapshot;
    if(view.type==='snapshot'){
      assert.equal(view.players[0]?.likes,51);assert.equal(view.players[0]?.weaponLevel,2);
      assert.equal(view.players[0]?.hp,175);
      assert.equal(view.totals.players,1);
      assert.equal('mode' in view,false,'wire snapshots only report LIVE combat');
    }
    const player=app.game.players.get(user.id)!;
    ws.send(JSON.stringify({kind:'gift',id:user.id,gift:'forged',diamonds:5000}));
    await new Promise(resolve=>setTimeout(resolve,40));
    assert.equal(player.giftsReceived,0,'a connected viewer cannot forge gift rewards');
    assert.equal((await fetch(`${base}/api/avatar/${user.id}`)).status,404);
    const disconnected=await fetch(`${base}/api/disconnect`,{method:'POST',headers:{
      'Content-Type':'application/json','Origin':base},body:'{}'});
    assert.equal(disconnected.status,200,'same-origin browser can disconnect without a key');
  } finally {ws.close();await app.close();}
  const saved=JSON.parse(await readFile(join(dataDir,'creators/creator.json'),'utf8')) as {creator:string;players:{likes:number}[]};
  assert.equal(saved.creator,'creator');assert.equal(saved.players[0]?.likes,51);
  await rm(dataDir,{recursive:true,force:true});
});

test('removed developer routes stay 404; remote controls require key and local controls reject proxy or cross-origin requests',async()=>{
  const dataDir=location();
  const app=await startApp({port:0,useVite:false,adminToken:operator,allowRemoteUsernameOnly:false,dataDir,
    connectorFactory:handle=>new FakeConnector(handle)});
  const base=`http://127.0.0.1:${app.port}`;
  try {
    const status=await (await fetch(`${base}/api/status`)).json() as {connection:string;players:number;operatorRequired:boolean};
    assert.equal(status.connection,'idle');assert.equal(status.players,0);
    assert.equal(status.operatorRequired,true);
    assert.equal('mode' in status,false);
    for(const endpoint of ['/api/dev/event','/api/dev/seed','/api/dev/defeat']) {
      assert.equal((await fetch(`${base}${endpoint}`)).status,404);
      assert.equal((await fetch(`${base}${endpoint}`,{method:'POST',body:'{}'})).status,404);
      assert.equal((await fetch(`${base}${endpoint}`,{method:'POST',headers:{'X-Admin-Token':operator},body:'{}'})).status,404);
    }
    assert.equal(app.game.players.size,0);assert.equal(app.game.boss.level,1);
    let response=await fetch(`${base}/api/connect`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{"username":"creator"}'});
    assert.equal(response.status,403,'no-Origin clients cannot claim local browser access without Fetch Metadata');
    response=await fetch(`${base}/api/connect`,{method:'POST',headers:{'Content-Type':'application/json',
      'Sec-Fetch-Site':'cross-site','Sec-Fetch-Mode':'cors','Sec-Fetch-Dest':'empty'},body:'{"username":"creator"}'});
    assert.equal(response.status,403,'a cross-site request to localhost cannot claim local browser access');
    response=await fetch(`${base}/api/connect`,{method:'POST',headers:{'Content-Type':'application/json',
      'Origin':base,'X-Forwarded-Host':'public-preview.example'},body:'{"username":"creator"}'});
    assert.equal(response.status,403,'a proxy cannot turn remote viewers into localhost operators');
    response=await fetch(`${base}/api/connect`,{method:'POST',headers:{'Content-Type':'application/json',
      'Host':'public-preview.example','X-Forwarded-Host':'public-preview.example',
      'Origin':'https://public-preview.example'},body:'{"username":"creator"}'});
    assert.equal(response.status,403,'a remote host cannot connect by username alone');
    response=await fetch(`${base}/api/connect`,{method:'POST',headers:{'Content-Type':'application/json',
      'X-Admin-Token':operator,'Origin':'https://attacker.example'},body:'{"username":"creator"}'});
    assert.equal(response.status,403);
    const forbiddenSocket=new WebSocket(`ws://127.0.0.1:${app.port}/ws`,{headers:{Origin:'https://attacker.example'}});
    const socketRejected=await new Promise<boolean>(resolve=>{
      forbiddenSocket.once('open',()=>resolve(false));
      forbiddenSocket.once('error',()=>resolve(true));
      forbiddenSocket.once('close',()=>resolve(true));
    });
    assert.equal(socketRejected,true,'cross-origin viewer sockets must be rejected');
    response=await fetch(`${base}/api/connect`,{method:'POST',headers:{'Content-Type':'application/json',
      'Origin':base},body:'{"username":"creator"}'});
    assert.equal(response.status,403,'when a key is configured even a local-looking request needs it');
    response=await fetch(`${base}/api/connect`,{method:'POST',headers:{'Content-Type':'application/json',
      'Origin':base,'X-Admin-Token':operator},body:'{"username":"bad username!"}'});
    assert.equal(response.status,400,'reject invalid username before making an external connection');
    response=await fetch(`${base}/api/connect`,{method:'POST',headers:{'Content-Type':'application/json',
      'Host':'public-preview.example','X-Forwarded-Host':'public-preview.example',
      'Origin':'https://public-preview.example','X-Admin-Token':operator},body:'{"username":"creator"}'});
    assert.equal(response.status,202,'a remote operator with the correct key may connect');
    assert.equal(app.bridge.state.creator,'creator');
  } finally {await app.close();await rm(dataDir,{recursive:true,force:true});}
});

test('explicit preview opt-in accepts a public host by username only but still checks Origin',async()=>{
  const dataDir=location();let connector:FakeConnector|undefined;
  await assert.rejects(startApp({port:0,useVite:false,adminToken:operator,
    allowRemoteUsernameOnly:true,dataDir}),/Choose either ADMIN_TOKEN or ALLOW_REMOTE_USERNAME_ONLY/);
  const app=await startApp({port:0,useVite:false,adminToken:null,allowRemoteUsernameOnly:true,dataDir,
    connectorFactory:handle=>(connector=new FakeConnector(handle))});
  const base=`http://127.0.0.1:${app.port}`;
  try {
    const status=await (await fetch(`${base}/api/status`)).json() as {remoteControlOpen:boolean;operatorRequired:boolean};
    assert.equal(status.remoteControlOpen,true,'clients must see that public controls are open');
    assert.equal(status.operatorRequired,false);
    const headers={'Content-Type':'application/json','Host':'preview.example',
      'X-Forwarded-Host':'preview.example','Origin':'https://preview.example'};
    const wrongOrigin=await fetch(`${base}/api/connect`,{method:'POST',headers:{...headers,Origin:'https://attacker.example'},
      body:'{"username":"creator"}'});
    assert.equal(wrongOrigin.status,403);
    const connected=await fetch(`${base}/api/connect`,{method:'POST',headers,body:'{"username":"creator"}'});
    assert.equal(connected.status,202);
    assert.equal(connector?.handle,'creator');
    const disconnected=await fetch(`${base}/api/disconnect`,{method:'POST',headers,body:'{}'});
    assert.equal(disconnected.status,200);
  } finally {await app.close();await rm(dataDir,{recursive:true,force:true});}
});

test('HTTP body bounds and avatar proxy do not expose arbitrary files',async()=>{
  const dataDir=location();const app=await startApp({port:0,useVite:false,adminToken:operator,
    allowRemoteUsernameOnly:false,dataDir});
  const base=`http://127.0.0.1:${app.port}`;
  try {
    const large=await fetch(`${base}/api/connect`,{method:'POST',headers:{'Content-Type':'application/json',
      'X-Admin-Token':operator},body:JSON.stringify({username:'creator',padding:'a'.repeat(9000)})});
    assert.equal(large.status,400);
    assert.equal((await fetch(`${base}/api/avatar/%2e%2e`)).status,404);
    assert.equal((await fetch(`${base}/api/avatar/%ZZ`)).status,400);
    assert.equal((await fetch(`${base}/assets/missing.png`)).status,404);
  } finally {await app.close();await rm(dataDir,{recursive:true,force:true});}
});
