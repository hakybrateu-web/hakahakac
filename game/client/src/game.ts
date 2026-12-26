import Phaser from 'phaser';
import { ARENA_ASSETS, WEAPON_ORDER, WEAPONS, WORLD } from '../../shared/config';
import type {
  ArenaEffect, EnemyView, GameSnapshot, PlayerView, WeaponId,
} from '../../shared/types';

interface Moveable<T> { node:Phaser.GameObjects.Container; targetX:number; targetY:number; data:T }
interface PlayerArt extends Moveable<PlayerView> {
  mech:Phaser.GameObjects.Image; gun:Phaser.GameObjects.Image; portrait:Phaser.GameObjects.Image; ring:Phaser.GameObjects.Ellipse;
  label:Phaser.GameObjects.Text; bar:Phaser.GameObjects.Graphics; avatarRequested:boolean;
}
interface EnemyArt extends Moveable<EnemyView> { mech:Phaser.GameObjects.Image; bar:Phaser.GameObjects.Graphics }
interface BulletArt { image:Phaser.GameObjects.Image; targetX:number; targetY:number; owner:'player'|'enemy'|'boss' }
export interface SceneCallbacks {
  callout:(title:string,sub:string,tone:'red'|'gold'|'cyan')=>void;
  loadError:(asset:string)=>void;
}
const colorHex=(color:number)=>`#${color.toString(16).padStart(6,'0')}`;
const toPos=(n:number)=>Math.round(n);

/** Phaser is the interpolating view. All combat and damage live in ArenaGame on Node. */
export class ArenaScene extends Phaser.Scene {
  private readonly fighters=new Map<string,PlayerArt>();
  private readonly enemiesArt=new Map<string,EnemyArt>();
  private readonly bullets=new Map<number,BulletArt>();
  private readonly bulletPool:Phaser.GameObjects.Image[]=[];
  private readonly sparks:Phaser.GameObjects.Arc[]=[];
  private readonly floatPool:Phaser.GameObjects.Text[]=[];
  private activeFloats=0;
  private activeSparks=0;
  private avatarPending=new Map<string,number>();
  private avatarTextureOrder:string[]=[];
  private floor!:Phaser.GameObjects.Image;
  private bossSprite!:Phaser.GameObjects.Image;
  private bossRing!:Phaser.GameObjects.Graphics;
  private bossShadow!:Phaser.GameObjects.Ellipse;
  private bossX:number=WORLD.bossX;
  private bossY:number=WORLD.bossY;
  private bossTargetX:number=WORLD.bossX;
  private bossTargetY:number=WORLD.bossY;
  private bossScale=.68;
  private bossLevel=1;
  private bossTransition=false;
  private latest:GameSnapshot|null=null;
  private queueEffects:ArenaEffect[]=[];
  private ready=false;
  private audioEnabled=false;
  private music:Phaser.Sound.BaseSound|null=null;
  private musicVolume=.36;
  private effectsVolume=.55;
  private lastSound=new Map<string,number>();
  private activeSounds=0;
  private shootPulse=0;
  private lastBossFlashAt=0;

  constructor(private readonly callbacks:SceneCallbacks) { super({key:'arena'}); }
  preload() {
    this.load.on('loaderror',(file:Phaser.Loader.File)=>this.callbacks.loadError(file.src));
    this.load.image('arena-floor',ARENA_ASSETS.environment);
    ARENA_ASSETS.players.forEach((url,i)=>this.load.image(`soldier-${i+1}`,url));
    ARENA_ASSETS.bosses.forEach((url,i)=>this.load.image(`boss-${i+1}`,url));
    ARENA_ASSETS.weapons.forEach((url,i)=>this.load.image(`gun-${i+1}`,url));
    ARENA_ASSETS.enemies.forEach((url)=>this.load.image(`enemy-${url.split('/').pop()?.replace('.png','')}`,url));
    this.load.image('avatar-fallback',ARENA_ASSETS.fallback);
    for(const [key,url] of Object.entries(ARENA_ASSETS.audio))this.load.audio(key,url);
  }
  create() {
    this.floor=this.add.image(270,480,'arena-floor').setDisplaySize(540,960).setDepth(0);
    const ambience=this.add.graphics().setDepth(5);
    ambience.lineStyle(1,0x4adee9,.15);
    for(let y=260;y<826;y+=72) {
      ambience.lineBetween(60,y,480,y);
    }
    ambience.lineStyle(2,0x57e3ef,.13).strokeEllipse(270,438,388,465);
    ambience.lineStyle(1,0xff7591,.12).strokeCircle(270,360,126);
    this.bossShadow=this.add.ellipse(WORLD.bossX,WORLD.bossY+63,145,40,0x000a12,.7).setDepth(10);
    this.bossRing=this.add.graphics().setPosition(WORLD.bossX,WORLD.bossY).setDepth(13);
    this.bossSprite=this.add.image(WORLD.bossX,WORLD.bossY,'boss-1').setScale(this.bossScale).setDepth(25);
    this.makeBulletTexture('bullet-friendly',0x8dfcff);
    this.makeBulletTexture('bullet-hostile',0xff698c);
    this.makeBulletTexture('bullet-omega',0xffd582);
    this.ready=true;
    if(this.latest)this.applySnapshot(this.latest);
    for(const effect of this.queueEffects)this.playEffect(effect);
    this.queueEffects=[];
    void document.fonts.ready.then(()=>{
      for(const fighter of this.fighters.values())fighter.label.setText(fighter.label.text);
    });
  }
  private makeBulletTexture(key:string,color:number) {
    const g=this.add.graphics();
    g.fillStyle(color,.13).fillEllipse(12,16,20,29);
    g.fillStyle(color,.36).fillEllipse(12,16,12,24);
    g.fillStyle(color,.86).fillTriangle(12,2,18,22,6,22);
    g.fillStyle(0xffffff,.95).fillEllipse(12,12,4,12);
    g.generateTexture(key,24,32);g.destroy();
  }
  setSnapshot(snapshot:GameSnapshot) {
    this.latest=snapshot;
    if(this.ready)this.applySnapshot(snapshot);
  }
  private applySnapshot(snapshot:GameSnapshot) {
    const b=snapshot.boss;
    const newLevel=b.level!==this.bossLevel;
    if(newLevel) {
      this.bossLevel=b.level;
      this.bossSprite.setTexture(`boss-${b.variant}`).setVisible(true).setAngle(0);
      this.bossScale=.64+Math.min(.17,b.level*.018);
      this.bossSprite.setAlpha(0).setScale(this.bossScale*.5);
      this.tweens.add({targets:this.bossSprite,alpha:1,scale:this.bossScale,duration:850,ease:'Back.Out'});
    }
    if(b.transition&&!this.bossTransition) {
      this.tweens.killTweensOf(this.bossSprite);
      this.tweens.add({targets:this.bossSprite,alpha:0,scale:this.bossScale*1.55,
        angle:25,duration:700,ease:'Cubic.Out',onComplete:()=>this.bossSprite.setVisible(false)});
    }
    if(!b.transition&&this.bossTransition&&!newLevel) {
      this.bossSprite.setVisible(true).setAlpha(1).setScale(this.bossScale).setAngle(0);
    }
    this.bossTargetX=b.x;this.bossTargetY=b.y;
    this.bossTransition=b.transition;
    this.bossRing.setVisible(!b.transition);
    this.bossShadow.setVisible(!b.transition);
    this.drawBossRing(b.hp/Math.max(1,b.maxHp),b.phase);
    const seen=new Set<string>();
    for(const player of snapshot.players) {
      seen.add(player.id);
      let art=this.fighters.get(player.id);
      if(!art){art=this.createPlayer(player);this.fighters.set(player.id,art);}
      const wasAlive=art.data.alive;
      art.data=player;art.targetX=player.x;art.targetY=player.y;
      if(wasAlive!==player.alive) {
        this.tweens.killTweensOf(art.mech);
        if(player.alive) {
          art.mech.setScale(.28).setAlpha(.2);
          this.tweens.add({targets:art.mech,scale:.54,alpha:1,duration:480,ease:'Back.Out'});
        } else this.tweens.add({targets:art.mech,scale:.38,alpha:.28,duration:320});
      }
      art.node.setDepth(32+player.y/20).setAlpha(player.alive?1:.52);
      art.mech.rotation=player.facing;
      const gunIndex=WEAPON_ORDER.indexOf(player.weapon)+1;
      if(art.gun.texture.key!==`gun-${gunIndex}`)art.gun.setTexture(`gun-${gunIndex}`);
      art.gun.setTint(WEAPONS[player.weapon].color);
      art.ring.setStrokeStyle(player.boosted?2:1,player.followed?0xffb48d:WEAPONS[player.weapon].color,player.alive?.84:.32);
      art.ring.setScale(player.boosted?1.12:1);
      if(art.label.text!==player.username)art.label.setText(player.username);
      this.drawPlayerBar(art.bar,player);
      if(player.avatar && !art.avatarRequested)this.fetchAvatar(player.id,art);
    }
    for(const [id,art] of this.fighters)if(!seen.has(id)){
      art.node.destroy();this.fighters.delete(id);
    }
    const activeEnemies=new Set<string>();
    for(const enemy of snapshot.enemies) {
      activeEnemies.add(enemy.id);
      let art=this.enemiesArt.get(enemy.id);
      if(!art){art=this.createEnemy(enemy);this.enemiesArt.set(enemy.id,art);}
      art.data=enemy;art.targetX=enemy.x;art.targetY=enemy.y;
      art.node.setDepth(28+enemy.y/20);
      art.mech.rotation=enemy.facing;
      this.drawEnemyBar(art.bar,enemy);
    }
    for(const [id,art] of this.enemiesArt)if(!activeEnemies.has(id)){
      this.enemiesArt.delete(id);
      this.tweens.add({targets:art.node,scale:.2,alpha:0,angle:30,duration:230,
        ease:'Cubic.In',onComplete:()=>art.node.destroy()});
    }
    const activeBullets=new Set<number>();
    for(const shot of snapshot.projectiles) {
      activeBullets.add(shot.id);
      let art=this.bullets.get(shot.id);
      if(!art) {
        const image=this.bulletPool.pop()??this.add.image(shot.x,shot.y,'bullet-friendly');
        const key=shot.owner==='player'?(shot.weapon==='legendary'||shot.weapon==='cannon'?'bullet-omega':'bullet-friendly'):'bullet-hostile';
        image.setTexture(key).setVisible(true).setActive(true).setAlpha(.95).setDepth(54).setBlendMode(Phaser.BlendModes.ADD);
        image.setPosition(shot.x,shot.y).setScale(shot.radius>5?1.2:.86);
        art={image,targetX:shot.x,targetY:shot.y,owner:shot.owner};this.bullets.set(shot.id,art);
      } else {
        const angle=Math.atan2(shot.y-art.targetY,shot.x-art.targetX);
        if(Number.isFinite(angle))art.image.rotation=angle+Math.PI/2;
        art.targetX=shot.x;art.targetY=shot.y;
      }
    }
    for(const [id,art] of this.bullets)if(!activeBullets.has(id)){
      art.image.setVisible(false).setActive(false);
      if(this.bulletPool.length<300)this.bulletPool.push(art.image);else art.image.destroy();
      this.bullets.delete(id);
    }
  }
  private drawBossRing(ratio:number,phase:number) {
    const g=this.bossRing;g.clear();
    g.lineStyle(1,0xff8eab,.19).strokeCircle(0,0,93);
    g.lineStyle(1,0xff486d,.43).strokeCircle(0,0,84);
    g.lineStyle(4,phase===2?0xffa881:0xff5478,.83);
    g.beginPath();g.arc(0,0,85,-Math.PI/2,-Math.PI/2+Math.PI*2*Math.max(0,ratio),false);g.strokePath();
    g.lineStyle(2,0x55dbe6,.22);
    for(let a=0;a<8;a++) {
      const angle=a*Math.PI/4+Math.PI/8;
      g.lineBetween(Math.cos(angle)*98,Math.sin(angle)*98,Math.cos(angle)*105,Math.sin(angle)*105);
    }
  }
  private createPlayer(player:PlayerView):PlayerArt {
    const index=(this.hash(player.id)%6)+1;
    const shadow=this.add.ellipse(0,20,45,14,0x010812,.68);
    const glow=this.add.ellipse(0,6,54,54,WEAPONS[player.weapon].color,.08);
    const ring=this.add.ellipse(0,6,55,55,0x071b27,.4).setStrokeStyle(1,0x6deff7,.8);
    const mech=this.add.image(0,-6,`soldier-${index}`).setScale(.54);
    const gun=this.add.image(23,-21,`gun-${WEAPON_ORDER.indexOf(player.weapon)+1}`).setDisplaySize(25,25).setAngle(-90);
    const portrait=this.add.image(20,16,'avatar-fallback').setDisplaySize(25,25);
    const label=this.add.text(0,36,player.username,{
      fontFamily:'Space',fontSize:'11px',fontStyle:'600',color:'#e9f9ff',
      stroke:'#02101b',strokeThickness:4,align:'center',
    }).setOrigin(.5,0).setResolution(1.25);
    const bar=this.add.graphics();
    const node=this.add.container(player.x,player.y,[shadow,glow,ring,mech,gun,portrait,label,bar]).setDepth(32+player.y/20);
    node.setScale(0).setAlpha(0);
    this.tweens.add({targets:node,scale:1,alpha:1,duration:340,ease:'Back.Out'});
    this.drawPlayerBar(bar,player);
    return {node,targetX:player.x,targetY:player.y,data:player,mech,gun,portrait,ring,label,bar,avatarRequested:false};
  }
  private drawPlayerBar(graphic:Phaser.GameObjects.Graphics,p:PlayerView) {
    graphic.clear().fillStyle(0x04101b,.85).fillRoundedRect(-21,51,42,5,2);
    graphic.fillStyle(p.hp/p.maxHp>.28?0x65eddb:0xff6981,1).fillRoundedRect(-20,52,40*Math.max(0,p.hp/p.maxHp),3,1);
  }
  private createEnemy(enemy:EnemyView):EnemyArt {
    const shadow=this.add.ellipse(0,13,35,12,0x020612,.65);
    const scale=enemy.kind==='brute'||enemy.kind==='elite'?.66:enemy.kind==='minion'?.38:.48;
    const mech=this.add.image(0,0,`enemy-${enemy.kind}`).setScale(scale);
    const bar=this.add.graphics();
    const node=this.add.container(enemy.x,enemy.y,[shadow,mech,bar]).setDepth(28+enemy.y/20);
    node.setScale(0);this.tweens.add({targets:node,scale:1,duration:280,ease:'Back.Out'});
    this.drawEnemyBar(bar,enemy);
    return {node,targetX:enemy.x,targetY:enemy.y,data:enemy,mech,bar};
  }
  private drawEnemyBar(bar:Phaser.GameObjects.Graphics,enemy:EnemyView) {
    bar.clear().fillStyle(0x070e17,.9).fillRect(-20,31,40,4);
    bar.fillStyle(enemy.kind==='elite'?0xf7b076:0xf06183,1).fillRect(-19,32,38*Math.max(0,enemy.hp/enemy.maxHp),2);
  }
  private hash(id:string) {let h=0;for(const char of id)h=((h<<5)-h+char.charCodeAt(0))|0;return Math.abs(h);}
  private fetchAvatar(id:string,art:PlayerArt) {
    const key=`avatar-${id}`;
    if(this.textures.exists(key)) {art.portrait.setTexture(key);art.avatarRequested=true;return;}
    const lastAttempt=this.avatarPending.get(id)??0;
    if(lastAttempt && Date.now()-lastAttempt<60_000)return;
    art.avatarRequested=true;this.avatarPending.set(id,Date.now());
    const image=new Image();image.decoding='async';
    image.onload=()=>{
      const canvas=document.createElement('canvas');canvas.width=64;canvas.height=64;
      const ctx=canvas.getContext('2d');if(!ctx)return;
      ctx.clearRect(0,0,64,64);ctx.save();ctx.beginPath();ctx.arc(32,32,29,0,Math.PI*2);ctx.clip();
      const size=Math.min(image.naturalWidth,image.naturalHeight);
      ctx.drawImage(image,(image.naturalWidth-size)/2,(image.naturalHeight-size)/2,size,size,3,3,58,58);
      ctx.restore();ctx.beginPath();ctx.arc(32,32,29,0,Math.PI*2);ctx.strokeStyle='#86f5f1';ctx.lineWidth=3;ctx.stroke();
      if(!this.textures.exists(key))this.textures.addCanvas(key,canvas);
      const current=this.fighters.get(id);
      if(current)current.portrait.setTexture(key);
      this.avatarTextureOrder.push(key);
      // Keep at most 85 decoded 64x64 profile textures (about 1.4MB).
      while(this.avatarTextureOrder.length>85) {
        const active=new Set([...this.fighters.values()].map(f=>`avatar-${f.data.id}`));
        const index=this.avatarTextureOrder.findIndex(texture=>!active.has(texture));
        if(index<0)break; // keep portraits currently visible in the arena
        const [old]=this.avatarTextureOrder.splice(index,1);
        if(old&&this.textures.exists(old))this.textures.remove(old);
      }
    };
    image.onerror=()=>{art.avatarRequested=false;};
    image.src=`/api/avatar/${encodeURIComponent(id)}`;
  }
  effects(effects:ArenaEffect[]) {
    if(!this.ready) {this.queueEffects.push(...effects.slice(0,30));return;}
    for(const effect of effects)this.playEffect(effect);
  }
  private playEffect(effect:ArenaEffect) {
    const color=effect.color??0x87f5f4;
    if(effect.kind==='impact') {
      if(effect.amount && this.activeFloats<30)this.floatText(effect.x,effect.y-25,`${effect.amount}`,color);
      if(this.activeSparks<34)this.spark(effect.x,effect.y,color,1);
      const now=performance.now();
      if(now-this.lastBossFlashAt>520 && Math.hypot(effect.x-this.bossX,effect.y-this.bossY)<55) {
        this.lastBossFlashAt=now;
        this.bossSprite.setTint(0xffaab7);
        this.time.delayedCall(60,()=>this.bossSprite?.clearTint());
      }
    } else if(effect.kind==='shot') {
      if(this.activeSparks<34)this.spark(effect.x,effect.y,color,.55);
      if(++this.shootPulse%3===0)this.playSound(effect.label==='pistol'?'pistol':effect.label==='rifle'?'rifle':'laser',155,.24);
    } else if(effect.kind==='bossDeath') {
      for(let i=0;i<13;i++)this.spark(effect.x+(Math.random()-.5)*110,effect.y+(Math.random()-.5)*100,0xff7792,2);
      this.callbacks.callout('BOSS DEFEATED','NEXT LEVEL INBOUND','gold');
      this.playSound('explosion',0,.7);
    } else if(effect.kind==='bossSpawn') {
      this.callbacks.callout(`BOSS LV.${this.bossLevel}`,(effect.label??'NEW THREAT').toUpperCase(),'red');
      this.playSound('warning',0,.6);
    } else if(effect.kind==='warning') {
      this.spark(effect.x,effect.y,0xff597b,1.8);
      this.playSound('bossShot',320,.28);
    } else if(effect.kind==='follow'||effect.kind==='gift'||effect.kind==='upgrade') {
      if(effect.kind!=='upgrade'||effect.label)this.floatText(effect.x,effect.y-52,effect.label??'UPGRADE',color,true);
      for(let i=0;i<6;i++)this.spark(effect.x+(Math.random()-.5)*60,effect.y+(Math.random()-.5)*55,color,.8);
      if(effect.kind==='follow')this.callbacks.callout('FOLLOW POWER-UP','ADVANCED RIFLE / ARMOR BOOST','cyan');
      if(effect.kind==='gift')this.callbacks.callout('GIFT ACTIVATED',effect.label??'SPECIAL REWARD','gold');
      this.playSound(effect.kind==='gift'?'gift':'upgrade',160,.52);
    } else if(effect.kind==='death') {
      for(let i=0;i<5;i++)this.spark(effect.x+(Math.random()-.5)*20,effect.y+(Math.random()-.5)*20,color,.9);
      this.playSound('explosion',280,.36);
    } else if(effect.kind==='spawn'||effect.kind==='heal') {
      this.spark(effect.x,effect.y,color,1.3);
      if(effect.kind==='spawn'&&effect.label)this.playSound('upgrade',500,.13);
    }
  }
  private spark(x:number,y:number,color:number,size:number) {
    if(this.activeSparks>=36)return;
    const spark=this.sparks.pop()??this.add.circle(x,y,4,color,.88).setDepth(70);
    this.activeSparks++;
    spark.setPosition(x,y).setFillStyle(color,.9).setVisible(true).setScale(size).setAlpha(.9);
    this.tweens.add({targets:spark,scale:size*4,alpha:0,duration:260+size*120,ease:'Quad.Out',onComplete:()=>{
      spark.setVisible(false);this.sparks.push(spark);this.activeSparks--;
    }});
  }
  private floatText(x:number,y:number,content:string,color:number,large=false) {
    const text=this.floatPool.pop()??this.add.text(0,0,'',{
      fontFamily:'Rajdhani',fontSize:'16px',fontStyle:'700',stroke:'#07101c',strokeThickness:3,
    }).setOrigin(.5).setDepth(80);
    this.activeFloats++;
    text.setText(content.slice(0,26)).setColor(colorHex(color)).setFontSize(large?17:14)
      .setPosition(x,y).setVisible(true).setAlpha(1).setScale(large?1.2:1);
    this.tweens.add({targets:text,y:y-36,alpha:0,duration:large?1100:720,ease:'Quad.Out',onComplete:()=>{
      text.setVisible(false);this.floatPool.push(text);this.activeFloats--;
    }});
  }
  update(time:number,delta:number) {
    if(!this.ready)return;
    const ease=Math.min(1,delta/74);
    this.bossX=Phaser.Math.Linear(this.bossX,this.bossTargetX,ease);
    this.bossY=Phaser.Math.Linear(this.bossY,this.bossTargetY,ease);
    this.bossSprite.setPosition(this.bossX,this.bossY);
    this.bossRing.setPosition(this.bossX,this.bossY).setRotation(time*.00009);
    this.bossShadow.setPosition(this.bossX,this.bossY+61);
    if(!this.bossTransition&&!this.tweens.isTweening(this.bossSprite))
      this.bossSprite.setScale(this.bossScale*(1+Math.sin(time*.003)*.012));
    for(const art of this.fighters.values()) {
      const moving=Math.hypot(art.node.x-art.targetX,art.node.y-art.targetY)>1.2;
      art.node.x=Phaser.Math.Linear(art.node.x,art.targetX,ease);
      art.node.y=Phaser.Math.Linear(art.node.y,art.targetY,ease);
      art.mech.y=-6+(moving?Math.sin(time*.018+this.hash(art.data.id))*.85:Math.sin(time*.002+this.hash(art.data.id))*.35);
      art.gun.y=art.mech.y-14;
    }
    for(const art of this.enemiesArt.values()) {
      art.node.x=Phaser.Math.Linear(art.node.x,art.targetX,ease);
      art.node.y=Phaser.Math.Linear(art.node.y,art.targetY,ease);
      if(art.data.kind==='drone')art.mech.y=Math.sin(time*.005+art.data.phase)*2.3;
    }
    for(const art of this.bullets.values()) {
      art.image.x=Phaser.Math.Linear(art.image.x,art.targetX,Math.min(1,delta/56));
      art.image.y=Phaser.Math.Linear(art.image.y,art.targetY,Math.min(1,delta/56));
    }
  }
  setVolumes(music:number,effects:number) {
    this.musicVolume=Phaser.Math.Clamp(music,0,1);
    this.effectsVolume=Phaser.Math.Clamp(effects,0,1);
    if(this.music && 'setVolume' in this.music) (this.music as Phaser.Sound.WebAudioSound).setVolume(this.musicVolume);
  }
  toggleAudio():boolean {
    this.audioEnabled=!this.audioEnabled;
    if(this.audioEnabled) {
      if(!this.music&&this.cache.audio.exists('music'))this.music=this.sound.add('music',{loop:true,volume:this.musicVolume});
      if(this.music&&!this.music.isPlaying)this.music.play();
    } else this.music?.stop();
    return this.audioEnabled;
  }
  private playSound(key:string,minGap:number,scale:number) {
    if(!this.audioEnabled||this.effectsVolume===0||this.activeSounds>=5||!this.cache.audio.exists(key))return;
    const now=performance.now();
    if(now-(this.lastSound.get(key)??0)<minGap)return;
    this.lastSound.set(key,now);this.activeSounds++;
    const sound=this.sound.add(key,{volume:this.effectsVolume*scale});
    let finished=false;
    const clean=()=>{if(finished)return;finished=true;sound.destroy();this.activeSounds=Math.max(0,this.activeSounds-1);};
    sound.once(Phaser.Sound.Events.COMPLETE,clean);
    try {sound.play();this.time.delayedCall(2600,clean);}
    catch {clean();}
  }
}
export function mountGame(callbacks:SceneCallbacks) {
  const forceCanvas=new URLSearchParams(location.search).get('renderer')==='canvas';
  const scene=new ArenaScene(callbacks);
  const game=new Phaser.Game({
    type:forceCanvas?Phaser.CANVAS:Phaser.AUTO,
    width:WORLD.width,height:WORLD.height,parent:'game-canvas',backgroundColor:'#06121d',
    scene:[scene],
    scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},
    render:{antialias:true,pixelArt:false,roundPixels:false,powerPreference:'low-power'},
    fps:{target:60,min:30,smoothStep:true},
  });
  return {game,scene};
}
