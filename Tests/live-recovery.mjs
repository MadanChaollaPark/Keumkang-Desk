// A restore into an empty profile changes its book even when it keeps
// the same folder. It must invalidate old live consent and previews.
import {withMaria} from './maria-fixture.mjs';
import {deskTest,temp,nonce,upload} from './fixture.mjs';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

await withMaria(async({seed})=>{
 const folder=temp('live-recovery-'),f=path.join(folder,'fixture.ini');
 seed(folder);
 const ini=fs.readFileSync(f,'utf8').replace('[local]','[DB]');fs.writeFileSync(f,ini);
 const old=async api=>{
  const {ticket}=(await api('bridge/check',{installed:true})).offer;
  return (await api('bridge/live-open',{ticket,confirmRisk:true})).live
 };
 let data,name;
 const password=nonce(),prior=temp('live-prior-');
 await deskTest(async d=>{
  await d.save({kind:'member',name:'복원 연습용'});
  name=(await d.api('recovery',{op:'manual'})).name;
  data=await d.api('backup',{password},200,true);
 },{folder:prior});
 await deskTest(async({api,state})=>{
  const {id}=await old(api);
  const preview=await api('bridge/live-preview',{id});
  const proposal=(await api('bridge/check',{installed:true})).offer;
  const file=more=>upload(data,'prior.kdb',{password,...more});
  const info=await api('restore',file());
  assert.equal((await api('status')).bridgeOptions.live.id,id);
  await api('restore',file({confirm:'yes',fingerprint:info.fingerprint}));
  assert(!(await api('status')).bridgeOptions.live,'a confirmed restore must end live access');
  await api('bridge/apply',{ticket:preview.ticket,recheck:true},409);
  await api('bridge/live-open',{ticket:proposal.ticket,confirmRisk:true},409);
  await api('bridge/live-find',{id,mode:'name',term:'연습구름'},409);
  assert.equal((await state()).rows.length,1);
  console.log('PASS restore preview preserves consent, confirmed restore invalidates the old login, offer and review');
 },{folder});
 await deskTest(async({api,state,folder})=>{
  const rec=(await api('status')).book.id;
  assert.match(rec,/^[a-f0-9]{32}$/);
  const cfg=path.join(folder,'books',rec,'fixture.ini');
  fs.writeFileSync(cfg,ini);
  const {id}=await old(api);
  const info=await api('recover-copy',{name});
  await api('recover-copy',{name,confirm:true,fingerprint:info.fingerprint});
  assert(!(await api('status')).bridgeOptions.live);
  await api('bridge/live-preview',{id},409);assert.equal((await state()).rows.length,1);
  console.log('PASS recovery copy also terminates temporary source access');
 },{folder:prior,rescue:true});
 const blank=temp('live-swap-'),file=path.join(blank,'fixture.ini');
 fs.writeFileSync(file,ini);
 await deskTest(async({api,state})=>{
  const {id}=await old(api);
  const preview=await api('bridge/live-preview',{id});
  fs.writeFileSync(file,ini.replace('DB=kg_test','DB=different'));
  await api('bridge/apply',{ticket:preview.ticket},409);
  assert.equal((await state()).rows.length,0);
  assert(!(await api('status')).bridgeOptions.live);
  fs.writeFileSync(file,ini);
  await api('bridge/apply',{ticket:preview.ticket},409);
  await api('bridge/live-preview',{id},409);
  console.log('PASS installed book changed after preview, consent and stale selection both invalidated');
 },{folder:blank});
},{disableTls:true});
