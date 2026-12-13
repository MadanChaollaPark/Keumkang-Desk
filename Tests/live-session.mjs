import {withMaria} from './maria-fixture.mjs';
import {temp,deskTest} from './fixture.mjs';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const install=seed=>{
 const folder=temp('live-desk-');seed(folder);
 const file=path.join(folder,'fixture.ini');
 const ini=fs.readFileSync(file,'utf8').replace('[local]','[DB]');fs.writeFileSync(file,ini);
 return {folder,file,ini};
};
await withMaria(async({seed,query,client})=>{
 const {folder,file,ini}=install(seed);
 const first=query('SELECT * FROM sindo2 ORDER BY rcode');
 let previous;
 await deskTest(async({api,state})=>{
  const original=await state(),secure={installed:true};
  const offer=async(data=secure)=>(await api('bridge/check',data)).offer;
  const request=async(o,confirmRisk=true,status=200)=>api('bridge/live-open',{ticket:o.ticket,confirmRisk},status);
  assert(!(await offer(client)));assert(!(await offer({...secure,server:'127.0.0.1'})));
  assert(!(await offer({...secure,pin:'F'.repeat(64)})));
  await api('bridge/preview',{...secure,allowInstalledLegacy:true},503);
  await api('bridge/live-preview',{id:'invented'},409);
  const stale=await offer(),o=await offer({...secure,scope:'people'});
  assert(o.legacy);assert.equal(o.scope,'people');await request(stale,true,409);
  await request(o,false,409);assert(!(await api('status')).bridgeOptions.live);
  fs.writeFileSync(file,ini.replace('DB=kg_test','DB=wrong'));
  const refusal=await request(o);assert(!refusal.live);assert.match(refusal.check.message,/대상/);
  fs.writeFileSync(file,ini);await request(o,true,409);
  const selected=await offer(),session=await request(selected);
  await request(selected,true,409);
  const {id}=session.live;assert(session.check.ready&&session.live.legacy&&session.live.consistent);
  assert.equal(session.live.scope,'all');assert.equal(session.live.code,selected.code);
  const opts=(await api('status')).bridgeOptions;
  assert.deepEqual(opts.live,session.live);assert(!opts.saved&&!opts.minutes);
  for(const x of [client.password,client.user,client.database,client.server,'연습구름','연습동',selected.ticket])assert(!JSON.stringify([session,opts]).includes(x));
  const preview=async()=>api('bridge/live-preview',{id});
  fs.writeFileSync(file,ini.replace('UID=kg_reader','UID=changed'));
  await api('bridge/live-preview',{id},409);
  fs.writeFileSync(file,ini);
  const p=await preview();
  assert(p.sessionRead&&p.legacyTransport&&p.total===6);
  assert.deepEqual((await state()).rows,original.rows);
  for(const options of [{remember:true},{minutes:5},{minutes:5,remember:true}])await api('bridge/apply',{ticket:p.ticket,...options},409);
  await api('bridge/apply',{ticket:p.ticket});
  assert.equal(query('SELECT * FROM sindo2 ORDER BY rcode'),first);
  assert.equal((await state()).rows.length,6);
  assert(!fs.existsSync(path.join(folder,'source.dpapi')));
  query("UPDATE sindo2 SET birum='새법명' WHERE rcode='02'");
  const p2=await preview();assert.equal(p2.updated,1);assert.equal(p2.same,5);
  assert(!(await state()).rows.some(x=>x.dharma==='새법명'));
  await api('bridge/apply',{ticket:p2.ticket});
  assert((await state()).rows.some(x=>x.dharma==='새법명'));
  const p3=await preview();
  await api('bridge/live-close',{id:'wrong'},409);
  await api('bridge/live-close',{id});assert(!(await api('status')).bridgeOptions.live);
  await api('bridge/apply',{ticket:p3.ticket},409);
  await api('bridge/live-preview',{id},409);
  const next=await request(await offer({...secure,scope:'people'}));
  previous=next.live.id;
  const small=await api('bridge/live-preview',{id:previous,scope:'all'});
  assert.equal(small.scope,'people');assert.equal(small.total,3);assert(!small.counts.suib);
  console.log('PASS one-use consent, no manual downgrade, identity, changed settings, forced scope, no auto-save, fresh review, disconnect');
 },{folder});
 await deskTest(async({api,state})=>{
  const options=(await api('status')).bridgeOptions;
  assert(!options.live&&!options.saved&&!options.minutes);
  await api('bridge/live-preview',{id:previous},409);assert.equal((await state()).rows.length,6);
  const {ticket}=(await api('bridge/check',{installed:true})).offer;
  const {live}=await api('bridge/live-open',{ticket,confirmRisk:true});
  const local=await api('bridge/preview',{installed:true,localPlain:true});
  await api('bridge/apply',{ticket:local.ticket,remember:true});
  assert(!(await api('status')).bridgeOptions.live);await api('bridge/live-preview',{id:live.id},409);
  assert(!(await api('bridge/check',{installed:true})).offer);
  assert((await api('bridge/status')).saved);
  console.log('PASS no restart grant and no downgrade of a previously saved connection');
 },{folder});
 await deskTest(async({api})=>{
  await api('bridge/live-open',{ticket:'ignored'},403);
 },{demo:true});
},{disableTls:true});
await withMaria(async({seed,pin})=>{
 const {folder}=install(seed);
 await deskTest(async({api})=>{
  for(const selected of [undefined,'A'.repeat(64)]){
   const check=await api('bridge/check',{installed:true,pin:selected});
   assert(!check.ready&&!check.offer);
  }
  const check=await api('bridge/check',{installed:true,pin});
  assert(check.ready&&!check.offer.legacy);
  const {live}=await api('bridge/live-open',{ticket:check.offer.ticket});
  assert(!live.legacy);assert(!JSON.stringify(live).includes(pin));
  const p=await api('bridge/live-preview',{id:live.id});
  assert(p.sessionRead&&!p.legacyTransport&&p.total===6);
  console.log('PASS trusted fingerprint on installed connection, no fallback on bad or missing pin');
 },{folder});
},{tls:true});
