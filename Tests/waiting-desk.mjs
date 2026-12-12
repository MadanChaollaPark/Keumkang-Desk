import {launch} from './run.mjs';
import {deskTest,nonce,temp,upload} from './fixture.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const file=root=>path.join(root,'kit-input','Haeju-Join.kdesk');
const seed=folder=>{fs.mkdirSync(path.dirname(file(folder)));fs.writeFileSync(file(folder),'{}')};
const dir=temp('bad-kit-');
seed(dir);
await deskTest(async d=>{
 assert((await d.api('status')).seat.invalid);
 fs.unlinkSync(file(dir));
 assert((await d.api('status')).seat.invalid);
 await d.api('import',upload('이름\n테스트','test.csv'),409);
 await d.save({kind:'ledger',day:(await d.state()).today,amount:15000,method:'현금',name:'새 장부에 들어갈 위험',flow:'in'},{},409);
 await d.api('counter-watch',{op:'begin',nonce:nonce()},409);
 assert.equal((await d.state()).rows.length,0);
 await d.api('network',{op:'use-local',confirm:true});
 assert(!(await d.api('status')).seat);
 const manual=await d.save({kind:'member',name:'직접 선택'});
 assert(manual.id)
},{folder:dir,lan:true});
// A non-empty office must not be put into the pre-enrolment screen by an adjacent file.
fs.writeFileSync(file(dir),'{}');
await deskTest(async d=>{
 assert(!(await d.api('status')).seat);assert.equal((await d.state()).rows[0].name,'직접 선택');
 await d.api('network',{op:'use-local',confirm:true},409)
},{folder:dir,lan:true});
await launch(async(page,errors,root,url)=>{
 const click=s=>page.locator(s).first().click();
 const active=page.locator('.waitingCard');
 await active.waitFor();assert.match(await active.innerText(),/담당자에게 새 파일/);
 assert(!await page.locator('#rail').isVisible());assert.equal(await page.locator('#lookup').count(),0);
 await page.setViewportSize({width:480,height:780});
 assert(await active.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
 await click('.waitingCard [data-fn=connect]');await page.keyboard.press('Escape');await active.waitFor();
 await click('.waitingCard summary');await click('[data-fn=chooseLocalDesk]');
 await click('#utility [type=submit]');assert(await page.locator('#layer [name=standalone]').isVisible());
 await page.check('#layer [name=standalone]');await click('#utility [type=submit]');
 await page.locator('.hero [data-go=counter]').waitFor({timeout:9000});
 assert.equal(await page.locator('.waitingCard').count(),0);
 await click('.hero [data-go=counter]');await page.locator('#counterFind').waitFor();
 const status=await (await fetch(url.origin+'/api/status',{headers:{Authorization:'Bearer '+url.hash.slice(1)}})).json();
 assert(status.admin&&!status.seat);assert(fs.existsSync(file(root)))
},{demo:false,seed,lan:true,width:1000,height:760});
console.log('PASS pending seat survives damaged and removed invitation within session. Explicit standalone choice, small-screen entry, no change to previous offices or invitation files.')
