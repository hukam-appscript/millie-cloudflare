import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {handle} from '../src/worker.js';
import {readSnapshot,saveSnapshot,chunksOf,latestBrief} from '../src/test-storage.js';
import {runDailyBrief,computeBrief} from '../src/test-brief.js';
// SQLite D1-compatible adapter tests actual schema and prepared SQL; no network, no production bypass.
const sqlite=new DatabaseSync(':memory:');
sqlite.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
sqlite.exec(readFileSync(new URL('../test-schema.sql',import.meta.url),'utf8'));
sqlite.prepare("UPDATE millie_state SET revision=42,request_id='PRIVATE-RECORD' WHERE id=1").run();
const db={prepare(sql){const st=sqlite.prepare(sql);let args=[];return {bind(...v){args=v;return this},async first(){return st.get(...args)??null},async all(){return {success:true,results:st.all(...args)}},async run(){return {success:true,meta:{changes:Number(st.run(...args).changes)}}}}},async batch(stmts){sqlite.exec('BEGIN');try{const results=[];for(const s of stmts)results.push(await s.run());sqlite.exec('COMMIT');return results}catch(e){sqlite.exec('ROLLBACK');throw e}}};
const cfg={DB:db,ASSETS:{fetch:async()=>new Response('millie test app',{headers:{'Content-Type':'text/html'}})}};
const origin='https://millie-test.workers.dev';
const base={version:2,currency:'INR',demo:false,name:'Tony',transactions:[],savings:[],goals:[],bills:[],budgets:{},categories:{income:['Salary','Other Income'],expense:['Food']},paymentMethods:['Cash']};
const request=(path='/api/snapshot',_token=null,options={})=>new Request(origin+path,options);
after(()=>sqlite.close());
test('public test opens without authentication; health labels test mode',async()=>{
 const asset=await handle(request('/'),cfg);assert.equal(asset.status,200);
 assert.match(asset.headers.get('cache-control'),/no-store/);
 assert.deepEqual(await (await handle(request('/api/health'),cfg)).json(),{status:'ok',storage:'D1',mode:'public-test',authenticated:false});
 assert.deepEqual(await (await handle(request('/api/snapshot'),cfg)).json(),{status:'ok',revision:0,raw:null});
 assert.equal((await handle(request('/api/login'),cfg)).status,404);
 assert.equal((await handle(request('/api/private'),cfg)).status,404);
});
test('cross-site write denied; old private revision never read or changed',async()=>{
 const bad=await handle(request('/api/snapshot',null,{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://other.example'},body:'{}'}),cfg);assert.equal(bad.status,403);
 const row=sqlite.prepare('SELECT revision,request_id FROM millie_state WHERE id=1').get();assert.equal(row.revision,42);assert.equal(row.request_id,'PRIVATE-RECORD');
});
test('clean workspace, exact save, idempotent retry, conflict, invalid backup',async()=>{
 assert.deepEqual(await readSnapshot(db,-1),{status:'ok',revision:0,raw:null});
 const raw=JSON.stringify(base),post=()=>request('/api/snapshot',null,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({expected:0,raw,req:'request-1'})});
 assert.deepEqual(await (await handle(post(),cfg)).json(),{status:'ok',revision:1});
 assert.deepEqual(await (await handle(post(),cfg)).json(),{status:'ok',revision:1});
 assert.deepEqual(await readSnapshot(db,-1),{status:'ok',revision:1,raw});
 assert.deepEqual(await readSnapshot(db,1),{status:'unchanged',revision:1});
 assert.equal((await saveSnapshot(db,{expected:0,raw,req:'stale'})).status,'conflict');
 assert.equal((await saveSnapshot(db,{expected:1,raw:'{"version":2}',req:'invalid'})).status,'invalid');
});
test('multichunk UTF-8 round trip above D1 2MB single-row limit',async()=>{
 const record={date:'2026-12-01',type:'expense',category:'Food',amount:100,description:'फूड 😊',payment:'Cash',note:'😊'.repeat(148)};
 const big={...base,transactions:Array.from({length:5400},(_,i)=>({...record,id:'t'+i}))};
 const raw=JSON.stringify(big),size=Buffer.byteLength(raw);assert.ok(size>2000000&&size<5*1024*1024);
 assert.ok(chunksOf(raw).every(x=>Buffer.byteLength(x)<2000000));
 assert.deepEqual(await saveSnapshot(db,{expected:1,raw,req:'unicode-large'}),{status:'ok',revision:2});
 const got=await readSnapshot(db,-1);assert.equal(got.raw,raw);
 const count=sqlite.prepare('SELECT count(*) n FROM millie_test_chunks WHERE revision=2').get().n;assert.ok(count>1)
});
test('daily brief accurate, then current + prior retention',async()=>{
 const s={...base,transactions:[{id:'s1',date:'2026-11-01',type:'income',category:'Salary',amount:40000,description:'Salary',payment:'Cash'},{id:'s2',date:'2026-12-01',type:'income',category:'Salary',amount:50000,description:'Salary',payment:'Cash'},{id:'e',date:'2026-12-02',type:'expense',category:'Food',amount:9000,description:'Food',payment:'Cash'}],savings:[{id:'save',date:'2026-12-04',amount:10000}],budgets:{'2026-12':{total:10000,categories:{Food:10000}}},bills:[{id:'rent',title:'Rent',category:'Food',amount:100,day:2,payment:'Cash',startMonth:'2026-01'}]};
 const b=computeBrief(s,'2026-12-28');assert.equal(b.availableMinor,31000);assert.equal(b.budgetUsedPct,90);assert.equal(b.salaryChangePct,25);assert.equal(b.overdueBills,1);assert.equal(b.upcomingBills,1);
 assert.deepEqual(await saveSnapshot(db,{expected:2,raw:JSON.stringify(s),req:'fixture-3'}),{status:'ok',revision:3});
 const brief=await runDailyBrief(db,readSnapshot,'2026-12-28');assert.equal(brief.status,'ok');assert.deepEqual((await latestBrief(db)).summary,b);
 assert.equal(sqlite.prepare('SELECT count(*) n FROM millie_test_chunks WHERE revision=1').get().n,0);
 assert.ok(sqlite.prepare('SELECT count(*) n FROM millie_test_chunks WHERE revision=2').get().n>0);
 assert.equal(sqlite.prepare('SELECT revision FROM millie_state WHERE id=1').get().revision,42);
 assert.equal(sqlite.prepare('SELECT count(*) n FROM millie_daily_briefs').get().n,0)
});
