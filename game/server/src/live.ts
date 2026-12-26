import { ControlEvent, TikTokLiveConnection, WebcastEvent } from 'tiktok-live-connector';
import type { ArenaEvent, ConnectionState } from '../../shared/types';
import { EventNormalizer } from './normalize';

export interface ConnectorLike {
  on(event: string, handler: (data: any) => void): unknown;
  connect(): Promise<{roomId?: string | number}>;
  disconnect(): Promise<void>;
}
export interface BridgeState {
  connection: ConnectionState; creator: string | null; roomId: string | null;
  detail: string; viewers: number | null;
}
const errorText = (error:unknown) => {
  const text=error instanceof Error?error.message:String(error);
  return text.replace(/[\r\n<>]/g,' ').slice(0,165);
};
/** Do not mistake a failed room lookup for an offline creator. The connector
 * tries TikTok HTML and API lookups before its optional signing-service fallback.
 * Only classify network failure when BOTH TikTok routes failed at transport level. */
function connectionFailure(error:unknown) {
  const config=error && typeof error==='object' && 'config' in error
    ? (error as {config?:{routeId?:unknown;requestErrs?:unknown}}).config : undefined;
  const causes=config?.requestErrs;
  const networkFailure=/client network socket disconnected before secure TLS connection|\b(?:ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ECONNREFUSED|ECONNRESET|UND_ERR_CONNECT_TIMEOUT|SSL_ERROR_SYSCALL)\b/i;
  if(config?.routeId==='fetchRoomIdRoute' && Array.isArray(causes) && causes.length>=2 &&
    causes.slice(0,2).every(cause=>networkFailure.test(cause instanceof Error?cause.message:String(cause)))) {
    return 'This server cannot reach TikTok to find the LIVE room (network/TLS). Your broadcast may still be live';
  }
  return errorText(error);
}
const makeConnector = (creator:string):ConnectorLike => new TikTokLiveConnection(creator,{
  processInitialData:false, // do not replay old chat/gifts on a new game connection
  enableExtendedGiftInfo:true,
  fetchRoomInfoOnConnect:true,
}) as unknown as ConnectorLike;
export function creatorHandle(input:unknown):string|null {
  if(typeof input!=='string')return null;
  const value=input.trim().replace(/^@/,'');
  return /^[A-Za-z0-9_][A-Za-z0-9._]{0,22}[A-Za-z0-9_]$/.test(value)&&!value.includes('..')?value:null;
}
/** Owns a *single* creator connection, with bounded backoff and stale-listener suppression. */
export class LiveBridge {
  state:BridgeState={connection:'idle',creator:null,roomId:null,detail:'Enter a LIVE creator to connect',viewers:null};
  private connector:ConnectorLike|null=null;
  private normalizer=new EventNormalizer();
  private timer:ReturnType<typeof setTimeout>|null=null;
  private cancelAttempt:(()=>void)|null=null;
  private generation=0;
  private attempts=0;
  private manual=false;
  constructor(
    private readonly onEvent:(event:ArenaEvent)=>void,
    private readonly onState:(state:BridgeState)=>void,
    private readonly factory:(creator:string)=>ConnectorLike=makeConnector,
    private readonly reconnectDelay?:(attempt:number,offline:boolean)=>number,
  ){}
  private update(patch:Partial<BridgeState>) {
    this.state={...this.state,...patch};this.onState({...this.state});
  }
  async connect(input:string) {
    const handle=creatorHandle(input);
    if(!handle)throw new Error('Use a TikTok username (2–24 letters, numbers, dots or underscores)');
    await this.disconnect(false);
    this.manual=false;this.attempts=0;this.normalizer=new EventNormalizer();
    const generation=this.generation;
    this.update({creator:handle,roomId:null,viewers:null,connection:'connecting',detail:`Connecting to @${handle}…`});
    void this.open(generation);
  }
  private async open(generation:number) {
    if(generation!==this.generation||this.manual||!this.state.creator)return;
    const username=this.state.creator;
    this.update({connection:this.attempts?'reconnecting':'connecting',detail:`Connecting to @${username}…`});
    let connection:ConnectorLike;
    try { connection=this.factory(username); }
    catch(error) {this.schedule(generation,errorText(error));return;}
    this.connector=connection;
    const current=()=>generation===this.generation&&!this.manual&&connection===this.connector;
    for(const [kind,alias] of [
      ['like',WebcastEvent.LIKE],['follow',WebcastEvent.FOLLOW],
      ['gift',WebcastEvent.GIFT],['member',WebcastEvent.MEMBER],
      ['chat',WebcastEvent.CHAT],
    ] as const) {
      connection.on(alias,(payload:unknown)=>{
        if(!current())return;
        try {
          const normalized=this.normalizer.normalize(kind,payload);
          if(normalized)this.onEvent(normalized);
        } catch(error) { console.warn('Discarded malformed LIVE event:',errorText(error)); }
      });
    }
    connection.on(WebcastEvent.ROOM_USER,(payload:unknown)=>{
      if(!current())return;
      const raw=payload && typeof payload==='object' ? payload as Record<string,unknown> : {};
      const n=Number(raw.total);
      if(Number.isSafeInteger(n)&&n>=0)this.update({viewers:n});
    });
    connection.on(ControlEvent.ERROR,(error:unknown)=>{
      if(!current())return;
      const text=errorText(error);
      // Gift metadata can fail without dropping the stream; don't lie about connectivity.
      if(this.state.connection==='connected')this.update({detail:`LIVE connected · upstream warning: ${text}`});
      else this.update({detail:`Connector warning: ${text}`});
    });
    connection.on(ControlEvent.DISCONNECTED,(info:unknown)=>{
      if(!current())return;
      this.connector=null;this.cancelAttempt?.();
      const detail=info && typeof info==='object' ? info as Record<string,unknown> : {};
      this.schedule(generation,`Connection closed${detail.reason?' · '+errorText(detail.reason):''}`);
    });
    connection.on(WebcastEvent.STREAM_END,()=>{
      if(!current())return;
      this.connector=null;this.cancelAttempt?.();
      void connection.disconnect().catch(()=>{});
      this.schedule(generation,'The creator ended the LIVE; checking again later',true);
    });
    let timeout:ReturnType<typeof setTimeout>|undefined;
    let cancel=()=>{};
    try {
      const result=await Promise.race([
        connection.connect(),
        new Promise<never>((_,reject)=>{timeout=setTimeout(()=>reject(new Error('Connection timed out')),20_000);}),
        new Promise<never>((_,reject)=>{cancel=()=>reject(new Error('Connection cancelled'));this.cancelAttempt=cancel;}),
      ]);
      if(!current())return;
      this.attempts=0;
      this.update({connection:'connected',roomId:String(result.roomId||''),
        detail:`Receiving real LIVE events from @${username}`});
    } catch(error) {
      if(!current())return;
      this.connector=null;
      void connection.disconnect().catch(()=>{});
      const reason=connectionFailure(error);
      this.schedule(generation,reason,/offline|not live|ended/i.test(reason));
    } finally {
      if(timeout)clearTimeout(timeout);
      if(this.cancelAttempt===cancel)this.cancelAttempt=null;
    }
  }
  private schedule(generation:number,reason:string,offline=false) {
    if(generation!==this.generation||this.manual||this.timer)return;
    this.attempts++;
    const delay=this.reconnectDelay?.(this.attempts,offline) ?? (offline
      ?Math.max(30_000,Math.min(120_000,15_000*2**Math.min(this.attempts,3)))
      :Math.min(120_000,3_000*2**Math.min(this.attempts-1,6)));
    this.update({connection:offline?'offline':'reconnecting',roomId:null,
      detail:`${reason}. Retry in ${Math.ceil(delay/1000)}s`});
    this.timer=setTimeout(()=>{this.timer=null;void this.open(generation);},delay);
  }
  async disconnect(announce=true) {
    this.generation++;this.manual=true;
    this.cancelAttempt?.();
    if(this.timer){clearTimeout(this.timer);this.timer=null;}
    const old=this.connector;this.connector=null;
    if(old)await old.disconnect().catch(error=>console.warn('Disconnect:',errorText(error)));
    if(announce)this.update({connection:'disconnected',roomId:null,viewers:null,detail:'Disconnected by operator'});
  }
}
