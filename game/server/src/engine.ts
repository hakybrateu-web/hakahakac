import {
  bossStats, ENEMIES, FOLLOW_BONUS, GIFT_ID_OVERRIDES, GIFT_TIERS,
  LIKE_MILESTONES, LIMITS, PLAYER_BASE, WEAPON_ORDER, WEAPONS, WORLD,
} from '../../shared/config';
import type {
  ArenaEffect, ArenaEvent, BossState, EnemyKind, EnemyState, EnemyView,
  FeedItem, GameSnapshot, Mode, PlayerState, PlayerView, ProjectileState,
  RankEntry, Viewer, WeaponId,
} from '../../shared/types';
import { allowedAvatarUrl } from './avatar';

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const distance = (a: {x:number;y:number}, b: {x:number;y:number}) => Math.hypot(a.x-b.x,a.y-b.y);
const round = (n: number) => Math.round(n * 10) / 10;
const safeNumber = (value:unknown,fallback:number,min:number,max:number) =>
  typeof value==='number'&&Number.isFinite(value)?clamp(value,min,max):fallback;
const tier = (weapon: WeaponId) => WEAPON_ORDER.indexOf(weapon);
const clean = (value: string, length=28) => value.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0,length);

export interface SavedArena {
  version: 1;
  creator?: string | null;
  bossLevel: number;
  players: PlayerState[];
  processedEventIds: string[];
}
export interface ArenaOptions {
  mode: Mode;
  random?: () => number;
}

/** The one authoritative battle simulation. No hit points or upgrades are sent from a browser. */
export class ArenaGame {
  readonly players = new Map<string, PlayerState>();
  readonly enemies = new Map<string, EnemyState>();
  readonly projectiles: ProjectileState[] = [];
  readonly mode: Mode;
  boss: BossState;
  creator: string | null = null;
  time = 0;
  private readonly random: () => number;
  private readonly processed = new Map<string, number>();
  private readonly recentFeed = new Map<string, number>();
  private readonly feedItems: FeedItem[] = [];
  private effects: ArenaEffect[] = [];
  private serial = 0;
  private projectileSerial = 0;
  private feedSerial = 0;
  private snapshotSerial = 0;
  private nextEnemyAt = 4;
  private transitionUntil = 0;
  private lastBossChargeAt = -Infinity;

  constructor({mode,random=Math.random}: ArenaOptions) {
    this.mode = mode;
    this.random = random;
    this.boss = this.makeBoss(1);
  }
  private makeBoss(level: number): BossState {
    const info = bossStats(level, this.activePlayers().length);
    return {
      level, variant: info.variant, name: info.name,
      x: WORLD.bossX, y: WORLD.bossY, hp: info.hp, maxHp: info.hp,
      phase: 1, facing: 0, nextAttackAt: this.time + 3.3,
      pattern: 'standby', transition: false,
    };
  }
  activePlayers() { return [...this.players.values()].filter(p=>p.spawned && p.alive); }
  spawnedPlayers() { return [...this.players.values()].filter(p=>p.spawned); }
  private emit(effect: ArenaEffect) {
    if(this.effects.length>=100) {
      if(['shot','impact'].includes(effect.kind))return;
      const disposable=this.effects.findIndex(e=>e.kind==='shot'||e.kind==='impact');
      if(disposable<0)return;
      this.effects.splice(disposable,1);
    }
    this.effects.push(effect);
  }
  drainEffects(): ArenaEffect[] {
    const vital=this.effects.filter(e=>!['shot','impact','spawn'].includes(e.kind)).slice(-12);
    const remaining=LIMITS.maxEffectsPerSnapshot-vital.length;
    const routine=this.effects.filter(e=>['shot','impact','spawn'].includes(e.kind)).slice(-remaining);
    this.effects=[];
    return [...routine,...vital];
  }
  private feed(text: string, tone: FeedItem['tone']='cyan', key?: string, minInterval=0) {
    if (key) {
      const previous = this.recentFeed.get(key) ?? -Infinity;
      if (this.time - previous < minInterval) return;
      this.recentFeed.set(key,this.time);
      if (this.recentFeed.size > 512) this.recentFeed.delete(this.recentFeed.keys().next().value!);
    }
    this.feedItems.push({ id: ++this.feedSerial, text: clean(text,100), tone, time: Date.now() });
    if (this.feedItems.length > 16) this.feedItems.shift();
  }
  private newPlayer(viewer: Viewer): PlayerState {
    const player: PlayerState = {
      id: viewer.id, username: clean(viewer.username,24) || 'viewer',
      displayName: clean(viewer.displayName,28) || clean(viewer.username,24) || 'viewer',
      avatarUrl: viewer.avatarUrl, x: WORLD.width/2, y: WORLD.playerSpawnY,
      facing: -Math.PI/2, hp: PLAYER_BASE.hp, maxHp: PLAYER_BASE.hp,
      weapon: 'pistol', weaponLevel: 1, bonusDamage: 0, rateBonus: 0,
      speed: PLAYER_BASE.speed, level: 1, likes: 0, followed: false,
      giftsReceived: 0, giftDiamonds: 0, damageDealt: 0, kills: 0, deaths: 0,
      alive: false, respawnAt: 0, invulnerableUntil: 0, boostUntil: 0, nextShotAt: 0,
      milestones: 0, spawned: false,
    };
    this.players.set(viewer.id,player);
    return player;
  }
  private spawn(player: PlayerState) {
    if (player.spawned) return;
    const index = this.spawnedPlayers().length;
    player.spawned = true; player.alive = true; player.hp = player.maxHp;
    player.invulnerableUntil=this.time+1.8;
    player.x = clamp(WORLD.width/2 + ((index%7)-3)*54 + (this.random()-.5)*15,WORLD.minX,WORLD.maxX);
    player.y = WORLD.playerSpawnY + (Math.floor(index/7)%3)*45 + (this.random()-.5)*18;
    player.nextShotAt = this.time + this.random() * .55;
    // Scale an untouched boss to the actual party; an empty arena must not
    // lock every opening encounter to the solo HP setting.
    if(!this.boss.transition&&this.boss.hp===this.boss.maxHp) {
      const scaled=bossStats(this.boss.level,this.activePlayers().length);
      this.boss.hp=scaled.hp;this.boss.maxHp=scaled.hp;
    }
    this.emit({kind:'spawn',x:player.x,y:player.y,label:player.username,color:0x69eff7});
    this.feed(`${player.username} deployed to the arena`, 'cyan');
    this.nextEnemyAt = Math.min(this.nextEnemyAt, this.time + 3);
  }
  private upgradeWeapon(player: PlayerState, weapon: WeaponId) {
    if (tier(weapon) <= tier(player.weapon)) return false;
    player.weapon = weapon;
    this.emit({kind:'upgrade',x:player.x,y:player.y,color:WEAPONS[weapon].color,label:WEAPONS[weapon].name});
    return true;
  }
  /** Returns false for a duplicate/invalid event. Dormant follow records are not drawn until the first like. */
  ingest(event: ArenaEvent): boolean {
    const viewer = event.viewer;
    if (!viewer?.id || !/^[\w:-]{1,80}$/.test(viewer.id)) return false;
    const key = event.eventId ? `${event.kind}:${event.eventId}` : null;
    if (key && this.processed.has(key)) return false;
    if (key) {
      this.processed.set(key,this.time);
      if (this.processed.size > 6000) this.processed.delete(this.processed.keys().next().value!);
    }
    if (event.kind==='member') {
      this.feed(`${viewer.username} entered the ${this.mode==='simulation'?'test arena':'LIVE'}`, 'muted',`member:${viewer.id}`,25);
      return true;
    }
    if (event.kind==='chat') {
      const text = clean(event.text,70);
      if (text) this.feed(`${clean(viewer.username,24)}: ${text}`, 'muted',`chat:${viewer.id}:${text}`,5);
      return !!text;
    }
    let player=this.players.get(viewer.id);
    if (!player) player=this.newPlayer(viewer);
    player.username=clean(viewer.username,24) || player.username;
    player.displayName=clean(viewer.displayName,28) || player.displayName;
    if (viewer.avatarUrl) player.avatarUrl=viewer.avatarUrl;

    if (event.kind==='like') {
      const count = Math.floor(event.count);
      if (!Number.isFinite(count) || count<1 || count>100_000) return false;
      this.spawn(player);
      player.likes += count;
      while (player.milestones < LIKE_MILESTONES.length) {
        const milestone=LIKE_MILESTONES[player.milestones];
        if (!milestone || player.likes < milestone.at) break;
        if (milestone.weapon) this.upgradeWeapon(player,milestone.weapon);
        if (milestone.damage) player.bonusDamage += milestone.damage;
        if (milestone.fireRate) player.rateBonus += milestone.fireRate;
        if (milestone.hp) { player.maxHp += milestone.hp; player.hp += milestone.hp; }
        if (milestone.weaponLevel) player.weaponLevel += milestone.weaponLevel;
        player.milestones++;
        this.emit({kind:'upgrade',x:player.x,y:player.y,label:milestone.label,color:0x7df6ff});
        this.feed(`${player.username} · ${milestone.label}`, 'cyan');
      }
      if (count>=20) this.feed(`${player.username} sent ${count} likes`, 'muted',`like:${viewer.id}`,6);
      return true;
    }
    if (event.kind==='follow') {
      if (player.followed) return false;
      player.followed=true;
      player.maxHp+=FOLLOW_BONUS.hp;
      player.hp=Math.min(player.maxHp,player.hp+FOLLOW_BONUS.hp);
      player.bonusDamage+=FOLLOW_BONUS.damage;
      this.upgradeWeapon(player,FOLLOW_BONUS.weapon);
      this.feed(`${player.username} · FOLLOW POWER-UP`, 'pink');
      if (player.spawned) this.emit({kind:'follow',x:player.x,y:player.y,label:'FOLLOW POWER',color:0xff6caa});
      return true;
    }
    // Gifts may deploy a fighter; a follow does not bypass the first-like spawn rule.
    if (!Number.isInteger(event.repeatCount) || event.repeatCount<1 || event.repeatCount>10_000) return false;
    this.spawn(player);
    player.giftsReceived += event.repeatCount;
    const diamonds = event.diamondCount===null ? null : event.diamondCount*event.repeatCount;
    if (diamonds===null || !Number.isFinite(diamonds) || diamonds<=0) {
      this.feed(`${player.username} sent ${clean(event.giftName,24)} · value unavailable`, 'muted');
      return true; // Never assign a made-up price or value-based reward.
    }
    player.giftDiamonds += diamonds;
    const override = GIFT_ID_OVERRIDES[event.giftId];
    // A Rose is recognized only when the *actual* event name identifies it.
    const reward = override ?? (/^rose$/i.test(event.giftName) ? 'rose'
      : [...GIFT_TIERS].reverse().find(t=>diamonds>=t.min)?.reward);
    if (!reward) return true;
    if (reward==='boost' || reward==='rose') {
      player.boostUntil = Math.min(this.time+75,Math.max(this.time,player.boostUntil)+15);
      if (reward==='rose') this.specialAttack(player);
    } else if (reward==='pulse') {
      this.upgradeWeapon(player,'pulse'); player.weaponLevel++;
    } else if (reward==='cannon') {
      this.upgradeWeapon(player,'cannon'); player.maxHp+=25; player.hp=Math.min(player.maxHp,player.hp+60);
    } else {
      this.upgradeWeapon(player,'legendary'); player.weaponLevel+=2;
      player.boostUntil=Math.max(player.boostUntil,this.time+30);
      this.specialAttack(player);
    }
    this.emit({kind:'gift',x:player.x,y:player.y,label:`${clean(event.giftName,22)} ×${event.repeatCount}`,color:0xffc46b});
    this.feed(`${player.username} · ${clean(event.giftName,24)} ×${event.repeatCount} · ${diamonds} diamonds`, 'gold');
    return true;
  }
  private specialAttack(player: PlayerState) {
    const damage = Math.round(this.playerDamage(player)*.7);
    for(let i=0;i<10;i++) {
      this.addProjectile(player.x,player.y,(i/10)*Math.PI*2,325,damage,'player',player.id,player.weapon,0,1.05);
    }
    this.emit({kind:'upgrade',x:player.x,y:player.y,label:'SPECIAL ATTACK',color:0xffc878});
  }
  private playerDamage(player: PlayerState) {
    const base = WEAPONS[player.weapon].damage + player.bonusDamage;
    return Math.max(1,Math.round(base*(1+(player.weaponLevel-1)*.07+(player.level-1)*.09)*(player.boostUntil>this.time?1.6:1)));
  }
  private addProjectile(x:number,y:number,angle:number,speed:number,damage:number,
    owner:ProjectileState['owner'],ownerId:string,weapon:ProjectileState['weapon'],splash=0,ttl=2.2) {
    if (this.projectiles.length>=LIMITS.maxProjectiles) return;
    this.projectiles.push({
      id:++this.projectileSerial,x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,
      radius:owner==='boss'?6:owner==='enemy'?4:weapon==='cannon'?7:3.5,
      damage,owner,ownerId,weapon,splash,ttl,
    });
  }
  private nearestPlayer(from: {x:number;y:number}) {
    let nearest: PlayerState | undefined; let best=Infinity;
    for(const p of this.players.values()) {
      if (!p.spawned || !p.alive) continue;
      const d=distance(from,p);
      if (d<best) { best=d; nearest=p; }
    }
    return nearest;
  }
  private nearestEnemy(from:{x:number;y:number},range:number) {
    let nearest: EnemyState | undefined; let best=range;
    for(const enemy of this.enemies.values()) {
      const d=distance(from,enemy);
      if(d<best){ best=d;nearest=enemy; }
    }
    return nearest;
  }
  private move(object:{x:number;y:number},vx:number,vy:number,dt:number) {
    object.x=clamp(object.x+vx*dt,WORLD.minX,WORLD.maxX);
    object.y=clamp(object.y+vy*dt,WORLD.minY,WORLD.maxY);
  }
  private stepPlayers(dt:number) {
    const squad=this.spawnedPlayers();
    const columns=Math.min(7,squad.length);
    // Nearby-only separation is O(players + local neighbors), not an
    // all-pairs scan that stalls the server when a busy LIVE room joins.
    const buckets=new Map<string,PlayerState[]>();
    const cell=(x:number,y:number)=>`${Math.floor(x/52)}:${Math.floor(y/52)}`;
    for(const fighter of squad) if(fighter.alive) {
      const key=cell(fighter.x,fighter.y);
      const bucket=buckets.get(key);
      if(bucket)bucket.push(fighter);else buckets.set(key,[fighter]);
    }
    for(let index=0;index<squad.length;index++) {
      const p=squad[index];if(!p)continue;
      if(!p.alive) {
        if(this.time>=p.respawnAt) {
          p.alive=true; p.hp=p.maxHp;
          p.invulnerableUntil=this.time+2.4;
          p.x=clamp(WORLD.width/2+(this.random()-.5)*300,WORLD.minX,WORLD.maxX);
          p.y=WORLD.playerSpawnY+this.random()*75;
          p.nextShotAt=this.time+.6;
          this.emit({kind:'spawn',x:p.x,y:p.y,label:'RE-DEPLOY',color:0x66e7ed});
        }
        continue;
      }
      const nearby=this.nearestEnemy(p,155);
      const target=nearby ?? (!this.boss.transition ? this.boss : undefined);
      if(!target)continue;
      const dx=target.x-p.x,dy=target.y-p.y,dist=Math.max(1,Math.hypot(dx,dy));
      p.facing=Math.atan2(dy,dx)+Math.PI/2;
      // Stagger fighters into lanes rather than collapsing every username at
      // the boss's feet. Still aim at the nearest threat and dodge close AI.
      const column=index%columns;
      const row=Math.floor(index/columns)%4;
      const laneX=clamp(WORLD.bossX+(column-(columns-1)/2)*64+
        Math.sin(this.time*.34+index*1.2)*8,WORLD.minX+15,WORLD.maxX-15);
      const laneY=clamp(this.boss.y+204+row*64+(column%2)*19,WORLD.minY+35,WORLD.maxY-28);
      const vxTarget=laneX-p.x,vyTarget=laneY-p.y;
      const gap=Math.hypot(vxTarget,vyTarget);
      let vx=gap>5?vxTarget/gap*p.speed:0;
      let vy=gap>5?vyTarget/gap*p.speed:0;
      if(nearby && dist<75) {vx-=dx/dist*p.speed*.7;vy-=dy/dist*p.speed*.7;}
      const bx=Math.floor(p.x/52),by=Math.floor(p.y/52);
      for(let ox=-1;ox<=1;ox++)for(let oy=-1;oy<=1;oy++) {
        for(const other of buckets.get(`${bx+ox}:${by+oy}`)??[]) {
          if(other===p || !other.alive)continue;
          const apart=distance(p,other);
          if(apart>0 && apart<50) {
            vx+=(p.x-other.x)/apart*36;
            vy+=(p.y-other.y)/apart*36;
          }
        }
      }
      this.move(p,vx,vy,dt);
      const weapon=WEAPONS[p.weapon];
      if(this.time<p.nextShotAt || dist>weapon.range)continue;
      p.nextShotAt=this.time+weapon.cooldown/(1+p.rateBonus);
      const angle=Math.atan2(dy,dx);
      const shots=weapon.projectiles;
      for(let shot=0;shot<shots;shot++) {
        const spread=(shot-(shots-1)/2)*.125;
        this.addProjectile(p.x,p.y-10,angle+spread,weapon.velocity,
          this.playerDamage(p), 'player',p.id,p.weapon,weapon.splash,weapon.range/weapon.velocity+.28);
      }
      this.emit({kind:'shot',x:p.x,y:p.y-11,color:weapon.color,size:shots,label:p.weapon});
    }
  }
  private hash(id:string){ let n=0;for(const ch of id)n=((n<<5)-n+ch.charCodeAt(0))|0;return Math.abs(n); }
  private spawnEnemy(kind: EnemyKind) {
    if(this.enemies.size>=LIMITS.maxEnemies)return;
    const side=this.random();
    const x=side<.5?WORLD.minX+5:WORLD.maxX-5;
    const y=255+this.random()*360;
    const info=ENEMIES[kind];
    const mult=1+Math.min(4,(this.boss.level-1)*.12);
    const id=`enemy-${++this.serial}`;
    this.enemies.set(id,{
      id,kind,x,y,hp:Math.round(info.hp*mult),maxHp:Math.round(info.hp*mult),
      facing:0,nextAttackAt:this.time+1+this.random(),phase:this.random()*6,
    });
    this.emit({kind:'spawn',x,y,color:0xf05975});
  }
  private spawnWave() {
    if(this.enemies.size>=LIMITS.maxEnemies)return;
    const level=this.boss.level;
    const choices:EnemyKind[]=level>4?['scout','brute','ranger','drone','elite']:
      level>2?['scout','brute','ranger','drone']:['scout','brute','ranger'];
    const count=clamp(1+Math.floor(this.activePlayers().length/5),1,4);
    for(let i=0;i<count;i++)this.spawnEnemy(choices[Math.floor(this.random()*choices.length)] ?? 'scout');
  }
  private stepEnemies(dt:number) {
    for(const enemy of this.enemies.values()) {
      const target=this.nearestPlayer(enemy);
      if(!target)continue;
      const data=ENEMIES[enemy.kind];
      const dx=target.x-enemy.x,dy=target.y-enemy.y,dist=Math.max(1,Math.hypot(dx,dy));
      enemy.facing=Math.atan2(dy,dx)+Math.PI/2;
      const ranged=data.range>60;
      const ideal=ranged?data.range*.7:data.range-4;
      const movement=dist>ideal?1:ranged&&dist<ideal*.65?-.6:0;
      const strafe=(enemy.kind==='drone'||enemy.kind==='elite') ? Math.sin(this.time*2+enemy.phase)*data.speed*.34:0;
      this.move(enemy,(dx/dist)*movement*data.speed-(dy/dist)*strafe,
        (dy/dist)*movement*data.speed+(dx/dist)*strafe,dt);
      if(this.time<enemy.nextAttackAt || dist>data.range+8)continue;
      enemy.nextAttackAt=this.time+data.cooldown;
      const damage=Math.round(data.damage*(1+Math.min(2,(this.boss.level-1)*.1)));
      if(ranged) {
        this.addProjectile(enemy.x,enemy.y,Math.atan2(dy,dx),195,damage,
          'enemy',enemy.id,'hostile',0,2.4);
        this.emit({kind:'shot',x:enemy.x,y:enemy.y,color:0xff678b});
      } else if(distance(enemy,target)<data.range+10) this.hitPlayer(target,damage);
    }
  }
  private bossAttack() {
    if(this.boss.transition || !this.activePlayers().length)return;
    const b=this.boss;
    const info=bossStats(b.level,this.activePlayers().length);
    const target=this.nearestPlayer(b);
    if(!target)return;
    const angle=Math.atan2(target.y-b.y,target.x-b.x);
    const variant=info.variant;
    const pattern=variant===1?'TARGETED BURST':variant===2?'SCATTER VOLLEY':variant===3?'PLASMA RING':
      variant===4?'SIEGE SALVO':variant===5?'VOID PULSE':'OMEGA STORM';
    b.pattern=pattern;
    const count=variant===1?3:variant===2?5:variant===4?4:variant===3?9:variant===5?10:14;
    for(let i=0;i<count;i++) {
      const shotAngle=variant===1||variant===2||variant===4
        ?angle+(i-(count-1)/2)*(variant===4?.09:.19)
        :(i/count)*Math.PI*2+this.time*.45;
      this.addProjectile(b.x,b.y,shotAngle,variant===4?220:variant===6?185:157,
        info.damage+(b.phase-1)*3,'boss',`boss-${b.level}`,'hostile',0,3.6);
    }
    if(variant===4||variant===5||variant===6) {
      const minions=[...this.enemies.values()].filter(e=>e.kind==='minion').length;
      for(let i=0;i<Math.min(b.phase+1,3,Math.max(0,8-minions));i++)this.spawnEnemy('minion');
    }
    this.emit({kind:'warning',x:b.x,y:b.y,label:pattern,color:0xff5c77});
    b.nextAttackAt=this.time+info.interval*(b.phase===2?.78:1);
  }
  private stepBoss(dt:number) {
    if(this.boss.transition)return;
    const b=this.boss;
    const pace=Math.min(1.6,1+Math.max(0,b.level-6)*.035);
    const t=this.time*pace;
    // Six encounter silhouettes also move differently, not just recolored HP.
    if(b.variant===1) {b.x=WORLD.bossX+Math.sin(t*.5)*31;b.y=WORLD.bossY+Math.sin(t*.39)*13;}
    if(b.variant===2) {b.x=WORLD.bossX+Math.sin(t*.72)*65;b.y=WORLD.bossY+Math.sin(t*.91)*21;}
    if(b.variant===3) {b.x=WORLD.bossX+Math.cos(t*.8)*53;b.y=WORLD.bossY+Math.sin(t*.8)*37;}
    if(b.variant===4) {
      b.x=WORLD.bossX+Math.sin(t*.46)*43;
      b.y=WORLD.bossY+Math.sin(t*.35)*17;
      if(b.phase===2 && t%10>6.5 && t%10<7.7) {
        const target=this.nearestPlayer(b);
        if(target) {
          b.x=clamp(b.x+(target.x-b.x)*.47,150,390);
          b.y=clamp(b.y+(target.y-b.y)*.62,270,520);
          b.pattern='SIEGE CHARGE';
          if(distance(b,target)<67&&this.time-this.lastBossChargeAt>1.4) {
            this.lastBossChargeAt=this.time;
            this.hitPlayer(target,bossStats(b.level,1).damage+9);
            this.emit({kind:'warning',x:b.x,y:b.y,label:'SIEGE CHARGE',color:0xff956b});
          }
        }
      }
    }
    if(b.variant===5) {b.x=WORLD.bossX+Math.sin(t*1.1)*59;b.y=WORLD.bossY+Math.sin(t*2.2)*26;}
    if(b.variant===6) {b.x=WORLD.bossX+Math.sin(t*.8)*71;b.y=WORLD.bossY+Math.sin(t*1.6)*42;}
    const ratio=b.hp/b.maxHp;
    if(b.phase===1 && ratio<.5) {
      b.phase=2;
      this.feed(`${b.name} · PHASE TWO`, 'red');
      this.emit({kind:'warning',x:b.x,y:b.y,label:'PHASE TWO',color:0xff4c74});
      b.nextAttackAt=Math.min(b.nextAttackAt,this.time+1);
    }
    if(this.time>=b.nextAttackAt)this.bossAttack();
    void dt;
  }
  private hitPlayer(player:PlayerState,amount:number) {
    if(!player.alive||this.time<player.invulnerableUntil)return;
    player.hp=Math.max(0,player.hp-amount);
    this.emit({kind:'impact',x:player.x,y:player.y,amount,color:0xff5775});
    if(player.hp===0) {
      player.alive=false; player.deaths++; player.respawnAt=this.time+PLAYER_BASE.respawnSeconds;
      this.emit({kind:'death',x:player.x,y:player.y,label:player.username,color:0xf24871});
      this.feed(`${player.username} was downed · redeploying`, 'red',`dead:${player.id}`,10);
    }
  }
  private credit(ownerId:string,amount:number) {
    const player=this.players.get(ownerId);
    if(player) player.damageDealt+=amount;
  }
  private hitEnemy(enemy:EnemyState,amount:number,ownerId:string) {
    if(enemy.hp<=0)return;
    const actual=Math.min(enemy.hp,amount);
    enemy.hp-=actual;this.credit(ownerId,actual);
    this.emit({kind:'impact',x:enemy.x,y:enemy.y,amount:actual,color:0xff718d});
    if(enemy.hp<=0) {
      this.enemies.delete(enemy.id);
      const player=this.players.get(ownerId);
      if(player) {player.kills++;player.hp=Math.min(player.maxHp,player.hp+4);}
      this.emit({kind:'death',x:enemy.x,y:enemy.y,color:0xff8363});
    }
  }
  /** Public for deterministic combat tests; only the developer endpoint can force a kill. */
  damageBoss(amount:number,ownerId:string) {
    if(this.boss.transition || !Number.isFinite(amount) || amount<=0)return 0;
    const actual=Math.min(this.boss.hp,Math.round(amount));
    this.boss.hp-=actual;this.credit(ownerId,actual);
    this.emit({kind:'impact',x:this.boss.x,y:this.boss.y,amount:actual,color:0xff4f77});
    if(this.boss.hp<=0)this.defeatBoss(ownerId);
    return actual;
  }
  private defeatBoss(lastHit:string) {
    if(this.boss.transition)return;
    this.boss.transition=true;
    this.transitionUntil=this.time+3.5;
    const victor=this.players.get(lastHit);
    if(victor)victor.kills++;
    this.feed(`BOSS LV.${this.boss.level} DEFEATED · ARENA CLEARED`, 'gold');
    this.emit({kind:'bossDeath',x:this.boss.x,y:this.boss.y,label:'BOSS DEFEATED',color:0xffd585});
    this.enemies.clear();
    let survivors=0;
    for(const p of this.players.values()) if(p.spawned) {
      // All participants keep up with the escalating bosses; survivors earn
      // an additional permanent armor reward and a full repair.
      p.level++;
      p.weaponLevel++;
      const next=WEAPON_ORDER[Math.min(WEAPON_ORDER.length-1,tier(p.weapon)+1)];
      if(next)this.upgradeWeapon(p,next);
      if(p.alive) {
        survivors++;p.maxHp+=20;p.hp=p.maxHp;
        this.emit({kind:'heal',x:p.x,y:p.y,label:'LEVEL UP',color:0x8ef9d5});
      }
    }
    if(survivors)this.feed(`${survivors} surviving fighters · armor and weapons upgraded`,'gold');
  }
  /** Accessible only behind DEV_SIMULATION and operator checks in the HTTP layer. */
  debugDefeatBoss() {
    if(this.mode!=='simulation')return false;
    // A developer shortcut is not damage dealt by a fighter, so it must not
    // fabricate leaderboard points for the first simulated user.
    this.damageBoss(this.boss.hp,'dev-control');
    return true;
  }
  private stepProjectiles(dt:number) {
    const keep:ProjectileState[]=[];
    for(const shot of this.projectiles) {
      shot.x+=shot.vx*dt;shot.y+=shot.vy*dt;shot.ttl-=dt;
      if(shot.ttl<=0||shot.x<25||shot.x>515||shot.y<205||shot.y>850)continue;
      let collided=false;
      if(shot.owner==='player') {
        for(const enemy of this.enemies.values()) {
          const radius=enemy.kind==='brute'||enemy.kind==='elite'?24:17;
          if(distance(shot,enemy)<radius+shot.radius) {
            this.hitEnemy(enemy,shot.damage,shot.ownerId);collided=true;break;
          }
        }
        if(!collided&&!this.boss.transition && distance(shot,this.boss)<54+shot.radius) {
          this.damageBoss(shot.damage,shot.ownerId);collided=true;
        }
        if(collided && shot.splash>0) {
          for(const enemy of [...this.enemies.values()]) if(distance(shot,enemy)<shot.splash)
            this.hitEnemy(enemy,Math.round(shot.damage*.38),shot.ownerId);
          if(!this.boss.transition && distance(shot,this.boss)<shot.splash+35)
            this.damageBoss(Math.round(shot.damage*.2),shot.ownerId);
        }
      } else {
        for(const player of this.players.values()) {
          if(player.spawned&&player.alive&&distance(shot,player)<15+shot.radius) {
            this.hitPlayer(player,shot.damage);collided=true;break;
          }
        }
      }
      if(!collided)keep.push(shot);
    }
    this.projectiles.length=0;
    if(!this.boss.transition)this.projectiles.push(...keep);
  }
  step(delta:number) {
    const dt=clamp(delta,0,.1);
    this.time+=dt;
    if(this.boss.transition && this.time>=this.transitionUntil) {
      this.boss=this.makeBoss(this.boss.level+1);
      this.nextEnemyAt=this.time+2;
      this.feed(`WARNING · BOSS LV.${this.boss.level} ${this.boss.name} INBOUND`, 'red');
      this.emit({kind:'bossSpawn',x:this.boss.x,y:this.boss.y,label:this.boss.name,color:0xff4f77});
      if(this.activePlayers().length)this.spawnWave();
    }
    this.stepBoss(dt);
    if(!this.boss.transition&&this.activePlayers().length>0 && this.time>=this.nextEnemyAt) {
      this.spawnWave();
      this.nextEnemyAt=this.time+Math.max(3.9,7.4-this.boss.level*.23);
    }
    this.stepPlayers(dt);
    this.stepEnemies(dt);
    this.stepProjectiles(dt);
  }
  ranking():RankEntry[] {
    return this.spawnedPlayers().sort((a,b)=>b.damageDealt-a.damageDealt||b.kills-a.kills||a.id.localeCompare(b.id))
      .slice(0,5).map(p=>({id:p.id,username:p.username,damage:Math.round(p.damageDealt),avatar:!!p.avatarUrl,alive:p.alive}));
  }
  snapshot():GameSnapshot {
    const participants=this.spawnedPlayers();
    const visible=[...participants].sort((a,b)=>Number(b.alive)-Number(a.alive)||b.damageDealt-a.damageDealt)
      .slice(0,LIMITS.maxVisiblePlayers);
    const players:PlayerView[]=visible.map(p=>({
      id:p.id,username:p.username,displayName:p.displayName,avatar:!!p.avatarUrl,
      x:round(p.x),y:round(p.y),facing:round(p.facing),hp:Math.round(p.hp),maxHp:p.maxHp,
      weapon:p.weapon,weaponLevel:p.weaponLevel,level:p.level,likes:p.likes,
      followed:p.followed,damageDealt:Math.round(p.damageDealt),kills:p.kills,deaths:p.deaths,
      alive:p.alive,boosted:p.boostUntil>this.time,
    }));
    const enemies:EnemyView[]=[...this.enemies.values()].map(e=>({
      id:e.id,kind:e.kind,x:round(e.x),y:round(e.y),facing:round(e.facing),
      hp:Math.round(e.hp),maxHp:e.maxHp,phase:e.phase,
    }));
    return {
      type:'snapshot',seq:++this.snapshotSerial,serverTime:Date.now(),mode:this.mode,
      boss:{...this.boss,x:round(this.boss.x),y:round(this.boss.y)},players,enemies,
      projectiles:this.projectiles.map(p=>({id:p.id,x:round(p.x),y:round(p.y),owner:p.owner,radius:p.radius,weapon:p.weapon})),
      ranking:this.ranking(),feed:this.feedItems.slice(-5),
      totals:{players:participants.length,alive:this.activePlayers().length,enemies:this.enemies.size},
    };
  }
  save():SavedArena {
    return {
      version:1,creator:this.creator,bossLevel:this.boss.level,
      players:[...this.players.values()].map(p=>({...p,avatarUrl:p.avatarUrl})),
      processedEventIds:[...this.processed.keys()],
    };
  }
  reset(creator:string|null=null) {
    this.players.clear();this.enemies.clear();this.projectiles.length=0;
    this.processed.clear();this.recentFeed.clear();this.feedItems.length=0;this.effects=[];
    this.creator=creator;this.time=0;this.nextEnemyAt=4;this.transitionUntil=0;
    this.boss=this.makeBoss(1);
  }
  restore(data:SavedArena) {
    if(data?.version!==1||!Array.isArray(data.players))return;
    this.reset(typeof data.creator==='string'?data.creator:null);
    for(const record of data.players.slice(0,2000)) {
      const saved=record as Partial<PlayerState>;
      if(!saved||typeof saved.id!=='string'||!/^[\w:-]{1,80}$/.test(saved.id))continue;
      if(typeof saved.likes!=='number'||!Number.isFinite(saved.likes))continue;
      const base=this.newPlayer({id:saved.id,
        username:typeof saved.username==='string'?saved.username:'TikTok user',
        displayName:typeof saved.displayName==='string'?saved.displayName:'TikTok user',
        avatarUrl:allowedAvatarUrl(saved.avatarUrl),
      });
      base.x=safeNumber(saved.x,WORLD.width/2,WORLD.minX,WORLD.maxX);
      base.y=safeNumber(saved.y,WORLD.playerSpawnY,WORLD.minY,WORLD.maxY);
      base.maxHp=safeNumber(saved.maxHp,100,100,20_000);
      base.hp=base.maxHp; // a fresh boss starts at full health after restart
      base.weapon=saved.weapon&&WEAPON_ORDER.includes(saved.weapon)?saved.weapon:'pistol';
      base.weaponLevel=safeNumber(saved.weaponLevel,1,1,100);
      base.bonusDamage=safeNumber(saved.bonusDamage,0,0,20_000);
      base.rateBonus=safeNumber(saved.rateBonus,0,0,4);
      base.speed=safeNumber(saved.speed,PLAYER_BASE.speed,20,200);
      base.level=safeNumber(saved.level,1,1,10_000);
      base.likes=safeNumber(saved.likes,0,0,1_000_000_000);
      base.followed=saved.followed===true;
      base.giftsReceived=safeNumber(saved.giftsReceived,0,0,1_000_000_000);
      base.giftDiamonds=safeNumber(saved.giftDiamonds,0,0,1_000_000_000);
      base.damageDealt=safeNumber(saved.damageDealt,0,0,1_000_000_000_000);
      base.kills=safeNumber(saved.kills,0,0,1_000_000_000);
      base.deaths=safeNumber(saved.deaths,0,0,1_000_000_000);
      base.milestones=safeNumber(saved.milestones,0,0,LIKE_MILESTONES.length);
      base.spawned=saved.spawned===true;
      base.alive=base.spawned;
      base.nextShotAt=.5;
      base.invulnerableUntil=2;
    }
    this.processed.clear();
    if(Array.isArray(data.processedEventIds))for(const id of data.processedEventIds.slice(-6000))
      if(typeof id==='string'&&id.length<200)this.processed.set(id,0);
    const level=safeNumber(data.bossLevel,1,1,10_000);
    this.boss=this.makeBoss(level);
    this.nextEnemyAt=this.time+4;
  }
}
