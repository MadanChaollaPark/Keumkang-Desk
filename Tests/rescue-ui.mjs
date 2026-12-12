import {launch} from './run.mjs';
import {deskTest} from './fixture.mjs';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
const seed=async folder=>{
 await deskTest(async d=>{
  await d.save({kind:'office',name:'연습 전용 사찰'});
  await d.save({kind:'ledger',amount:31000,day:(await d.state()).today,flow:'in',name:'가상 수입'});
  await d.api('recovery',{op:'manual'})
 },{folder});
 fs.unlinkSync(path.join(folder,'desk.sqlite3'))
};
await launch(async(page,errors,root)=>{
 const click=name=>page.locator('#layer [data-fn='+name+']').first().click();
 const submit=()=>page.locator('#utility [type=submit]').click();
 await click('rescueList');await page.locator('#field-name').waitFor();await submit();
 await page.locator('#window-title').filter({hasText:'사본 복원 전 확인'}).waitFor();
 const text=await page.locator('#layer').innerText();
 assert.match(text,/연습 전용 사찰/);assert.match(text,/31,000원/);assert.match(text,/이후의 접수/);
 await submit();
 assert(await page.locator('#utility input[type=checkbox]').isVisible());
 await page.screenshot({path:'artifacts/rescue.png'});
 await page.locator('#utility input[type=checkbox]').check();await submit();
 await page.locator('#window-title').filter({hasText:'새 장부에 복원했습니다'}).waitFor();
 await click('close');
 await page.click('#nav [data-go=ledger]');
 await page.locator('#page').getByText('가상 수입',{exact:true}).first().waitFor();
 assert(!fs.existsSync(path.join(root,'desk.sqlite3')));
 console.log('PASS recovery screen finds a safety copy when original SQLite is missing, asks for confirmation and restores the selected book only')
},{demo:false,width:1280,height:768,entry:'--rescue',seed});
