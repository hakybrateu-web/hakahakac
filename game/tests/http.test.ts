import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import { startApp } from '../server/src/index';
import type { ServerMessage } from '../shared/types';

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
const location=()=>join(tmpdir(),`boss-arena-test-${randomUUID()}.json`);

test('server starts, WebSocket streams actual simulation state and ignores viewer commands',async()=>{
  const path=location();
  const app=await startApp({port:0,mode:'simulation',useVite:false,openDevControls:true,statePath:path,seedSimulation:false});
  const base=`http://127.0.0.1:${app.port}`;
  const ws=new WebSocket(`ws://127.0.0.1:${app.port}/ws`);
  const opened=new Promise<void>((resolve,reject)=>{ws.once('open',()=>resolve());ws.once('error',reject);});
  try {
    const health=await fetch(`${base}/api/health`);assert.equal(health.status,200);
    assert.match(health.headers.get('content-security-policy')??'',/img-src[^;]*blob:/,
      'Phaser loads same-origin image Blob URLs under the production CSP');
    assert.equal((await health.json() as {ok:boolean}).ok,true);
    assert.equal((await (await fetch(`${base}/api/status`)).json() as {players:number}).players,0);
    await opened;
    ws.send(JSON.stringify({kind:'gift',gift:'injected',diamonds:5000}));
    await new Promise(resolve=>setTimeout(resolve,40));
    assert.equal(app.game.players.size,0,'viewers cannot forge game events via WS');
    const pong=nextMessage(ws,item=>item.type==='pong');ws.send('ping');
    assert.equal((await pong).type,'pong');
    const snapshot=nextMessage(ws,item=>item.type==='snapshot'&&item.totals.players===1);
    const response=await fetch(`${base}/api/dev/event`,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({kind:'like',id:'sim-1',count:51})});
    assert.equal(response.status,200);
    const view=await snapshot;
    if(view.type==='snapshot'){
      assert.equal(view.players[0]?.likes,51);assert.equal(view.players[0]?.weaponLevel,2);
      assert.equal(view.mode,'simulation');
    }
    const follow=await fetch(`${base}/api/dev/event`,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({kind:'follow',id:'sim-1'})});
    assert.equal(follow.status,200);
    assert.equal(app.game.players.get('sim-1')?.maxHp,175);
    const avatar=await fetch(`${base}/api/avatar/sim-1`);assert.equal(avatar.status,404);
    const boss=await fetch(`${base}/api/dev/defeat`,{method:'POST'});assert.equal(boss.status,200);
    assert.equal(app.game.boss.transition,true);
  } finally {ws.close();await app.close();}
  const saved=JSON.parse(await readFile(path,'utf8')) as {players:unknown[]};
  assert.equal(saved.players.length,1);
  await rm(path,{force:true});
});

test('LIVE mode never enables simulation routes; operator key and origin are enforced',async()=>{
  const path=location();
  const app=await startApp({port:0,mode:'live',useVite:false,adminToken:'secret-operator-key-long',statePath:path});
  const base=`http://127.0.0.1:${app.port}`;
  try {
    const status=await (await fetch(`${base}/api/status`)).json() as {mode:string;connection:string;players:number};
    assert.equal(status.mode,'live');assert.equal(status.connection,'idle');assert.equal(status.players,0);
    let response=await fetch(`${base}/api/dev/event`,{method:'POST',body:'{}'});
    assert.equal(response.status,404);
    response=await fetch(`${base}/api/connect`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{"username":"creator"}'});
    assert.equal(response.status,403);
    response=await fetch(`${base}/api/connect`,{method:'POST',headers:{'Content-Type':'application/json',
      'X-Admin-Token':'secret-operator-key-long','Origin':'https://attacker.example'},body:'{"username":"creator"}'});
    assert.equal(response.status,403);
    const forbiddenSocket=new WebSocket(`ws://127.0.0.1:${app.port}/ws`,{headers:{Origin:'https://attacker.example'}});
    const socketRejected=await new Promise<boolean>(resolve=>{
      forbiddenSocket.once('open',()=>resolve(false));
      forbiddenSocket.once('error',()=>resolve(true));
      forbiddenSocket.once('close',()=>resolve(true));
    });
    assert.equal(socketRejected,true,'cross-origin viewer sockets must be rejected');
    response=await fetch(`${base}/api/connect`,{method:'POST',headers:{'Content-Type':'application/json',
      'X-Admin-Token':'secret-operator-key-long'},body:'{"username":"bad username!"}'});
    assert.equal(response.status,400,'reject input before making any external connection');
  } finally {await app.close();await rm(path,{force:true});}
});

test('HTTP body bounds and avatar proxy do not expose arbitrary files',async()=>{
  const path=location();const app=await startApp({port:0,mode:'simulation',useVite:false,openDevControls:true,statePath:path,seedSimulation:false});
  const base=`http://127.0.0.1:${app.port}`;
  try {
    const large=await fetch(`${base}/api/dev/event`,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({kind:'like',text:'a'.repeat(9000)})});
    assert.equal(large.status,400);
    assert.equal((await fetch(`${base}/api/avatar/%2e%2e`)).status,404);
    assert.equal((await fetch(`${base}/api/avatar/%ZZ`)).status,400);
    assert.equal((await fetch(`${base}/assets/missing.png`)).status,404);
  } finally {await app.close();await rm(path,{force:true});}
});
