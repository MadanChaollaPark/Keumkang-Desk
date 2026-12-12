import {launch} from './run.mjs';
import {deskTest,upload} from './fixture.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
await launch(async(page,errors,root,url)=>{
 const open=()=>page.locator('#page [data-fn=checkOffice]').click();
 await open();
 const check=page.locator('#openingRows');
 await check.waitFor();
 const title=page.locator('.openingHead');
 assert.match(await title.innerText(),/해주 장부 [A-F0-9]{4}-[A-F0-9]{4}/);
 assert.match(await check.innerText(),/창구 목표 19대/);
 const transition=check.locator('.openingRow').filter({hasText:'금강 전환'});
 assert.match(await transition.innerText(),/확인 필요/);
 assert.match(await transition.innerText(),/범위 제외 11/);
 assert.match(await transition.innerText(),/표 미확인 2/);
 assert.match(await transition.innerText(),/신도/);
 await page.screenshot({path:'artifacts/before-open.png'});
 await page.selectOption('#openingSeats','1');
 assert.match(await check.innerText(),/창구 목표 0대/);
 const download=page.waitForEvent('download');await page.click('#saveChecks');
 const file=await download,text=fs.readFileSync(await file.path(),'utf8');
 for(const word of ['연습 비공개 사찰','연습 거래처','원본확인용가구','670000','070-000-1599',url.hash.slice(1),root,'127.0.0.1'])assert(!text.includes(word));
 assert.match(text,/확인 필요/);assert.match(text,/별도 장치/);
 await page.click('#layer [data-fn=checkOffice]');await check.waitFor();
 assert.equal(await page.inputValue('#openingSeats'),'1');
 await page.setViewportSize({width:450,height:820});await page.waitForTimeout(120);
 assert(await page.locator('#layer .modalBody').evaluate(e=>e.scrollWidth<=e.clientWidth+2));
 await page.locator('#openingRows [data-go=network]').first().click();
 await page.locator('#page').getByText('PC 연결',{exact:true}).first().waitFor();
 assert.match(await page.locator('#page').innerText(),/해주 장부/);
 console.log('PASS 20-desk and one-PC pre-opening review, version and shared book number, privacy-minimized checklist, narrow screen and network route')
},{demo:false,entry:'--setup',width:1366,height:850,seed:folder=>deskTest(async d=>{
 await d.save({kind:'office',name:'연습 비공개 사찰',phone:'070-000-1599'});
 await d.save({kind:'ledger',name:'연습 거래처',amount:670000,day:(await d.state()).today,flow:'in'});
 const sql=`INSERT INTO sindo1(mcode,daeju) VALUES ('001','원본확인용가구');
 INSERT INTO sindo2(mcode,rcode,irum,famiry) VALUES ('001','01','원본확인용가구','본인');
 -- Dump completed on ${(await d.state()).today} 00:00:01
`;
 const preview=await d.api('bridge/file',upload(sql,'backup.sql',{scope:'people'}));
 await d.api('bridge/apply',{ticket:preview.ticket,checkedDate:true});
 const source=(await d.api('office-check',{})).source;assert(!source.undated);assert.equal(source.sourceIssues,0)
},{folder})});
