import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve, sep, extname } from 'node:path';
import { performance } from 'node:perf_hooks';
import { WebSocket, WebSocketServer } from 'ws';
import type { ViteDevServer } from 'vite';
import { LIMITS, SNAPSHOT_HZ, TICK_HZ } from '../../shared/config';
import type { PublicStatus, ServerMessage } from '../../shared/types';
import { ArenaGame } from './engine';
import { LiveBridge, creatorHandle, type ConnectorLike } from './live';
import { ArenaStore } from './store';
import { AvatarCache } from './avatar';

const projectRoot=fileURLToPath(new URL('../../',import.meta.url));
const buildDir=resolve(projectRoot,'dist/client');
const mime:Record<string,string>={
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8',
  '.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg',
  '.svg':'image/svg+xml','.ogg':'audio/ogg','.wav':'audio/wav',
  '.woff2':'font/woff2','.txt':'text/plain; charset=utf-8',
};
const headers={
  'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
  'X-Frame-Options':'SAMEORIGIN',
  // Phaser creates same-origin Blob URLs while decoding image assets. Without
  // blob: the production CSP blocks every sprite even though files return 200.
  'Content-Security-Policy':"default-src 'self'; img-src 'self' data: blob:; media-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' ws: wss:; font-src 'self'; object-src 'none'; base-uri 'none'",
};
function respond(res:ServerResponse,status:number,data:unknown) {
  res.writeHead(status,{...headers,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}
async function readBody(req:IncomingMessage):Promise<Record<string,unknown>> {
  let size=0;const chunks:Buffer[]=[];
  for await(const chunk of req) {
    const buffer=Buffer.from(chunk as Buffer);
    size+=buffer.length;
    if(size>8192)throw new Error('Request too large');
    chunks.push(buffer);
  }
  try {
    const data=JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
    if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('Invalid request');
    return data as Record<string,unknown>;
  } catch {throw new Error('Expected a JSON object');}
}
function originMatches(req:IncomingMessage) {
  const origin=req.headers.origin;
  if(!origin)return true; // allows CLI/Termux operator requests with a token
  try {
    const source=new URL(origin);
    return source.host===req.headers.host || source.host===req.headers['x-forwarded-host'];
  } catch {return false;}
}
function authorized(req:IncomingMessage,token:string|null) {
  if(!token||token.length<12)return false;
  const candidate=req.headers['x-admin-token'];
  if(typeof candidate!=='string')return false;
  const a=Buffer.from(token),b=Buffer.from(candidate);
  return a.length===b.length && timingSafeEqual(a,b);
}
/** Local browser exemption; remote access has a separate explicit policy below. */
function localOperator(req:IncomingMessage) {
  if(!['127.0.0.1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress??''))return false;
  const host=req.headers.host?.toLowerCase();
  if(!host||!/^(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/.test(host))return false;
  // A proxy may connect over loopback. Forwarding headers disqualify the local
  // exemption; they never grant it. A proxy that also rewrites Host to localhost
  // and strips all forwarding metadata is indistinguishable from a local peer:
  // such a proxy must not be used for protected deployments (see README).
  for(const header of ['forwarded','x-forwarded-for','x-forwarded-host','x-forwarded-proto',
    'x-real-ip','x-client-ip','true-client-ip','cf-connecting-ip'])if(req.headers[header])return false;
  // Chromium omits Origin on a same-origin JSON fetch. Fetch Metadata gives
  // that browser path a CSRF check; without either, require the operator key.
  // Fetch Metadata alone does not establish locality and can be forged by a CLI.
  if(!req.headers.origin)return req.headers['sec-fetch-site']==='same-origin'
    &&req.headers['sec-fetch-mode']==='cors'&&req.headers['sec-fetch-dest']==='empty';
  try {
    const origin=new URL(req.headers.origin);
    return (origin.protocol==='http:'||origin.protocol==='https:')&&origin.host===host;
  } catch {return false;}
}
async function serveFile(req:IncomingMessage,res:ServerResponse,pathname:string) {
  let filepath:string;
  try { filepath=resolve(buildDir,`.`+decodeURIComponent(pathname)); }
  catch {respond(res,400,{error:'Invalid path'});return;}
  if(!filepath.startsWith(buildDir+sep) && filepath!==buildDir) {
    respond(res,403,{error:'Forbidden'});return;
  }
  try {
    let info=await stat(filepath);
    if(!info.isFile())throw new Error('not a file');
    res.writeHead(200,{...headers,'Content-Type':mime[extname(filepath)]??'application/octet-stream',
      'Content-Length':info.size,'Cache-Control':extname(filepath)==='.html'?'no-cache':'public, max-age=86400'});
    if(req.method==='HEAD'){res.end();return;}
    createReadStream(filepath).pipe(res);return;
  } catch {
    // Only route navigation to index.html; never return HTML for missing assets.
    if(pathname==='/'||(!extname(pathname)&&!pathname.startsWith('/assets/'))) {
      filepath=resolve(buildDir,'index.html');
      try {
        const content=await readFile(filepath);
        res.writeHead(200,{...headers,'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'});
        res.end(content);return;
      } catch { /* build not yet run */ }
    }
    respond(res,404,{error:'Not found. Run npm run build before npm start.'});
  }
}

export interface AppOptions {
  port?:number; useVite?:boolean; adminToken?:string|null;
  /** Explicitly opt in for a short-lived, untrusted preview; never use for a public broadcast. */
  allowRemoteUsernameOnly?:boolean;
  dataDir?:string; connectorFactory?:(creator:string)=>ConnectorLike;
}
/** Injectable connector and storage location allow offline HTTP/WS tests without a real LIVE room. */
export async function startApp(options:AppOptions={}) {
  const useVite=options.useVite??process.env.NODE_ENV==='development';
  const port=options.port??Number(process.env.PORT||3000);
  const adminToken=options.adminToken===undefined?process.env.ADMIN_TOKEN??null:options.adminToken;
  const remoteControlOpen=options.allowRemoteUsernameOnly??process.env.ALLOW_REMOTE_USERNAME_ONLY==='1';
  if(remoteControlOpen&&adminToken)throw new Error('Choose either ADMIN_TOKEN or ALLOW_REMOTE_USERNAME_ONLY=1, not both');
  if(adminToken&&adminToken.length<12)throw new Error('ADMIN_TOKEN must be at least 12 characters');
  const dataDir=options.dataDir??resolve(projectRoot,'data');
  // A LIVE creator gets a separate checkpoint. No audience data is loaded
  // before an authorized creator is selected, even if old files exist.
  let store:ArenaStore|null=null;
  const storeFor=(handle:string)=>new ArenaStore(resolve(dataDir,'creators',`${handle.toLowerCase()}.json`));
  const game=new ArenaGame();
  const avatarCache=new AvatarCache();
  const clients=new Set<WebSocket>();
  let vite:ViteDevServer|null=null;
  const started=Date.now();
  const send=(ws:WebSocket,message:ServerMessage)=>{
    if(ws.readyState!==WebSocket.OPEN)return;
    if(ws.bufferedAmount>512_000){ws.terminate();return;}
    ws.send(JSON.stringify(message));
  };
  const broadcast=(message:ServerMessage)=>{
    const data=JSON.stringify(message);
    for(const ws of clients) {
      if(ws.readyState!==WebSocket.OPEN)continue;
      if(ws.bufferedAmount>512_000){ws.terminate();continue;}
      ws.send(data);
    }
  };
  const bridge=new LiveBridge(event=>{game.ingest(event);},()=>broadcast({type:'status',data:status()}),options.connectorFactory);
  // Operator requests may overlap over HTTP. Serialize creator switches so
  // a queued reconnect cannot save the new audience into the old checkpoint.
  let controls:Promise<unknown>=Promise.resolve();
  const serialize=<T>(operation:()=>Promise<T>):Promise<T>=>{
    const result=controls.then(operation,operation);
    controls=result.catch(()=>{});
    return result;
  };
  function status():PublicStatus {
    return {
      connection:bridge.state.connection,creator:bridge.state.creator,
      roomId:bridge.state.roomId,detail:bridge.state.detail,
      bossLevel:game.boss.level,players:game.spawnedPlayers().length,
      viewers:bridge.state.viewers,
      uptimeSeconds:Math.round((Date.now()-started)/1000),remoteControlOpen,
      operatorRequired:Boolean(adminToken),
    };
  }
  async function handleApi(req:IncomingMessage,res:ServerResponse,pathname:string) {
    if(req.method==='GET'&&pathname==='/api/health')return respond(res,200,{ok:true,bossLevel:game.boss.level});
    if(req.method==='GET'&&pathname==='/api/status')return respond(res,200,status());
    if(req.method==='GET'&&pathname.startsWith('/api/avatar/')) {
      let id:string;
      try {id=decodeURIComponent(pathname.slice('/api/avatar/'.length));}
      catch {return respond(res,400,{error:'Invalid avatar ID'});}
      const player=game.players.get(id);
      const image=player ? await avatarCache.get(player) : null;
      if(!image)return respond(res,404,{error:'Avatar unavailable'});
      res.writeHead(200,{...headers,'Content-Type':image.mime,'Cache-Control':'public, max-age=300','Content-Length':image.bytes.length});
      res.end(image.bytes);return;
    }
    if(req.method!=='POST'||(pathname!=='/api/connect'&&pathname!=='/api/disconnect'))
      return respond(res,404,{error:'Unknown API endpoint'});
    if(!originMatches(req))return respond(res,403,{error:'Wrong origin'});
    // A configured operator key takes precedence even if a reverse proxy
    // disguises its remote visitor as a loopback client.
    const permitted=remoteControlOpen||(adminToken?authorized(req,adminToken):localOperator(req));
    if(!permitted)return respond(res,403,{error:adminToken
      ?'This server requires the correct operator key for LIVE controls'
      :'Only a direct localhost browser can connect by username alone. For remote control, set ADMIN_TOKEN (12+ characters) on the server or explicitly opt in to a short-lived open preview.'});
    let body:Record<string,unknown>;
    try {body=await readBody(req);}catch(error){return respond(res,400,{error:(error as Error).message});}
    if(pathname==='/api/connect') {
      const handle=creatorHandle(body.username);
      if(!handle)return respond(res,400,{error:'Enter a valid TikTok creator username'});
      try {
        const prepared=await serialize(async()=>{
          if(game.creator?.toLowerCase()!==handle.toLowerCase()) {
            const next=storeFor(handle);
            const savedForCreator=await next.load(); // read before touching the current game
            await bridge.disconnect(false);
            if(store)await store.save(game.save());
            // No await between reset/restore and store assignment: the periodic
            // saver can only observe a matched game + checkpoint pair.
            game.reset(handle);
            if(savedForCreator && (!savedForCreator.creator ||
              (typeof savedForCreator.creator==='string'&&savedForCreator.creator.toLowerCase()===handle.toLowerCase()))) {
              game.restore(savedForCreator);game.creator=handle;
            }
            store=next;
          }
          await bridge.connect(handle);
          return status();
        });
        return respond(res,202,prepared);
      } catch(error){console.error('LIVE connection preparation failed:',error);
        return respond(res,500,{error:'Could not prepare LIVE connection or save progression'});}
    }
    if(pathname==='/api/disconnect') {
      await serialize(()=>bridge.disconnect());return respond(res,200,status());
    }
    return respond(res,404,{error:'Unknown API endpoint'});
  }
  const server=createServer((req,res)=>{
    let pathname:string;
    try {pathname=new URL(req.url??'/','http://localhost').pathname;}
    catch {respond(res,400,{error:'Invalid request URL'});return;}
    if(pathname.startsWith('/api/')) {
      void handleApi(req,res,pathname).catch(error=>{
        console.error('API error:',error);
        if(!res.headersSent)respond(res,500,{error:'Server error'});
        else res.end();
      });return;
    }
    if(vite) {
      vite.middlewares(req,res,()=>{if(!res.headersSent)respond(res,404,{error:'Not found'});});
    } else void serveFile(req,res,pathname);
  });
  const wss=new WebSocketServer({noServer:true,maxPayload:512});
  server.on('upgrade',(req,socket,head)=>{
    if(req.url?.split('?')[0]!=='/ws') {
      if(!vite)socket.destroy(); // Vite HMR handles its own upgrade on the same server.
      return;
    }
    if(!originMatches(req)||clients.size>=LIMITS.maxSocketClients){socket.destroy();return;}
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));
  });
  wss.on('connection',ws=>{
    clients.add(ws);
    send(ws,{type:'status',data:status()});
    send(ws,game.snapshot());
    ws.on('message',raw=>{
      const text=raw.toString();
      if(text.length>512)return;
      if(text==='ping')send(ws,{type:'pong',time:Date.now()});
      // No gameplay commands are accepted over a viewer socket.
    });
    ws.on('close',()=>clients.delete(ws));
    ws.on('error',()=>clients.delete(ws));
  });
  if(useVite) {
    const { createServer:createVite }=await import('vite');
    vite=await createVite({configFile:resolve(projectRoot,'vite.config.ts'),
      server:{middlewareMode:true,hmr:{server}},appType:'spa'});
  }
  const tickDt=1/TICK_HZ;
  let last=performance.now();let accumulator=0;
  const tickTimer=setInterval(()=>{
    const now=performance.now();accumulator=Math.min(.25,accumulator+(now-last)/1000);last=now;
    let steps=0;
    while(accumulator>=tickDt&&steps++<5){
      // Restored fighters cannot keep defeating bosses while the LIVE feed is offline.
      if(bridge.state.connection==='connected')game.step(tickDt);
      accumulator-=tickDt;
    }
    if(steps>5)accumulator=0;
  },1000/TICK_HZ);
  const snapshotTimer=setInterval(()=>{
    if(!clients.size){game.drainEffects();return;}
    broadcast(game.snapshot());
    const effects=game.drainEffects();
    if(effects.length)broadcast({type:'effects',effects});
  },1000/SNAPSHOT_HZ);
  const saveTimer=setInterval(()=>{if(store)void store.save(game.save()).catch(console.error);},15_000);
  const heartbeat=setInterval(()=>{
    for(const ws of clients)if(ws.readyState===WebSocket.OPEN)ws.ping();
  },30_000);
  try {
    await new Promise<void>((ok,fail)=>{server.once('error',fail);server.listen(port,'0.0.0.0',ok);});
  } catch(error){clearInterval(tickTimer);clearInterval(snapshotTimer);clearInterval(saveTimer);clearInterval(heartbeat);await vite?.close();throw error;}
  const address=server.address();
  const actualPort=typeof address==='object'&&address?address.port:port;
  console.info(`Boss Arena LIVE listening on 0.0.0.0:${actualPort}${useVite?' (Vite middleware)':''}`);
  if(remoteControlOpen)console.warn('WARNING: Remote username-only controls are OPEN. Anyone with the preview URL can switch creators. Do not share this URL or use this setting for a public broadcast.');
  else if(!adminToken)console.info('Local browser: connect by username only. Remote controls require ADMIN_TOKEN (12+ chars).');
  async function close() {
    clearInterval(tickTimer);clearInterval(snapshotTimer);clearInterval(saveTimer);clearInterval(heartbeat);
    await controls;
    await bridge.disconnect(false);
    for(const ws of clients)ws.terminate();
    wss.close();
    if(store)await store.save(game.save()).catch(console.error);
    if(vite)await vite.close();
    await new Promise<void>(done=>server.close(()=>done()));
  }
  return {server,game,bridge,port:actualPort,close,status};
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  startApp().then(app=>{
    const shutdown=()=>void app.close().then(()=>process.exit(0)).catch(error=>{console.error(error);process.exit(1);});
    process.once('SIGINT',shutdown);process.once('SIGTERM',shutdown);
  }).catch(error=>{console.error('Boss Arena startup failed:',error);process.exitCode=1;});
}
