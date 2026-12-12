// A dirty form should survive an actual primary outage, but must close if the
// primary withdraws this desk's registration. No interaction or refresh needed.
import assert from 'node:assert/strict';
import {launchDesk,temp} from './fixture.mjs';
import {launch} from './run.mjs';
const opts={lan:true,folder:temp('active-host-')};
let host=await launchDesk(opts);
try{
 await host.save({kind:'member',name:'해제시험자',phone:'010-0000-7423'});
 await host.api('network',{op:'start',address:'127.0.0.1'});
 const {ticket}=await host.api('network',{op:'invite',name:'연습창구',counterOnly:true,maskContacts:true});
 await launch(async(p,errors,folder,url)=>{
  p.setDefaultTimeout(25000);
  const pair=(page,status)=>page.waitForResponse(response=>
   new URL(response.url()).pathname==='/api/pairing'&&response.status()===status,{timeout:27000});
  await p.locator('#layer [type=file]').setInputFiles({name:'test.kdesk',mimeType:'application/json',buffer:Buffer.from(ticket)});
  await p.check('#layer [type=checkbox]');await p.click('#layer [type=submit]');
  await p.fill('#counterFind','7423');await p.click('#counterMatches button');
  await p.click('[data-fn=counterGift]');await p.fill('#field-amount','9230');
  await p.waitForFunction(()=>S.dirty);assert.deepEqual(errors,[]);
  const offline=pair(p,503);
  await host.stop();await offline;
  assert.equal(await p.inputValue('#field-amount'),'9230');assert(await p.evaluate(()=>S.dirty&&db.size===1&&!S.revoked));
  host=await launchDesk(opts);
  await pair(p,200);
  assert.equal(await p.inputValue('#field-amount'),'9230');
  const next=await p.context().newPage();
  await next.goto(url.origin+'/?open=counter'+url.hash);
  await next.fill('#counterFind','7423');await next.locator('#counterMatches button').first().waitFor();
  const peer=(await host.api('status')).network.peers[0];assert(peer.maskContacts);
  const failure=Promise.any([pair(p,403),pair(next,403)]);
  await host.api('network',{op:'revoke',id:peer.id});
  await failure;
  for(const page of [p,next]){
   await page.waitForFunction(()=>S.revoked&&db.size===0&&rows('member').length===0&&!S.dirty&&!S.connected);
   assert.equal(await page.locator('#layer > *').count(),0);
   const body=await page.locator('body').innerText();
   assert.match(body,/연결이 해제되었습니다/);assert(!body.includes('해제시험자')&&!body.includes('7423'))
  }
  assert(!(await host.state()).rows.some(x=>x.kind==='ledger'));
  assert(errors.every(e=>e.includes('503 (Service Unavailable)')||e.includes('403 (Forbidden)')),JSON.stringify(errors));
  errors.splice(0);
  await next.close();
  console.log('PASS temporary outage preserves unsaved entry. Revocation clears the dirty form, contacts, search and second tab while focused without a manual refresh. No payment posted.')
 },{lan:true,entry:'--connect',demo:false,width:1200,height:790})
}finally{await host.stop()}
