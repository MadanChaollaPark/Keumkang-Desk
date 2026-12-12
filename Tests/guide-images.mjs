// All screenshots are disposable test data. No screenshot uses a local profile.
import {launch} from './run.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const out=path.resolve('artifacts','guide');
fs.mkdirSync(out,{recursive:true});
const shot=async(page,name,part)=>{
 await page.evaluate(()=>document.fonts.ready);
 await page.mouse.move(1,1);
 const options={path:path.join(out,name+'.png'),animations:'disabled',caret:'hide'};
 if(part)await page.locator(part).first().screenshot(options);
 else await page.screenshot({...options,fullPage:true})
};
await launch(async page=>{
 const click=s=>page.locator(s).first().click();
 assert.match(await page.locator('#bar').innerText(),/연습용/);
 await shot(page,'modern');
 await click('#bar [data-arg=classic]');await shot(page,'classic');
 await click('#bar [data-arg=modern]');
 await page.fill('#lookup','김서윤');await click('#hits button[data-fn=detail]');
 assert.match(await page.locator('#layer').innerText(),/연습로/);await shot(page,'member','.modal');
 await click('#layer [data-fn=close]');
 await click('#nav [data-go=ledger]');await click('[data-fn=finance]');
 await shot(page,'finance','#page');
 await click('#nav [data-go=plan]');await page.locator('.planning').waitFor();await shot(page,'calendar','#page');
 await click('#nav [data-go=home]');await click('.hero [data-go=counter]');
 await page.fill('#counterFind','1004');await page.locator('#counterMatches button').first().waitFor();
 assert.match(await page.locator('#counterMatches').innerText(),/최보현/);
 await shot(page,'find','.counterBox');
 await click('#counterMatches button');
 await shot(page,'tasks','.counterBox');
 await click('[data-fn=counterPay]');await click('[data-quick="30000"]');
 await click('#layer [type=submit]');await page.locator('#layer [name=confirmed]').waitFor();
 await shot(page,'approve','#layer .modal');await page.locator('[name=confirmed]').check();
 await click('#layer [type=submit]');await page.locator('.counterComplete').waitFor();
 assert.match(await page.locator('.counterComplete').innerText(),/70,000원/);
 await shot(page,'saved','.counterComplete');
 await click('.counterComplete [data-fn=counterReset]');await click('[data-fn=paperMenu]');
 await shot(page,'paper','#layer .modal');
 console.log('PASS guide images from practice book, partial payment of 30000 leaves 70000');
},{demo:true,width:1440,height:970});

const input=`INSERT INTO sindo1 (mcode,daeju) VALUES ('001','연습구름');
INSERT INTO sindo2(mcode,rcode,irum,famiry) VALUES ('001','01','연습구름','대주'),('001','02','연습하늘','자녀');
INSERT INTO youngga (mcode,rcode,num,yirum) VALUES ('001','01',3,'연습영가');
INSERT INTO haengsa(mcode,rcode,hnum,hcode,hsjsno,keum,misu,irum,s_date) VALUES ('001','01',1,'A','0101',100000,40000,'연습구름','2026-12-10');
INSERT INTO suib (num,mcode,rcode,nalja,mcd,suji,keum,del_gb) VALUES(1,'001','01','2026-12-11','연등',1,60000,1);
-- Dump completed on 2026-12-12 08:15:00
`;
await launch(async page=>{
 const click=s=>page.locator(s).first().click();
 await shot(page,'setup','.guideColumns');
 await click('#nav [data-go=bridge]');await click('[data-fn=compareSource]');
 await page.locator('.sourceCode').waitFor();
 await page.mouse.move(1,1);
 const start=await page.locator('.sourceLine:has(.sourceCode)').boundingBox(),end=await page.locator('.bridgeFlow').boundingBox();
 assert(start&&end&&end.y>start.y);
 await page.screenshot({path:path.join(out,'transition.png'),animations:'disabled',caret:'hide',
  clip:{x:start.x-5,y:start.y-5,width:start.width+10,height:end.y+end.height-start.y+10}});
 await click('[data-fn=bridgeFile]');
 await page.locator('input[type=file]').setInputFiles({name:'backup_연습.sql',mimeType:'text/plain',buffer:Buffer.from(input)});
 await click('#layer [type=submit]');
 await page.locator('.proofBox').waitFor();await page.fill('[name=proofTerm]','연습하늘');
 await click('#findProof');await page.locator('.proofHit').waitFor();
 assert.match(await page.locator('.proofBox').innerText(),/40,000원/);
 await shot(page,'compare','.proofBox');
 await click('#layer [data-fn=close]');await page.locator('#layer .modal').waitFor({state:'hidden'});
 await click('#nav [data-go=data]');await shot(page,'tools','.supportGrid');
 console.log('PASS offline migration guide using only an invented household, no import committed');
},{demo:false,entry:'--setup',width:1330,height:1060,seed:dir=>fs.writeFileSync(path.join(dir,'fixture.ini'),'[local]\nSERVER=127.0.0.1\nPORT=3306\nDB=synthetic\nUID=unused\nPWD=not-real\n')});
