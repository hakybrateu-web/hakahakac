import type { ArenaEvent, Viewer } from '../../shared/types';
import { allowedAvatarUrl } from './avatar';

type RecordLike = Record<string, unknown>;
const obj = (v:unknown):RecordLike => v && typeof v==='object' && !Array.isArray(v) ? v as RecordLike : {};
const str = (v:unknown):string => typeof v==='string'?v:typeof v==='bigint'?v.toString():'';
const number = (v:unknown):number | null => {
  const n=typeof v==='number'?v:typeof v==='string'&&v!==''?Number(v):NaN;
  return Number.isSafeInteger(n) && n>=0 ? n : null;
};
function avatar(user:RecordLike) {
  for(const key of ['avatarThumb','avatarMedium','avatarLarge']) {
    const model=obj(user[key]);const urls=model.urlList;
    if(Array.isArray(urls)) for(const item of urls) {
      const url=allowedAvatarUrl(item);
      if(url)return url;
    }
  }
  return null;
}
function viewerFrom(user:unknown):Viewer|null {
  const data=obj(user);
  // v2.6 proto v3 User.id is a decimal string, not a display name. Do not
  // merge two people just because their nicknames happen to match.
  const id=str(data.id||data.userId);
  if(!/^[1-9][0-9]{0,39}$/.test(id))return null;
  const username=(str(data.displayId)||str(data.uniqueId)).replace(/^@/,'').trim().slice(0,24);
  return {
    id,username:username||'TikTok user',
    displayName:(str(data.nickname)||username||'TikTok user').trim().slice(0,28),
    avatarUrl:avatar(data),
  };
}
/** Connector v2.6 raw protobuf payload -> small, validated game event. */
export class EventNormalizer {
  private seen=new Map<string,number>();
  constructor(private readonly clock:()=>number=Date.now){}
  private duplicate(key:string,ttl:number) {
    const now=this.clock();
    if((this.seen.get(key)??0)>now)return true;
    this.seen.set(key,now+ttl);
    if(this.seen.size>9000) {
      for(const [k,v] of this.seen)if(v<=now)this.seen.delete(k);
      while(this.seen.size>8000)this.seen.delete(this.seen.keys().next().value!);
    }
    return false;
  }
  normalize(kind:ArenaEvent['kind'],input:unknown):ArenaEvent|null {
    const data=obj(input);
    const viewer=viewerFrom(data.user);
    if(!viewer)return null;
    const common=obj(data.common);
    const msgId=str(common.msgId)||str(data.msgId);
    const roomId=str(common.roomId);
    let key=msgId?`${roomId}:${kind}:${msgId}`:'';
    let ttl=2*60*60_000;
    let eventId=msgId?`${roomId}:${msgId}`:undefined;
    let result:ArenaEvent;
    if(kind==='like') {
      const count=number(data.count);
      if(count===null||count<1||count>100_000)return null;
      // 'total' is the ROOM total, never a user's cumulative count. It can
      // help fingerprint a repeated payload when msgId is absent, nothing more.
      if(!key) {key=`like:${viewer.id}:${count}:${str(data.total)}`;ttl=1800;}
      result={kind,viewer,count,eventId};
    } else if(kind==='follow') {
      if(!key){key=`follow:${viewer.id}`;ttl=10_000;}
      result={kind,viewer,eventId};
    } else if(kind==='gift') {
      const id=str(data.giftId);
      if(!id||id==='0')return null;
      const gift=obj(data.gift);
      const extended=obj(data.extendedGiftInfo);
      // Streak updates contain cumulative counts. Award exactly once when
      // repeatEnd=1, rather than summing intermediate repeatCounts.
      if(number(gift.type)===1 && number(data.repeatEnd)!==1)return null;
      const repeatCount=number(data.repeatCount)??1;
      if(repeatCount<1||repeatCount>10_000)return null;
      const groupId=str(data.groupId);
      if(groupId && number(gift.type)===1) {
        key=`gift-streak:${roomId}:${viewer.id}:${id}:${groupId}`;
        eventId=key;
      } else if(!key) {
        const logId=str(data.logId)||str(data.orderId);
        if(logId) {key=`gift:${roomId}:${logId}`;eventId=key;}
        else {key=`gift-fallback:${roomId}:${viewer.id}:${id}:${repeatCount}`;ttl=3500;}
      }
      const cost=[gift.diamondCount,extended.diamondCount,extended.diamond_count,extended.cost]
        .map(number).find(value=>value!==null && value>0) ?? null;
      result={kind,viewer,giftId:id,
        giftName:(str(gift.name)||str(extended.name)||`Gift ${id}`).slice(0,32),
        diamondCount:cost,repeatCount,eventId};
    } else if(kind==='member') {
      if(!key){key=`member:${viewer.id}`;ttl=18_000;}
      result={kind,viewer,eventId};
    } else {
      const text=str(data.content||data.comment).slice(0,140);
      if(!text.trim())return null;
      if(!key){key=`chat:${viewer.id}:${text}`;ttl=2000;}
      result={kind:'chat',viewer,text,eventId};
    }
    return this.duplicate(key,ttl)?null:result;
  }
}
