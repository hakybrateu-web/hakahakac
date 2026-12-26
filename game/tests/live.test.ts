import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { ControlEvent, TikTokLiveConnection, WebcastEvent } from 'tiktok-live-connector';
import { creatorHandle, LiveBridge, type ConnectorLike } from '../server/src/live';
import type { ArenaEvent } from '../shared/types';

class FakeConnector extends EventEmitter implements ConnectorLike {
  closed=false;
  async connect(){return {roomId:'room-42'};}
  async disconnect(){this.closed=true;}
}
const wait=(ms=15)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
const user={id:'123456789123456789',displayId:'viewer',nickname:'Viewer',avatarThumb:{urlList:[]}};

test('actual installed connector v2.6 initializes by username without any network call',()=>{
  const connection=new TikTokLiveConnection('some_creator',{processInitialData:false});
  assert.equal(connection.isConnected,false);
  assert.equal(connection.options.processInitialData,false);
  assert.equal(typeof connection.connect,'function');
  assert.equal(WebcastEvent.LIKE,'like');assert.equal(WebcastEvent.GIFT,'gift');
  assert.equal(WebcastEvent.FOLLOW,'follow');assert.equal(ControlEvent.DISCONNECTED,'disconnected');
});

test('creator handle is validated, no URL or arbitrary address is accepted',()=>{
  assert.equal(creatorHandle('@mama.belania'),'mama.belania');
  assert.equal(creatorHandle('valid_123'),'valid_123');
  assert.equal(creatorHandle('https://tiktok.com/@owner/live'),null);
  assert.equal(creatorHandle('a'),null);assert.equal(creatorHandle('x'.repeat(25)),null);
});

test('bridge subscribes before connect, forwards real-shaped events and reports status',async()=>{
  const fake=new FakeConnector();const events:ArenaEvent[]=[];const states:string[]=[];
  const bridge=new LiveBridge(e=>events.push(e),s=>states.push(s.connection),()=>fake);
  await bridge.connect('@creator.name');await wait();
  assert.equal(bridge.state.connection,'connected');assert.equal(bridge.state.roomId,'room-42');
  fake.emit(WebcastEvent.LIKE,{common:{msgId:'L1',roomId:'room-42'},user,count:6,total:'123'});
  fake.emit(WebcastEvent.FOLLOW,{common:{msgId:'F1',roomId:'room-42'},user});
  fake.emit(WebcastEvent.GIFT,{common:{msgId:'G1',roomId:'room-42'},user,
    giftId:'rose-id',gift:{name:'Rose',diamondCount:1,type:0},repeatCount:1,repeatEnd:1});
  fake.emit(WebcastEvent.MEMBER,{common:{msgId:'M1',roomId:'room-42'},user});
  fake.emit(WebcastEvent.CHAT,{common:{msgId:'C1',roomId:'room-42'},user,content:'join'});
  assert.deepEqual(events.map(e=>e.kind),['like','follow','gift','member','chat']);
  assert.ok(states.includes('connecting'));assert.ok(states.includes('connected'));
  await bridge.disconnect();assert.equal(fake.closed,true);assert.equal(bridge.state.connection,'disconnected');
});

test('disconnect schedules reconnect, old listeners cannot replay events',async()=>{
  const instances:FakeConnector[]=[];const events:ArenaEvent[]=[];
  const bridge=new LiveBridge(e=>events.push(e),()=>{},()=>{
    const fake=new FakeConnector();instances.push(fake);return fake;
  },()=>5);
  await bridge.connect('creator');await wait();
  const old=instances[0]!;
  old.emit(ControlEvent.DISCONNECTED,{code:1006,reason:'network'});
  assert.equal(bridge.state.connection,'reconnecting');
  await wait(25);assert.equal(instances.length,2);assert.equal(bridge.state.connection,'connected');
  old.emit(WebcastEvent.LIKE,{common:{msgId:'old',roomId:'room-42'},user,count:500});
  assert.equal(events.length,0);
  await bridge.disconnect();assert.equal(bridge.state.connection,'disconnected');
  instances[1]!.emit(ControlEvent.DISCONNECTED,{code:1006});
  await wait(20);assert.equal(instances.length,2,'manual disconnect must cancel retries');
});

test('offline creator becomes offline/retrying instead of masquerading as LIVE',async()=>{
  class Offline extends FakeConnector {override async connect():Promise<{roomId:string}>{throw new Error('UserOfflineError: user not live');}}
  const bridge=new LiveBridge(()=>{},()=>{},()=>new Offline(),()=>1000);
  await bridge.connect('offline_creator');await wait();
  assert.equal(bridge.state.connection,'offline');assert.match(bridge.state.detail,/not live/i);
  await bridge.disconnect();
});

test('room lookup TLS failures report server reachability without claiming the creator is offline',async()=>{
  class Blocked extends FakeConnector {
    override async connect():Promise<{roomId:string}> {
      throw Object.assign(new Error('[fetchRoomIdRoute] Failed to retrieve Room ID from all sources.'),{
        config:{routeId:'fetchRoomIdRoute',requestErrs:[
          new Error('Client network socket disconnected before secure TLS connection was established'),
          new Error('Client network socket disconnected before secure TLS connection was established'),
          new Error('Euler Stream: business account required'),
        ]},
      });
    }
  }
  const bridge=new LiveBridge(()=>{},()=>{},()=>new Blocked(),()=>1000);
  await bridge.connect('creator');await wait();
  assert.equal(bridge.state.connection,'reconnecting');
  assert.match(bridge.state.detail,/server cannot reach TikTok/i);
  assert.match(bridge.state.detail,/broadcast may still be live/i);
  assert.doesNotMatch(bridge.state.detail,/business account|offline/i);
  await bridge.disconnect();
});
