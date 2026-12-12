import {launch} from './run.mjs';
import {deskTest,nonce} from './fixture.mjs';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const seed=async folder=>{
 await deskTest(async d=>{await d.save({kind:'office',name:'가상 시험실'})},{folder});
 fs.mkdirSync(path.join(folder,'backup-destination'))
};
await launch(async(page,errors,root)=>{
 const click=selector=>page.locator(selector).first().click();
 const submit=()=>click('#utility [type=submit]');
 const folder=path.join(root,'backup-destination');
 await click('[data-fn=savePortable]');
 const secret=nonce();
 await page.fill('#field-password',secret);await page.fill('#field-again',nonce());
 await submit();await page.locator('#layer .alert').filter({hasText:'일치하지'}).waitFor();
 assert(!fs.readdirSync(folder).length);
 await page.fill('#field-again',secret);await submit();await page.locator('#portableProof').waitFor();
 const display=await page.locator('#layer').innerText();
 assert.match(display,/같은 드라이브/);assert(!display.includes(secret));
 const files=fs.readdirSync(folder);assert.equal(files.length,1);assert(display.includes(files[0]));
 await page.screenshot({path:'artifacts/portable.png'});
 await click('#layer [data-fn=close]');await click('#nav [data-go=data]');
 await click('#page [data-fn=savePortable]');await page.locator('#utility summary').click();
 assert((await page.locator('#utility').innerText()).includes(files[0]));
 console.log('PASS Korean folder backup via setup, confirmation mismatch guard, verification message, local volume notice and latest proof in data management')
},{demo:false,entry:'--setup',width:1280,height:768,seed});
