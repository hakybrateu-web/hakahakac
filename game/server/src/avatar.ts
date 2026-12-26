import type { PlayerState } from '../../shared/types';
import { LIMITS } from '../../shared/config';

const allowedHosts = /(^|\.)(tiktokcdn(?:-us|-eu)?\.com|muscdn\.com|tiktokv\.com|byteimg\.com)$/i;
export function allowedAvatarUrl(input: unknown): string | null {
  if (typeof input !== 'string' || input.length > 2048) return null;
  try {
    const url = new URL(input);
    if (url.protocol !== 'https:' || url.port || url.username || url.password || !allowedHosts.test(url.hostname)) return null;
    return url.toString();
  } catch { return null; }
}
interface CachedAvatar { url: string; bytes: Buffer; mime: string; expires: number }
/** Restricted same-origin proxy: prevents browser CORS/taint and refuses arbitrary URL/redirect targets. */
export class AvatarCache {
  private cache = new Map<string,CachedAvatar>();
  private pending = new Map<string,Promise<CachedAvatar|null>>();
  constructor(private readonly fetcher: typeof fetch = fetch) {}
  async get(player: Pick<PlayerState,'id'|'avatarUrl'>): Promise<CachedAvatar | null> {
    const url = allowedAvatarUrl(player.avatarUrl);
    if(!url)return null;
    const found=this.cache.get(player.id);
    if(found&&found.url===url&&found.expires>Date.now()) {
      this.cache.delete(player.id);this.cache.set(player.id,found);
      return found;
    }
    const existing=this.pending.get(player.id);
    if(existing)return existing;
    const task=this.load(url).then(avatar=>{
      if(avatar) {
        const entry={...avatar,url,expires:Date.now()+30*60_000};
        this.cache.delete(player.id);this.cache.set(player.id,entry);
        while(this.cache.size>120)this.cache.delete(this.cache.keys().next().value!);
        return entry;
      }
      return null;
    }).catch(()=>null).finally(()=>this.pending.delete(player.id));
    this.pending.set(player.id,task);
    return task;
  }
  private async load(input:string):Promise<Pick<CachedAvatar,'bytes'|'mime'>|null> {
    let current=input;
    for(let redirect=0;redirect<3;redirect++) {
      const response=await this.fetcher(current,{
        signal:AbortSignal.timeout(5000),redirect:'manual',headers:{Accept:'image/avif,image/webp,image/png,image/jpeg'},
      });
      if(response.status>=300&&response.status<400) {
        const next=response.headers.get('location');
        const verified=next ? allowedAvatarUrl(new URL(next,current).toString()) : null;
        if(!verified)return null;
        current=verified;continue;
      }
      if(!response.ok)return null;
      const mime=response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() ?? '';
      if(!['image/jpeg','image/png','image/webp','image/avif'].includes(mime))return null;
      const length=Number(response.headers.get('content-length'));
      if(length>LIMITS.maxAvatarBytes)return null;
      if(!response.body)return null;
      const reader=response.body.getReader();
      const parts:Uint8Array[]=[];let size=0;
      try {
        for(;;) {
          const {value,done}=await reader.read();if(done)break;
          size+=value.length;
          if(size>LIMITS.maxAvatarBytes)return null;
          parts.push(value);
        }
      } finally { await reader.cancel().catch(()=>{}); }
      return size>0 ? {bytes:Buffer.concat(parts),mime}:null;
    }
    return null;
  }
}
