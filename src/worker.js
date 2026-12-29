import {readSnapshot,saveSnapshot,latestBrief} from './test-storage.js';
import {runDailyBrief} from './test-brief.js';
const security={
 'Cache-Control':'no-store, private',
 'X-Content-Type-Options':'nosniff',
 'X-Frame-Options':'DENY',
 'Referrer-Policy':'no-referrer',
 'X-Robots-Tag':'noindex, nofollow',
 'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...security,'Content-Type':'application/json; charset=utf-8'}});
const text=(s,status)=>new Response(s,{status,headers:{...security,'Content-Type':'text/plain; charset=utf-8'}});
async function bodyLimit(req){
 const cap=12*1024*1024;
 if(Number(req.headers.get('content-length'))>cap)throw Error('body too large');
 if(!req.body)throw Error('body missing');
 const r=req.body.getReader();let n=0;const chunks=[];
 try{while(true){const {done,value}=await r.read();if(done)break;n+=value.byteLength;if(n>cap){await r.cancel();throw Error('body too large')}chunks.push(value)}}finally{r.releaseLock()}
 const bytes=new Uint8Array(n);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
}
// Open demo only. All storage references point to millie_test_* tables.
export async function handle(request,env,_ctx){
 const u=new URL(request.url),path=u.pathname;
 try{
  if(path==='/api/snapshot'&&request.method==='GET'){
   const known=Number(u.searchParams.get('known')??-1);if(!Number.isSafeInteger(known)||known< -1)return json({status:'invalid'},400);
   return json(await readSnapshot(env.DB,known))
  }
  if(path==='/api/snapshot'&&request.method==='POST'){
   if(request.headers.get('Origin')!==u.origin||!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json'))return json({status:'forbidden'},403);
   let data;try{data=await bodyLimit(request)}catch{return json({status:'invalid'},400)}
   if(!data||typeof data!=='object')return json({status:'invalid'},400);
   const result=await saveSnapshot(env.DB,data);
   return json(result,result.status==='invalid'?400:200)
  }
  if(path==='/api/daily-brief'&&request.method==='GET')return json(await latestBrief(env.DB));
  if(path==='/api/health'&&request.method==='GET'){
   const h=await env.DB.prepare('SELECT revision FROM millie_test_state WHERE id=1').first();
   return json({status:h?'ok':'missing-schema',storage:'D1',mode:'public-test',authenticated:false},h?200:503)
  }
  if(path.startsWith('/api/'))return json({status:'not_found'},404);
  if(request.method!=='GET'&&request.method!=='HEAD')return text('Method not allowed',405);
  const asset=await env.ASSETS.fetch(request);
  const headers=new Headers(asset.headers);for(const [k,v] of Object.entries(security))headers.set(k,v);
  return new Response(asset.body,{status:asset.status,statusText:asset.statusText,headers});
 }catch{return json({status:'error',message:'Test storage unavailable. Save or load was not confirmed; retry safely.'},503)}
}
export default {
 fetch:handle,
 async scheduled(_controller,env,ctx){
  ctx.waitUntil(runDailyBrief(env.DB,readSnapshot).then(()=>{}))
 }
};
