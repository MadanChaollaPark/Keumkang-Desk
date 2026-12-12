import {launchDesk,nonce,temp} from './fixture.mjs';
import {launch} from './run.mjs';
import {createServer} from 'node:net';
import assert from 'node:assert/strict';
const socket=createServer();
await new Promise(ok=>socket.listen(0,'127.0.0.1',ok));const port=socket.address().port;
await new Promise(ok=>socket.close(ok));assert(port>=49152);
const options={lan:true,port},office={...options,folder:temp('role-office-')},client={...options,folder:temp('role-counter-')};
let host=await launchDesk(office),desk;
try{
 const manage=(action,code=200,binary=false)=>host.api('network',action,code,binary);
 await manage({op:'start',address:'127.0.0.1'});
 await manage({op:'invite',name:'테스트',counterOnly:true,viewOnly:true},400);
 await manage({op:'batch',name:'테스트',counterOnly:true,viewOnly:true},400);
 const make=async name=>JSON.parse((await manage({op:'invite',counterOnly:true,name})).ticket);
 const ticket=await make('간편 02');
 assert(ticket.counterOnly);assert(!ticket.viewOnly);
 // The role comes from the primary, regardless of the displayed invitation metadata.
 desk=await launchDesk(client);
 await desk.api('network',{op:'connect',data:JSON.stringify({...ticket,counterOnly:false})});
 const s=await desk.state(),day=s.today;
 const role=(await desk.api('status')).network;assert.equal(role.counterOnly,true);
 assert.equal((await host.api('status')).network.peers[0].counterOnly,true);
 const enrol=await desk.save({kind:'member',name:'모의신도'});
 const row=(await desk.state()).rows.find(x=>x.id===enrol.id);
 await desk.save({...row,name:'수정불가'},{},403);
 await desk.api('save',{op:'void',row,nonce:nonce(),reason:'취소 테스트'},403);
 await desk.save({kind:'event',name:'금지',day,amount:10000},{},403);
 await desk.save({kind:'ledger',name:'금지',day,amount:10000,flow:'out'},{},403);
 await desk.command('subscribe',{id:row.id},403);
 await desk.command('household',{id:row.id},403);
 await desk.command('memorial',{},403);
 await desk.command('carry',{},403);
 const cmd={mode:'join',day,id:row.id,rev:row.rev,category:'기도',name:'입력 예시',method:'현금',paid:30000,amount:45000,nonce:nonce()};
 const saved=await desk.command('counter',cmd);
 assert.equal((await desk.command('lookupCounter',{nonce:cmd.nonce})).received,30000);
 assert.equal((await host.state()).rows.length,3);
 await desk.stop();await host.stop();host=await launchDesk(office);desk=await launchDesk(client);
 assert.equal((await desk.api('status')).network.counterOnly,true);
 await desk.save({...row,note:'변경 불가'},{},403);
 const request=(await desk.state()).rows.find(x=>x.id===saved.id);
 await desk.command('counter',{mode:'pay',id:row.id,rev:row.rev,requestId:request.id,requestRev:request.rev,due:15000,day,method:'현금',amount:15000});
 assert.equal((await host.state()).rows.filter(x=>x.kind==='ledger').reduce((n,x)=>n+x.amount,0),45000);
 console.log('PASS primary enforces optional counter-only role through profile restart, permits signup, registrations, payments and receipt checks, denies edits, voids and other writes');
 const batch=await manage({op:'batch',name:'간편 창구',counterOnly:true,count:2,start:3},200,true);
 assert(Buffer.from(batch).includes(Buffer.from('Haeju-03.kdesk')));
 const third=await make('간편 05');
 await launch(async page=>{
  await page.locator('#layer [type=file]').setInputFiles({name:'test.kdesk',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(third))});
  await page.check('#layer [type=checkbox]');await page.click('#layer [type=submit]');
  await page.locator('#counterFind').waitFor({timeout:11000});
  assert.match(await page.locator('.counterTop').innerText(),/수정과 취소/);
  await page.screenshot({path:'artifacts/role-counter.png'});
  await page.click('[data-fn=counterSignup]');await page.fill('#field-name','창구직원연습');await page.click('#layer [type=submit]');
  await page.locator('.counterName').filter({hasText:'창구직원연습'}).waitFor();
  await page.click('[data-fn=counterGift]');await page.click('[data-quick="10000"]');
  await page.click('#layer [type=submit]');await page.check('[name=confirmed]');await page.click('#layer [type=submit]');
  await page.locator('.counterComplete').waitFor();
  await page.locator('#nav [data-go=member]').click();
  assert.equal(await page.locator('[data-fn=edit]:visible,[data-fn=void]:visible,[data-fn=new]:visible').count(),0);
  await page.locator('#nav [data-go=network]').click();
  assert.match(await page.locator('#page').innerText(),/간편 접수 입력/);
  console.log('PASS invitation opens directly in Korean counter, new person and gift saved, roster changes hidden, assigned role visible');
 },{...options,demo:false,entry:'--connect',width:1320,height:855});
}finally{
 if(desk)await desk.stop().catch(()=>{});
 await host.stop().catch(()=>{})
}
