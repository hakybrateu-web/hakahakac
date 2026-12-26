import test from 'node:test';
import assert from 'node:assert/strict';
import { ArenaGame } from '../server/src/engine';
import { LIMITS, PLAYER_BASE } from '../shared/config';
import type { Viewer } from '../shared/types';

const viewer=(n=1):Viewer=>({id:String(7291348295732190000n+BigInt(n)),username:`pilot_${n}`,displayName:`Pilot ${n}`,avatarUrl:null});
const like=(game:ArenaGame,n:number,count:number,id=`like-${n}-${count}`)=>game.ingest({kind:'like',viewer:viewer(n),count,eventId:id});
const advance=(game:ArenaGame,seconds:number)=>{
  for(let i=0;i<Math.ceil(seconds*30);i++)game.step(1/30);
};

test('first like spawns one fighter; batches upgrade same user, duplicate event is inert',()=>{
  const game=new ArenaGame({mode:'live',random:()=>.5});
  assert.equal(like(game,1,1),true);
  const p=game.players.get(viewer(1).id)!;
  assert.equal(game.players.size,1);assert.equal(game.spawnedPlayers().length,1);
  assert.equal(p.hp,PLAYER_BASE.hp);assert.equal(p.weapon,'pistol');
  assert.equal(like(game,1,50,'second'),true);
  assert.equal(p.likes,51);assert.equal(p.weaponLevel,2);assert.equal(p.milestones,1);
  assert.equal(like(game,1,50,'second'),false);
  assert.equal(p.likes,51);assert.equal(game.players.size,1);
});

test('single batched like crosses every configurable milestone once',()=>{
  const game=new ArenaGame({mode:'live'});
  like(game,1,1001);
  const p=game.players.get(viewer(1).id)!;
  assert.equal(p.milestones,5);assert.equal(p.weapon,'legendary');
  assert.equal(p.maxHp,135);assert.equal(p.rateBonus,.14);
  assert.equal(p.bonusDamage,20);assert.equal(p.likes,1001);
  like(game,1,21,'more');assert.equal(p.milestones,5);
});

test('follow arriving before first like is stored, applied on spawn, never double awarded',()=>{
  const game=new ArenaGame({mode:'live'});const v=viewer(2);
  game.ingest({kind:'follow',viewer:v,eventId:'f1'});
  const p=game.players.get(v.id)!;
  assert.equal(p.spawned,false);assert.equal(p.followed,true);assert.equal(p.weapon,'rifle');
  assert.equal(p.maxHp,175);assert.equal(p.bonusDamage,35);
  like(game,2,1,'l1');assert.equal(p.spawned,true);assert.equal(p.hp,175);
  assert.equal(game.ingest({kind:'follow',viewer:v,eventId:'f2'}),false);
  assert.equal(p.maxHp,175);assert.equal(game.players.size,1);
});

test('join and comment do not create fighters in production',()=>{
  const game=new ArenaGame({mode:'live'});const v=viewer(2);
  game.ingest({kind:'member',viewer:v});game.ingest({kind:'chat',viewer:v,text:'fight!'});
  assert.equal(game.players.size,0);assert.equal(game.ranking().length,0);
  advance(game,8);assert.equal(game.enemies.size,0);
  assert.equal(game.debugDefeatBoss(),false);
});

test('boss HP grows with a fresh party but not after damage; debug defeat never fabricates rank points',()=>{
  const game=new ArenaGame({mode:'simulation',random:()=>.5});
  like(game,1,1);
  const solo=game.boss.maxHp;
  for(let n=2;n<=5;n++)like(game,n,1,`join-${n}`);
  assert.ok(game.boss.maxHp>solo);
  const damaged=game.boss.maxHp;
  game.damageBoss(120,viewer(1).id);
  like(game,6,1,'late-join');
  assert.equal(game.boss.maxHp,damaged);
  const rankBefore=game.ranking().map(p=>p.damage);
  game.debugDefeatBoss();
  assert.deepEqual(game.ranking().map(p=>p.damage),rankBefore);
});

test('gift metadata drives distinct tiers; Rose is a special attack; unknown value is not invented',()=>{
  const game=new ArenaGame({mode:'live'});const v=viewer(3);
  game.ingest({kind:'gift',viewer:v,giftId:'123',giftName:'Rose',diamondCount:1,repeatCount:1,eventId:'g1'});
  const p=game.players.get(v.id)!;
  assert.equal(p.spawned,true);assert.ok(p.boostUntil>0);assert.equal(game.projectiles.length,10);
  const before=p.boostUntil;
  game.ingest({kind:'gift',viewer:v,giftId:'x',giftName:'Unknown',diamondCount:null,repeatCount:1,eventId:'g2'});
  assert.equal(p.giftDiamonds,1);assert.equal(p.boostUntil,before);
  game.ingest({kind:'gift',viewer:v,giftId:'a',giftName:'Test',diamondCount:50,repeatCount:1,eventId:'g3'});
  assert.equal(p.weapon,'pulse');
  game.ingest({kind:'gift',viewer:v,giftId:'b',giftName:'Test',diamondCount:100,repeatCount:5,eventId:'g4'});
  assert.equal(p.weapon,'cannon');
  game.ingest({kind:'gift',viewer:v,giftId:'c',giftName:'Test',diamondCount:2000,repeatCount:1,eventId:'g5'});
  assert.equal(p.weapon,'legendary');
  assert.equal(p.giftDiamonds,2551);assert.equal(p.giftsReceived,9);
  assert.equal(game.ingest({kind:'gift',viewer:v,giftId:'c',giftName:'Test',diamondCount:2000,repeatCount:1,eventId:'g5'}),false);
});

test('automatic projectiles inflict real boss/enemy damage, enemies hunt players',()=>{
  const game=new ArenaGame({mode:'simulation',random:()=>.4});
  like(game,1,52);like(game,2,1,'l2');
  const bossStart=game.boss.hp;
  advance(game,8);
  const damage=[...game.players.values()].reduce((sum,p)=>sum+p.damageDealt,0);
  assert.ok(damage>0,'expected actual projectile collision damage');
  assert.ok(game.boss.hp<bossStart||game.boss.transition,'boss must take damage');
  assert.ok(game.enemies.size>0 || game.spawnedPlayers().some(p=>p.kills>0),'enemy waves must spawn and be fought');
  assert.ok(game.projectiles.length<=LIMITS.maxProjectiles);
});

test('melee AI can down a player; player dies and redeploys after cooldown',()=>{
  const game=new ArenaGame({mode:'simulation',random:()=>.5});like(game,1,1);
  const p=game.players.get(viewer(1).id)!;
  advance(game,2);
  p.hp=10;
  game.enemies.set('test-brute',{id:'test-brute',kind:'brute',x:p.x+12,y:p.y,
    hp:590,maxHp:590,facing:0,nextAttackAt:0,phase:0});
  game.step(1/30);
  assert.equal(p.alive,false);assert.equal(p.deaths,1);assert.equal(p.hp,0);
  game.enemies.clear();
  advance(game,PLAYER_BASE.respawnSeconds+1);
  assert.equal(p.alive,true);assert.ok(p.hp>0);
});

test('ranking uses only actual effective damage and clamps overkill to remaining HP',()=>{
  const game=new ArenaGame({mode:'simulation'});like(game,1,1);like(game,2,1,'l2');
  const a=viewer(1).id,b=viewer(2).id;
  assert.equal(game.damageBoss(300,a),300);
  assert.equal(game.damageBoss(500,b),500);
  assert.equal(game.ranking()[0]?.id,b);
  const remains=game.boss.hp;
  assert.equal(game.damageBoss(remains+10_000,a),remains);
  assert.equal(game.players.get(a)?.damageDealt,300+remains);
  assert.equal(game.boss.transition,true);
  assert.equal(game.damageBoss(30,b),0);
});

test('bosses 1 through 7 progress, have varying variants/patterns and increasing HP',()=>{
  const game=new ArenaGame({mode:'simulation',random:()=>.3});like(game,1,120);
  const hp:number[]=[];const looks:number[]=[];
  for(let level=1;level<=7;level++) {
    assert.equal(game.boss.level,level);
    hp.push(game.boss.maxHp);looks.push(game.boss.variant);
    assert.ok(game.boss.name.length>4);
    if(level<7){
      assert.equal(game.debugDefeatBoss(),true);
      assert.equal(game.boss.transition,true);
      advance(game,3.6);
      assert.equal(game.boss.transition,false);
    }
  }
  assert.deepEqual(looks,[1,2,3,4,5,6,1]);
  for(let i=1;i<hp.length;i++)assert.ok(hp[i]!>hp[i-1]!);
  assert.equal(game.players.get(viewer(1).id)?.level,7);
});

test('progression, rank and dedup keys survive an atomic checkpoint restore',()=>{
  const game=new ArenaGame({mode:'live'});
  like(game,1,201,'first-batch');
  game.ingest({kind:'follow',viewer:viewer(1),eventId:'follow-1'});
  game.damageBoss(250,viewer(1).id);
  const saved=game.save();
  const restarted=new ArenaGame({mode:'live'});restarted.restore(saved);
  const p=restarted.players.get(viewer(1).id)!;
  assert.equal(p.likes,201);assert.equal(p.followed,true);
  assert.equal(p.damageDealt,250);assert.equal(p.maxHp,210);
  assert.equal(like(restarted,1,201,'first-batch'),false);
  assert.equal(restarted.players.size,1);
});

test('crowded arena keeps render/projectile/enemy/effect budgets bounded',()=>{
  const game=new ArenaGame({mode:'simulation',random:()=>.7});
  for(let n=1;n<=85;n++)like(game,n,1,`test-${n}`);
  advance(game,5);
  const view=game.snapshot();
  assert.equal(game.players.size,85);
  assert.ok(view.players.length<=LIMITS.maxVisiblePlayers);
  assert.ok(view.projectiles.length<=LIMITS.maxProjectiles);
  assert.ok(view.enemies.length<=LIMITS.maxEnemies);
  assert.ok(game.drainEffects().length<=LIMITS.maxEffectsPerSnapshot);
});
