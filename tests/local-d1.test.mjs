import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {readSnapshot,saveSnapshot} from '../src/test-storage.js';
import {runDailyBrief} from '../src/test-brief.js';
test('Cloudflare local D1 emulator: schema, actual D1 batch, reads, daily summary',async()=>{
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'export default {fetch(){return new Response("OK")}}',compatibilityDate:'2026-12-28',d1Databases:{DB:'local-millie-test'}}));
 try{
  const db=await mf.getD1Database('DB');
  const sql=readFileSync(new URL('../test-schema.sql',import.meta.url),'utf8').replace(/^--.*$/gm,'').split(';').map(s=>s.trim()).filter(Boolean);
  for(const q of sql)await db.prepare(q).run();
  const fixture={version:2,currency:'INR',demo:false,name:'Tony',transactions:[],savings:[],goals:[],bills:[],budgets:{},categories:{income:['Salary'],expense:['Food']},paymentMethods:['Cash']},raw=JSON.stringify(fixture);
  const result=await saveSnapshot(db,{expected:0,raw,req:'miniflare-1'});assert.deepEqual(result,{status:'ok',revision:1});
  assert.equal((await readSnapshot(db,-1)).raw,raw);
  assert.equal((await runDailyBrief(db,readSnapshot,'2026-12-29')).status,'ok');
  assert.equal((await db.prepare('SELECT revision FROM millie_test_daily_briefs').first()).revision,1);
 }finally{await mf.dispose()}
});
