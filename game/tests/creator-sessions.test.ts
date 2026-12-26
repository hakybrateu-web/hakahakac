import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { WebcastEvent } from 'tiktok-live-connector';
import { startApp } from '../server/src/index';
import type { ConnectorLike } from '../server/src/live';

class Fake extends EventEmitter implements ConnectorLike {
  constructor(readonly handle:string){super();}
  async connect(){return {roomId:`room-${this.handle}`};}
  async disconnect(){}
}
const pause=()=>new Promise(resolve=>setTimeout(resolve,20));
const user={id:'987654321987654321',displayId:'same_viewer',nickname:'Viewer',avatarThumb:{urlList:[]}};

test('different creators have isolated checkpoints and stale connector messages cannot cross rooms',async()=>{
  const dataDir=join(tmpdir(),`arena-creators-${randomUUID()}`);
  const instances:Fake[]=[];
  const options={port:0,useVite:false,adminToken:'long-test-operator-secret',allowRemoteUsernameOnly:false,dataDir,
    connectorFactory:(handle:string)=>{const fake=new Fake(handle);instances.push(fake);return fake;}};
  const app=await startApp(options);
  const base=`http://127.0.0.1:${app.port}`;
  const connect=async(handle:string)=>{
    const res=await fetch(`${base}/api/connect`,{method:'POST',headers:{'Content-Type':'application/json','X-Admin-Token':'long-test-operator-secret'},body:JSON.stringify({username:handle})});
    assert.equal(res.status,202);await pause();
  };
  try {
    await connect('creator_one');
    instances[0]!.emit(WebcastEvent.LIKE,{common:{msgId:'like-1',roomId:'room-creator_one'},user,count:54,total:'99'});
    assert.equal(app.game.players.get(user.id)?.likes,54);
    await connect('creator_two');
    assert.equal(app.game.players.size,0);
    instances[0]!.emit(WebcastEvent.LIKE,{common:{msgId:'like-stale',roomId:'room-creator_one'},user,count:100,total:'101'});
    assert.equal(app.game.players.size,0);
    instances[1]!.emit(WebcastEvent.LIKE,{common:{msgId:'like-2',roomId:'room-creator_two'},user,count:1,total:'1'});
    assert.equal(app.game.players.get(user.id)?.likes,1);
    const disconnected=await fetch(`${base}/api/disconnect`,{method:'POST',headers:{'Content-Type':'application/json','X-Admin-Token':'long-test-operator-secret'},body:'{}'});
    assert.equal(disconnected.status,200);
    const offlineTime=app.game.time;
    await new Promise(resolve=>setTimeout(resolve,75));
    assert.equal(app.game.time,offlineTime,'offline LIVE combat must not progress from a checkpoint');
    await connect('creator_two');
    // An unreadable target must not silently replace the current creator.
    const corrupt=join(dataDir,'creators/creator_three.json');
    await mkdir(join(dataDir,'creators'),{recursive:true});
    await writeFile(corrupt,'{corrupted checkpoint');
    const failed=await fetch(`${base}/api/connect`,{method:'POST',headers:{'Content-Type':'application/json','X-Admin-Token':'long-test-operator-secret'},body:JSON.stringify({username:'creator_three'})});
    assert.equal(failed.status,500);
    assert.equal(app.game.creator,'creator_two');
    assert.equal(app.game.players.get(user.id)?.likes,1);
    assert.equal(await readFile(corrupt,'utf8'),'{corrupted checkpoint');
  } finally {await app.close();}
  const a=JSON.parse(await readFile(join(dataDir,'creators/creator_one.json'),'utf8')) as {creator:string;players:{likes:number}[]};
  const b=JSON.parse(await readFile(join(dataDir,'creators/creator_two.json'),'utf8')) as {creator:string;players:{likes:number}[]};
  assert.equal(a.creator,'creator_one');assert.equal(a.players[0]?.likes,54);
  assert.equal(b.creator,'creator_two');assert.equal(b.players[0]?.likes,1);
  const next=await startApp(options);
  try {
    const res=await fetch(`http://127.0.0.1:${next.port}/api/connect`,{method:'POST',headers:{'Content-Type':'application/json','X-Admin-Token':'long-test-operator-secret'},body:JSON.stringify({username:'creator_one'})});
    assert.equal(res.status,202);await pause();
    assert.equal(next.game.players.get(user.id)?.likes,54);
  } finally {await next.close();await rm(dataDir,{recursive:true,force:true});}
});
