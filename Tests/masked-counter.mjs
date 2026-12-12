import assert from 'node:assert/strict';
import {deskTest,temp,upload} from './fixture.mjs';
import {launch} from './run.mjs';
const main={folder:temp('mask-primary-'),lan:true},client={folder:temp('mask-desk-'),lan:true};
const unique='확인용민감필드',phone='010-0000-7823',mail='verify@example.invalid';
const source=`INSERT INTO sindo1(mcode,daeju,juso,zcode) VALUES ('001','검증신도','${unique} 주소','99782');
INSERT INTO sindo2(mcode,rcode,irum,birum,handphone,yy,mm,dd,pm,bigo) VALUES
 ('001','01','검증신도','검증불명','${phone}',1970,2,11,'양','${unique}');
INSERT INTO youngga(mcode,rcode,num,yirum,ibil) VALUES ('001','01',1,'검증영가','20050102');
INSERT INTO haengsa(mcode,rcode,hnum,hcode,hsjsno,keum,misu,irum,s_date,gido) VALUES
 ('001','01','02','120','09',11000,4000,'검증신도','2026-12-02','${unique} 축원');`;
const inspect=s=>{
 for(const v of [unique,phone,mail,'1970-02-11','2005-01-02','010-0000-','02-000-'])
  assert(!JSON.stringify(s).includes(v),'sensitive contact sent to limited seat');
 for(const r of s.rows){
  for(const key of ['email','note','intention','address','zip','allowText','groups','annual','since','birthTime','reviewedBy','voidReason','external'])
   assert(!(key in r),key);
  if(['member','spirit'].includes(r.kind))assert(!r.day&&!r.calendar);
  assert(!['memo','receipt'].includes(r.kind))
 }
};
await deskTest(async host=>{
 const {api,state,save,command}=host;
 const p=await api('bridge/file',upload(source,'test.sql'));
 await api('bridge/apply',{ticket:p.ticket});
 const initial=await state(),old=initial.rows.find(r=>r.category==='이전 행사'),donor=initial.rows.find(r=>r.kind==='member');
 await save({...donor,land:'02-000-8132',groups:unique,email:mail,allowText:true});
 await save({kind:'memo',name:unique,link:donor.id,note:unique,day:initial.today});
 const {id}=await command('carry',{id:old.id,rev:old.rev,amount:11000,due:4000});
 await api('network',{op:'start',address:'127.0.0.1'});
 for(const op of ['invite','batch']){
  for(const viewOnly of [true,false])await api('network',{op,name:'잘못된 권한',viewOnly,maskContacts:true},400)
 }
 const ticket=JSON.parse((await api('network',{op:'invite',name:'연습가림',counterOnly:true,maskContacts:true})).ticket);
 assert(ticket.maskContacts&&ticket.counterOnly);
 await deskTest(async d=>{
  await d.api('network',{op:'connect',data:JSON.stringify({...ticket,maskContacts:false,counterOnly:false})});
  const a=await d.state();inspect(a);
  assert((await d.api('status')).network.maskContacts);
  assert((await api('status')).network.peers[0].maskContacts);
  const person=a.rows.find(r=>r.id===donor.id),request=a.rows.find(r=>r.id===id);
  assert.equal(person.phone,'•••• 7823');assert.equal(person.land,'•••• 8132');
  assert.equal(person.name,'검증신도');assert.equal(person.dharma,'검증불명');
  let page=await d.api('state?limit=1&maskContacts=false');
  const seen=new Set();
  while(true){
   inspect(page);page.rows.forEach(r=>seen.add(r.id));if(!page.more)break;
   page=await d.api(`state?limit=1&since=${page.version}&instance=${page.instance}`)
  }
  assert.equal(seen.size,a.rows.length);
  await d.save({...person,name:'허용 안 됨'},{},403);
  await d.command('counter',{mode:'pay',day:a.today,id:person.id,rev:person.rev,requestId:id,requestRev:request.rev,due:4000,amount:1000,method:'현금',note:unique});
  const fresh=await d.save({kind:'member',name:'추가연습',phone:'010-0000-8812',address:unique,note:unique});
  const after=await state();assert.equal(after.rows.find(r=>r.id===fresh.id).address,unique);
  assert.equal(after.rows.find(r=>r.id===person.id).email,mail);
  const delta=await d.api(`state?since=${a.version}&instance=${a.instance}`);inspect(delta);
  assert.equal(delta.rows.length,2);assert.equal(delta.rows.find(x=>x.kind==='ledger').amount,1000);
  const log=await state(),later=log.rows.find(r=>r.id===fresh.id);
  await save(later,{op:'void',reason:unique});
  const deleted=await d.api(`state?since=${log.version}&instance=${log.instance}&limit=1`);
  inspect(deleted);assert(deleted.rows[0].deleted);assert(!deleted.rows[0].name)
 },client)
},main);
await deskTest(async host=>{
 await deskTest(async d=>{
  inspect(await d.state());assert((await d.api('status')).network.maskContacts);
  await d.api('network',{op:'move',address:'127.0.0.1'});
  inspect(await d.state());
  const ticket=(await host.api('network',{op:'invite',name:'일반연습',counterOnly:true})).ticket;
  await deskTest(async other=>{
   await other.api('network',{op:'connect',data:ticket});
   const rows=(await other.state()).rows;
   const member=rows.find(r=>r.kind==='member');
   assert.equal(member.phone,phone);assert.equal(member.email,mail);
   assert(!rows.some(r=>r.kind==='memo'))
  },{lan:true})
 },client);
 const bytes=Buffer.from(await host.api('network',{op:'batch',name:'가림',start:3,count:2,maskContacts:true,counterOnly:true},200,true));
 assert.equal(bytes.readUInt16LE(8),0);
 const i=30+bytes.readUInt16LE(26)+bytes.readUInt16LE(28),ticket=bytes.subarray(i,i+bytes.readUInt32LE(18));
 assert(JSON.parse(ticket).maskContacts);
 await launch(async (page,errors)=>{
  page.setDefaultTimeout(14000);
  await page.locator('#layer input[type=file]').setInputFiles({name:'desk.kdesk',buffer:ticket,mimeType:'application/json'});
  await page.check('#layer [type=checkbox]');await page.click('#layer [type=submit]');
  await page.locator('#counterFind').fill('7823');await page.click('#counterMatches button');
  assert.match(await page.locator('.counterTop').innerText(),/연락처 가림/);
  assert.match(await page.locator('.counterDue').innerText(),/3,000원/);
  await page.click('.counterName [data-fn=detail]');
  const text=await page.locator('#layer').innerText();assert.match(text,/7823/);assert(!text.includes(unique)&&!text.includes(phone));
  await page.click('#layer footer [data-fn=close]');
  await page.click('#nav [data-go=network]');assert.match(await page.locator('#page').innerText(),/연락처 가림/);
  const peers=(await host.api('status')).network.peers;
  const actual=peers.find(p=>p.name===JSON.parse(ticket).name);
  assert(actual.maskContacts&&actual.counterOnly);
  assert.deepEqual(errors,[]);
  const forbidden=page.waitForResponse(res=>new URL(res.url()).pathname==='/api/state'&&res.status()===403);
  await host.api('network',{op:'revoke',id:actual.id});
  await page.click('[data-fn=refresh]');await forbidden;
  await page.waitForFunction(()=>!S.connected&&S.revoked&&db.size===0);
  assert.match(await page.locator('#page').innerText(),/연결이 해제되었습니다/);
  assert(!((await page.locator('body').innerText()).includes('검증신도')));
  if(errors.length===1&&errors[0].includes('403 (Forbidden)'))errors.shift();
 },{demo:false,entry:'--connect',lan:true,width:1270,height:800})
},main);
console.log('PASS contact reduction before transmission, both state routes and paging, restricted writes, proof and normal access, restart, invitation batch, name and last-four lookup, outstanding amount, revocation.');
