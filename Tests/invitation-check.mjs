import {deskTest} from './fixture.mjs';
import assert from 'node:assert/strict';
import {launch} from './run.mjs';
await deskTest(async host=>{
 await host.save({kind:'member',name:'가구열람금지',phone:'010-0000-0425'});
 await host.api('network',{op:'start',address:'127.0.0.1'});
 const network=async()=>(await host.api('status')).network;
 const ticket=async name=>(await host.api('network',{op:'invite',name,counterOnly:true,maskContacts:true})).ticket;
 const first=await ticket('시험 02'),obj=JSON.parse(first);
 const before=await host.state(),book=before.instance.slice(0,8).toUpperCase().replace(/(.{4})(.{4})/,'$1-$2');
 await deskTest(async desk=>{
  const probe=(data,code=200,confirm=true)=>desk.api('network',{op:'test-invitation',data,confirm},code);
  await probe(first,409,false);
  for(let i=0;i<3;i++){
   const p=await probe(first);
   assert(p.counterOnly&&p.maskContacts&&!p.viewOnly);assert.equal(p.name,'시험 02');
   assert.equal(p.book,book);assert.match(p.until,/^\d{4}-/);
   const response=JSON.stringify(p);
   for(const text of [obj.secret,obj.thumbprint,before.instance,'가구열람금지','010-0000-0425'])assert(!response.includes(text));
  }
  assert.deepEqual(before,await host.state());
  assert.equal((await network()).waiting,1);assert.equal((await network()).peers.length,0);
  assert(!(await desk.api('status')).network.client);
  await probe(JSON.stringify({...obj,address:'127.0.0.9'}),400);
  await probe(JSON.stringify({...obj,release:'1.0.0'}),426);
  await probe(JSON.stringify({...obj,maskContacts:false}),409);
  await probe(JSON.stringify({...obj,name:'다른 창구'}),409);
  await probe(JSON.stringify({...obj,thumbprint:'0'.repeat(64)}),503);
  assert.equal((await network()).waiting,1);
  await host.api('network',{op:'withdraw'});
  await probe(first,409);
  assert.equal((await network()).peers.length,0)
 },{lan:true});
 const second=await ticket('시험 03'),third=await ticket('시험 04');
 await launch(async page=>{
  page.setDefaultTimeout(11000);
  const test=()=>page.click('#utility [data-fn=checkInvitation]');
  const choose=async text=>page.setInputFiles('#utility [name=file]',{name:'desk.kdesk',mimeType:'application/json',buffer:Buffer.from(text)});
  await choose(second);await test();assert(!(await page.innerText('#invitationProbe')).includes(book));
  await page.check('#utility [name=approved]');await test();
  await page.locator('#invitationProbe').filter({hasText:book}).waitFor();
  assert.match(await page.innerText('#invitationProbe'),/시험 03/);assert.equal((await network()).waiting,2);
  await choose(third);assert(!(await page.isChecked('#utility [name=approved]')));assert(!(await page.innerText('#invitationProbe')).includes(book));
  await page.check('#utility [name=approved]');await test();
  await page.locator('#invitationProbe').filter({hasText:'시험 04'}).waitFor();
  assert.equal((await network()).peers.length,0);assert.equal((await network()).waiting,2);
  await page.screenshot({path:'artifacts/before-joining.png'});
  await page.click('#utility [type=submit]');await page.locator('#counterFind').waitFor();
  assert.equal((await network()).peers[0].name,'시험 04');
  assert.equal((await network()).waiting,1)
 },{demo:false,entry:'--connect',lan:true,width:1080,height:740});
 await deskTest(async d=>{
  await d.api('network',{op:'test-invitation',data:third,confirm:true},409);
  await host.api('network',{op:'stop'});
  const msg=await d.api('network',{op:'test-invitation',data:second,confirm:true},503);
  assert.match(msg.error,/내부망/);
  assert(!(await d.api('status')).network.client)
 },{lan:true});
 console.log('PASS optional invitation check exposes only assigned role, expiry and short book number. Repeated checks do not enroll, consume or read records. Swaps, role mismatch, used, withdrawn, wrong version, certificate and unavailable primary tested.')
},{lan:true});
