// Two isolated desktops and two independent browsers. No office data.
import {launch} from './run.mjs';
import {withMaria} from './maria-fixture.mjs';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

await withMaria(async({seed,query,client})=>{
 function installed(folder){
  seed(folder);const ini=path.join(folder,'fixture.ini');
  fs.writeFileSync(ini,fs.readFileSync(ini,'utf8').replace('[local]','[DB]'))
 }
 await launch(async(main,errors,root,url)=>{
  main.setDefaultTimeout(18000);
  const headers={Authorization:'Bearer '+url.hash.slice(1),'Content-Type':'application/json'};
  const host=async (route,body)=>{
   const response=await fetch(url.origin+'/api/'+route,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined});
   assert.equal(response.status,200);return response.json()
  };
  headers['X-Desk-Instance']=(await host('state')).instance;
  await host('network',{op:'start',address:'127.0.0.1'});
  const {ticket}=await host('network',{op:'invite',name:'종무실 연습 02'});
  await launch(async(page)=>{
   page.setDefaultTimeout(22000);
   const click=(p,selector)=>p.locator(selector).first().click();
   await page.locator('#layer [type=file]').setInputFiles({name:'test.kdesk',mimeType:'application/json',buffer:Buffer.from(ticket)});
   await page.check('#layer [type=checkbox]');await click(page,'#layer [type=submit]');
   await page.locator('#layer .modal').waitFor({state:'hidden'});
   await click(page,'#nav [data-go=bridge]');
   await main.goto(url.href);await click(main,'[data-fn=liveStart]');await main.check('[name=risk]');await click(main,'#utility [type=submit]');
   await click(main,'#liveFind [data-fn=liveShare]');
   const share=main.locator('.livePeers input');await share.waitFor();assert(!await share.isChecked());
   await click(page,'[data-fn=liveDeskStart]');await page.locator('#liveDeskWait').getByText(/선택하세요/).waitFor();
   await click(page,'#layer [data-fn=close]');
   await main.click('#allLive');assert(await share.isChecked());
   assert(await main.locator('#ackShare input').isVisible());await main.check('#ackShare input');
   if(process.env.LIVE_SNAPSHOTS)await main.screenshot({path:path.join(process.env.LIVE_SNAPSHOTS,'share-main.png')});
   await click(main,'#utility [type=submit]');await main.locator('#layer .modal').waitFor({state:'hidden'});
   await click(page,'[data-fn=liveDeskStart]');await page.fill('#field-liveTerm','연습구름');await page.press('#field-liveTerm','Enter');
   await click(page,'.liveHits button');await page.locator('#liveOutput').getByText('4,000원').waitFor();
   assert.equal(await page.locator('[data-fn=liveShare],[data-fn=livePreview],[data-fn=liveEnd],[data-fn=bridgeConnect]').count(),0);
   query("UPDATE haengsa SET misu=1290 WHERE mcode='001';");
   await page.click('#liveReload');await page.locator('#liveOutput').getByText('1,290원').waitFor();
   const view=await page.locator('body').innerText();
   for(const key of [client.user,client.server,client.database,client.password,'010-0000-0101','연습동 1'])assert(!view.includes(key));
   if(process.env.LIVE_SNAPSHOTS)await page.screenshot({path:path.join(process.env.LIVE_SNAPSHOTS,'share-desk.png')});
   await click(main,'[data-fn=liveShare]');await main.click('#noLive');assert(await main.locator('#ackShare').isHidden());
   await click(main,'#utility [type=submit]');await main.locator('#layer .modal').waitFor({state:'hidden'});
   await page.locator('#liveFind').waitFor({state:'hidden',timeout:20000});
   assert(!(await page.locator('body').innerText()).includes('연습구름'));
   assert.equal((await host('state')).rows.length,0);assert.equal((await host('status')).bridgeOptions.live.desks.length,0);
   console.log('PASS admin and paired desk browsers over loopback TLS, opt-in, fresh balance, no credentials or imports, withdrawal dismisses visible card');
  },{lan:true,entry:'--connect',demo:false,width:1220,height:785});
 },{lan:true,entry:'--transition',demo:false,width:1220,height:785,seed:installed})
},{disableTls:true});
