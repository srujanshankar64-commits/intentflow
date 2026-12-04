import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createClient} from '@supabase/supabase-js';
const qa=JSON.parse(readFileSync('.artifacts/qa.json','utf8'));
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
const login=await db.auth.signInWithPassword({email:qa.email,password:qa.password});
if(login.error)throw Error(login.error.message);
const token=login.data.session.access_token;
let count=0;
const baseUrl = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:3001';
async function api(path,method='GET',body,status=200){
 const r=await fetch(`${baseUrl}/api/v1/`+path,{method,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 const data=r.status===204?null:await r.json();assert.equal(r.status,status,JSON.stringify(data));count++;return data;
}
const original=await api('search?prefix=cam&limit=2');assert.equal(original.totalMatches,7);
for(const query of ['shoes under ₹2,000','affordable headphones','Find something suitable for travelling.']){
 const r=await api('ai/intent','POST',{query});assert.equal(r.interpretation,'local-rules');assert.ok(r.results.length);assert.ok(r.results.every(e=>r.intent.maxPriceInr==null||e.priceInr<=r.intent.maxPriceInr));
}
const before=await api('discover?prefix=cam&personal=true');
const selected=before.results.at(-1).id;
for(let i=0;i<5;i++)await api('events','POST',{prefix:'cam',consent:true,entryId:selected},201);
const after=await api('discover?prefix=cam&personal=true');assert.notEqual(before.results[0].id,after.results[0].id);assert.equal(after.totalMatches,before.totalMatches);
const uniqueTerm=`trainers-${Date.now().toString(36)}`;
const suggestion=(await api('synonyms','POST',{term:uniqueTerm,synonym:'shoes',category:'shopping'},201)).suggestions[0];
assert.equal((await api(`discover?prefix=${uniqueTerm}&personal=true`)).totalMatches,0);
await api(`synonyms/${suggestion.id}`,'PATCH',{status:'approved'});
assert.equal((await api(`discover?prefix=${uniqueTerm}&personal=true`)).results[0].text,'Running shoes');
assert.equal((await api(`discover?prefix=${uniqueTerm}&personal=true&category=music`)).totalMatches,0);
await api(`synonyms/${suggestion.id}`,'PATCH',{status:'pending'});
assert.equal((await api(`discover?prefix=${uniqueTerm}&personal=true`)).totalMatches,0);
await api(`synonyms/${suggestion.id}`,'PATCH',{proposed_synonym:'headphones'});
await api(`synonyms/${suggestion.id}`,'PATCH',{status:'rejected'});
assert.ok((await api('discover?prefix=headphons')).corrections.includes('headphones'));
const clientId=crypto.randomUUID();const payload={clientId,category:'shopping',sourcePlatform:'amazon',destinationPlatform:'flipkart',term:'QA camera',retentionDays:7};
const memory=(await api('memories','POST',payload,201)).memory;
assert.equal((await api('memories','POST',payload)).memory.id,memory.id);
assert.equal((await api('memories?category=shopping&destinationPlatform=flipkart&enabled=true&prefix=QA')).total,1);
assert.equal((await api('memories?category=music&destinationPlatform=spotify')).total,0);
await api('memories?category=food&destinationPlatform=spotify','GET',undefined,400);
const updated=(await api(`memories/${memory.id}`,'PATCH',{enabled:false,expectedUpdatedAt:memory.updated_at})).memory;
await api(`memories/${memory.id}`,'PATCH',{enabled:true,expectedUpdatedAt:memory.updated_at},409);
assert.equal(updated.enabled,false);
await api(`memories/${memory.id}`,'DELETE',undefined,204);
assert.equal((await api('memories?prefix=QA')).total,0);
const aggregate=await db.rpc('intentflow_analytics');assert.equal(aggregate.error,null);assert.ok(aggregate.data.some(e=>e.event_type==='selection'&&Number(e.events)>=5));
await db.auth.signOut();
writeFileSync('.artifacts/prompt2-http.json',JSON.stringify({checks:count,passed:true,geminiLive:false},null,2));
console.log(`${count} Prompt 2 authenticated HTTP checks passed; real selection analytics confirmed.`);
