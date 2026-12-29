import {validate} from './validator.js';
export const MAX_RAW=5*1024*1024;
const CHUNK_CHARS=300000;
const encoder=new TextEncoder();
export async function sha256(raw){const h=await crypto.subtle.digest('SHA-256',encoder.encode(raw));return [...new Uint8Array(h)].map(n=>n.toString(16).padStart(2,'0')).join('')}
export function chunksOf(raw){const chunks=[];for(let i=0;i<raw.length;){let end=Math.min(i+CHUNK_CHARS,raw.length);
 if(end<raw.length && raw.charCodeAt(end-1)>=0xD800 && raw.charCodeAt(end-1)<=0xDBFF)end--;
 chunks.push(raw.slice(i,end));i=end}return chunks}
export async function head(db){const h=await db.prepare('SELECT revision,request_id,digest,chunk_count FROM millie_test_state WHERE id=1').first();
 if(!h||!Number.isSafeInteger(h.revision)||h.revision<0)throw Error('Database not initialized');
 return h
}
export async function readSnapshot(db,known=-1){
 const meta=await head(db);if(meta.revision===known)return {status:'unchanged',revision:known};
 if(meta.revision===0)return {status:'ok',revision:0,raw:null};
 // One joined statement returns a consistent revision and its parts, even during another save.
 const {results}=await db.prepare('SELECT s.revision,s.digest,s.chunk_count,c.chunk_index,c.chunk FROM millie_test_state s LEFT JOIN millie_test_chunks c ON s.revision=c.revision WHERE s.id=1 ORDER BY c.chunk_index').all();
 const h=results[0];if(!h)throw Error('Missing metadata');
 if(h.revision===0)return {status:'ok',revision:0,raw:null};
 if(results.length!==h.chunk_count||results.some((x,i)=>x.chunk_index!==i||typeof x.chunk!=='string'))throw Error('Snapshot recovery needed');
 const raw=results.map(x=>x.chunk).join('');
 if(encoder.encode(raw).byteLength>MAX_RAW||await sha256(raw)!==h.digest||!validate(JSON.parse(raw)))throw Error('Snapshot recovery needed');
 return {status:'ok',revision:h.revision,raw};
}
export async function saveSnapshot(db,{expected,raw,req}){
 if(!Number.isSafeInteger(expected)||expected<0||expected>=Number.MAX_SAFE_INTEGER||typeof req!=='string'||!/^[A-Za-z0-9_-]{1,150}$/.test(req)||typeof raw!=='string'||encoder.encode(raw).byteLength>MAX_RAW)return {status:'invalid'};
 try{const doc=JSON.parse(raw);if(doc.version!==2||!validate(doc))return {status:'invalid'}}catch{return {status:'invalid'}}
 const digest=await sha256(raw),parts=chunksOf(raw),before=await head(db);
 if(before.request_id===req)return before.digest===digest?{status:'ok',revision:before.revision}:{status:'conflict',revision:before.revision};
 if(before.revision!==expected)return {status:'conflict',revision:before.revision};
 const next=expected+1,now=new Date().toISOString();
 const match='EXISTS(SELECT 1 FROM millie_test_state WHERE id=1 AND revision=? AND request_id=? AND digest=?)';
 const sql=[db.prepare('UPDATE millie_test_state SET revision=?, request_id=?, digest=?, chunk_count=?, updated_at=? WHERE id=1 AND revision=?')
 .bind(next,req,digest,parts.length,now,expected)];
 for(const [i,part] of parts.entries())sql.push(db.prepare('INSERT OR IGNORE INTO millie_test_chunks(revision,chunk_index,chunk) SELECT ?,?,? WHERE '+match).bind(next,i,part,next,req,digest));
 // Keep current plus one previous revision for recovery; the whole batch is atomic.
 sql.push(db.prepare('DELETE FROM millie_test_chunks WHERE revision < ? AND '+match).bind(next-1,next,req,digest));
 const results=await db.batch(sql);
 if(results.some(x=>!x.success))throw Error('Atomic save unsuccessful');
 if(results[0].meta.changes===1)return {status:'ok',revision:next};
 const after=await head(db);
 if(after.request_id===req&&after.digest===digest)return {status:'ok',revision:after.revision};
 return {status:'conflict',revision:after.revision};
}
export async function latestBrief(db){const b=await db.prepare('SELECT brief_day,revision,summary_json,generated_at FROM millie_test_daily_briefs ORDER BY brief_day DESC LIMIT 1').first();
 return b?{day:b.brief_day,revision:b.revision,summary:JSON.parse(b.summary_json),generatedAt:b.generated_at}:null
}
