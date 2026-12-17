import {deskTest,upload,nonce} from './fixture.mjs';
import {launch} from './run.mjs';
import {createServer} from 'node:net';
import assert from 'node:assert/strict';

const listener=createServer();await new Promise(ok=>listener.listen(0,'127.0.0.1',ok));
const port=listener.address().port;await new Promise(ok=>listener.close(ok));assert(port>=49152);
const sql=(dharma='연습',extra='')=>`INSERT INTO sindo2(mcode,rcode,irum,birum,handphone) VALUES ('021','01','푸른연습','${dharma}','01000000011')${extra};`;
const second=",('029','01','바른연습','처음','01000000012')";
const opts={lan:true,port};
await deskTest(async({api,state,save})=>{
 const read=contents=>api('bridge/file',upload(contents,'backup_test.sql'));
 const apply=(p,code=200)=>api('bridge/apply',{ticket:p.ticket,recheck:true},code);
 await apply(await read(sql()));
 const member=(await state()).rows.find(r=>r.kind==='member');
 await api('network',{op:'start',address:'127.0.0.1'});
 const invite=await api('network',{op:'invite',name:'입금 창구'});
 await deskTest(async desk=>{
  await desk.api('network',{op:'connect',data:invite.ticket});
  const e=await desk.state();
  await desk.api('bridge/location',{id:'unknown',configured:true},403);
  await desk.api('bridge/backups?configured=1',undefined,403);
  await desk.api('bridge/folder',{},403);await desk.api('bridge/match',{},403);await desk.api('bridge/review',{},403);
  const before=await read(sql('새 불명',second));
  assert.equal(before.updated,1);assert.equal(before.added,1);
  await desk.save({kind:'request',name:'지장기도',day:e.today,link:member.id,amount:12000},{paid:4000,day:e.today});
  const out=await apply(before);
  assert.equal(out.result.rechecked,true);assert.equal(out.result.total,2);
  const current=await state();
  assert.equal(current.rows.filter(r=>r.kind==='ledger').reduce((n,r)=>n+r.amount,0),4000);
  const after=current.rows.find(r=>r.id===member.id);assert.equal(after.dharma,'새 불명');
  assert.equal(current.rows.filter(r=>r.kind==='member').length,2);
  const conflict=await read(sql('금강 불명',second));
  await save({...after,note:'해주에서 변경'});
  await apply(conflict,412);
  assert.equal((await state()).rows.find(r=>r.id===member.id).dharma,'새 불명');
  const updated=await api('bridge/review',{ticket:conflict.ticket});
  assert.notEqual(conflict.ticket,updated.ticket);assert.equal(updated.held,1);
  await apply(conflict,409);
  await api('bridge/review',{ticket:conflict.ticket},409);
  await apply(updated);
  assert.equal((await desk.state()).rows.find(r=>r.id===member.id).note,'해주에서 변경');
  console.log('PASS unrelated counter payment retained during file update, conflicting edit paused, ticket replaced and client denied import');
 },opts);
},opts);
await launch(async(page,errors,root,url)=>{
 const click=s=>page.locator(s).first().click();
 const req=async(route,data,instance='')=>{
  const res=await fetch(url.origin+'/api/'+route,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+url.hash.slice(1),'Content-Type':'application/json','X-Desk-Instance':instance},body:data?JSON.stringify(data):undefined});
  assert(res.ok);return res.json();
 };
 const file=async txt=>{
  await click('.bridgeFlow [data-fn=bridgeFile]');
  await page.locator('input[type=file]').setInputFiles({name:'backup_연습.sql',mimeType:'text/plain',buffer:Buffer.from(txt)});
  const same=page.locator('#layer [type=checkbox][required]');if(await same.count())await same.check();
  await click('#layer [type=submit]');await page.locator('#layer [name=verified]').check()
 };
 await file(sql());await click('#layer [type=submit]');await page.locator('.bridgeStatus').waitFor();
 const s=await req('state');
 await file(sql('다른 불명'));
 await req('save',{op:'save',nonce:nonce(),row:{...s.rows[0],note:'동시 변경'}},s.instance);
 await click('#layer [type=submit]');await page.locator('#recheckAlert').waitFor();
 assert.equal(await page.locator('[name=verified]').isChecked(),false);assert(await page.locator('#issuePanel').isVisible());
 assert.equal((await req('state')).rows[0].note,'동시 변경');
 await page.locator('[name=verified]').check();await click('#layer [type=submit]');
 await page.locator('#layer .modal').waitFor({state:'hidden'});
 assert.equal((await req('state')).rows[0].note,'동시 변경');
 const i=errors.findIndex(e=>e.includes('412'));if(i>=0)errors.splice(i,1);
 console.log('PASS browser redraw with held change, new review required, no duplicate upload or network query');
},{entry:'--transition',demo:false});
