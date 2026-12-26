import test from 'node:test';
import assert from 'node:assert/strict';
import { EventNormalizer } from '../server/src/normalize';
import { allowedAvatarUrl, AvatarCache } from '../server/src/avatar';

const user={
  id:'7291348295732190001',displayId:'real_creator_viewer',nickname:'Real Viewer',
  avatarThumb:{urlList:['https://p16-sign-va.tiktokcdn.com/avatar?sig=abc']},
};
const common=(msgId:string)=>({msgId,roomId:'123456789'});

test('v2.6 like fixture uses batch count, stable user ID and avatar; duplicates are ignored',()=>{
  const normalizer=new EventNormalizer();
  const payload={common:common('like-1'),user,count:57,total:'99999'};
  const event=normalizer.normalize('like',payload);
  assert.equal(event?.kind,'like');
  if(event?.kind==='like'){
    assert.equal(event.count,57);
    assert.equal(event.viewer.id,user.id);
    assert.equal(event.viewer.username,'real_creator_viewer');
    assert.equal(event.viewer.avatarUrl,'https://p16-sign-va.tiktokcdn.com/avatar?sig=abc');
  }
  assert.equal(normalizer.normalize('like',payload),null);
  const next=normalizer.normalize('like',{...payload,common:common('like-2'),count:3,total:'100002'});
  assert.equal(next?.kind,'like');
  assert.equal((next as {count:number}).count,3);
});

test('fallback like fingerprint suppresses immediate replay but not later identical real batches',()=>{
  let now=1_000;
  const norm=new EventNormalizer(()=>now);
  const data={user,count:2,total:'1200'};
  assert.ok(norm.normalize('like',data));
  assert.equal(norm.normalize('like',data),null);
  now+=1801;
  assert.ok(norm.normalize('like',data));
});

test('streak waits for terminal message; cumulative repeatCount counted only once',()=>{
  const norm=new EventNormalizer();
  const base={common:common('gift-msg-1'),user,giftId:'GIFT-123',groupId:'group-456',
    gift:{type:1,diamondCount:5,name:'Test Gift'},repeatCount:3,repeatEnd:0};
  assert.equal(norm.normalize('gift',base),null);
  const final=norm.normalize('gift',{...base,common:common('gift-msg-2'),repeatEnd:1});
  assert.equal(final?.kind,'gift');
  if(final?.kind==='gift') {
    assert.equal(final.repeatCount,3);
    assert.equal(final.diamondCount,5);
    assert.equal(final.giftId,'GIFT-123');
  }
  assert.equal(norm.normalize('gift',{...base,common:common('gift-msg-3'),repeatEnd:1}),null);
});

test('distinct non-streak gift messages count separately, never infer missing diamond cost',()=>{
  const norm=new EventNormalizer();
  const base={user,giftId:'111',gift:{type:0,name:'Mystery'},repeatCount:1,repeatEnd:1};
  const a=norm.normalize('gift',{...base,common:common('g1')});
  const b=norm.normalize('gift',{...base,common:common('g2')});
  assert.equal(a?.kind,'gift');assert.equal(b?.kind,'gift');
  if(a?.kind==='gift')assert.equal(a.diamondCount,null);
  const priced=norm.normalize('gift',{...base,common:common('g3'),gift:{...base.gift,diamondCount:0},extendedGiftInfo:{diamond_count:100}});
  if(priced?.kind==='gift')assert.equal(priced.diamondCount,100);
});

test('follow, join and comment use nested user; missing stable ID is discarded',()=>{
  const norm=new EventNormalizer();
  assert.equal(norm.normalize('follow',{common:common('follow'),user})?.kind,'follow');
  assert.equal(norm.normalize('member',{common:common('join'),user})?.kind,'member');
  const comment=norm.normalize('chat',{common:common('chat'),user,content:'Hello arena'});
  assert.equal(comment?.kind,'chat');
  if(comment?.kind==='chat')assert.equal(comment.text,'Hello arena');
  assert.equal(norm.normalize('like',{user:{displayId:'nameonly'},count:5}),null);
});

test('avatar URL policy rejects SSRF, credentials, http, redirects to localhost',async()=>{
  assert.equal(allowedAvatarUrl('https://p16.tiktokcdn.com/avatar'), 'https://p16.tiktokcdn.com/avatar');
  for(const input of ['http://p16.tiktokcdn.com/a','https://localhost/a','https://127.0.0.1/a',
    'https://tiktokcdn.com.evil.example/a','https://user:pass@p16.tiktokcdn.com/a','file:///etc/passwd']) {
    assert.equal(allowedAvatarUrl(input),null,input);
  }
  let fetches=0;
  const fakeFetch=async()=>{fetches++;return new Response(new Uint8Array([1,2,3]),{status:200,headers:{'Content-Type':'image/png'}});};
  const cache=new AvatarCache(fakeFetch as typeof fetch);
  const player={id:user.id,avatarUrl:'https://p16.tiktokcdn.com/avatar'};
  assert.equal((await cache.get(player))?.bytes.length,3);
  assert.equal((await cache.get(player))?.bytes.length,3);
  assert.equal(fetches,1);
  assert.equal(await cache.get({id:'evil',avatarUrl:'https://localhost/secret'}),null);
  assert.equal(fetches,1);
});

test('avatar proxy rejects oversized, non-image and off-host redirected payloads',async()=>{
  const fakeFetch=async()=>new Response(null,{status:302,headers:{location:'http://127.0.0.1/secret'}});
  const cache=new AvatarCache(fakeFetch as typeof fetch);
  assert.equal(await cache.get({id:'u1',avatarUrl:'https://p16.tiktokcdn.com/avatar'}),null);
  const huge=new AvatarCache((async()=>new Response(new Uint8Array(300_000),{headers:{'Content-Type':'image/png'}})) as typeof fetch);
  assert.equal(await huge.get({id:'u2',avatarUrl:'https://p16.tiktokcdn.com/avatar'}),null);
});
