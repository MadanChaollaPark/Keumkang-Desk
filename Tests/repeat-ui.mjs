import {deskTest,nonce} from './fixture.mjs';
import {launch} from './run.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
async function seed(folder){
 await deskTest(d=>d.save({kind:'office',name:'반복 저장 연습'}),{folder});
 fs.mkdirSync(folder+'/backup-destination')
}
await launch(async(page,errors,root)=>{
 page.setDefaultTimeout(13000);
 const files=()=>fs.readdirSync(root+'/backup-destination').filter(n=>n.endsWith('.kdb'));
 const action=n=>page.locator('[data-fn='+n+']').first().click(),submit=()=>page.click('#utility [type=submit]');
 const begin=async()=>{
  await action('savePortable');
  const p=nonce();
  assert.equal(await page.inputValue('#field-every'),'0');
  await page.fill('#field-password',p);await page.fill('#field-again',p);
  await page.selectOption('#field-every','30');await page.check('[name=repeatConfirmed]');
  await page.selectOption('#field-every','5');assert(!(await page.isChecked('[name=repeatConfirmed]')));
  const before=files().length;await submit();assert.equal(files().length,before);
  await page.check('[name=repeatConfirmed]');await submit();
  await page.locator('#layer #repeatActive').waitFor();
  assert(!((await page.innerText('#layer')).includes(p)));
  await page.click('#layer footer [data-fn=close]');
  await page.locator('#repeatBanner').waitFor()
 };
 await begin();
 await action('checkOffice');await page.locator('#openingRows [data-fn=showRepeat]').waitFor();
 assert.match(await page.innerText('#openingRows'),/5분 간격/);
 await page.click('#layer footer [data-fn=close]');
 await page.evaluate(async key=>{
  await api('save',{op:'save',nonce:key,row:{kind:'member',name:'최근 변경'}});await sync(true);draw()
 },nonce());
 await action('showRepeat');await page.locator('#layer #repeatActive').waitFor();assert.match(await page.innerText('#layer'),/변경된 내용/);
 await action('repeatNow');
 await page.locator('#layer').filter({hasText:'이력이 같습니다'}).waitFor();
 assert.equal(files().length,2);
 await page.screenshot({path:'artifacts/repeat-backup.png'});
 page.once('dialog',e=>e.accept());await action('stopRepeat');
 await page.locator('#repeatBanner').waitFor({state:'hidden'});
 await begin();
 fs.renameSync(root+'/backup-destination',root+'/detached');
 await action('showRepeat');await action('repeatNow');
 await page.locator('#repeatProblem').waitFor();
 assert.match(await page.innerText('#layer'),/반복 백업을 멈췄습니다/);
 console.log('PASS optional repeating backup interface, changed interval confirmation, manual update, stop and missing-device alert')
},{demo:false,width:1280,height:800,entry:'--setup',seed})
