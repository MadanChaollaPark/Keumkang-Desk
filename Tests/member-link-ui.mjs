import {launch} from './run.mjs';
import {nonce} from './fixture.mjs';
import assert from 'node:assert/strict';
const sql=`INSERT INTO sindo1(mcode,daeju) VALUES ('A01','연꽃연습'),('A02','바다연습');
INSERT INTO sindo2(mcode,rcode,irum,handphone) VALUES ('A01','01','연꽃연습','01000000092'),('A02','01','바다연습','01000000093');
INSERT INTO suib(mcode,num,irum,nalja,keum,suji) VALUES ('A01',32,'연꽃연습','20261213',10000,1);`;
await launch(async(page,errors,root,url)=>{
 const click=s=>page.locator(s).first().click();
 let instance='';
 const api=async(route,data)=>{
  const res=await fetch(url.origin+'/api/'+route,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+url.hash.slice(1),'Content-Type':'application/json','X-Desk-Instance':instance},body:data?JSON.stringify(data):undefined});
  assert(res.ok);return res.json()
 };
 instance=(await api('state')).instance;
 for(const [name,phone] of [['연꽃연습','010-0000-0092'],['바다연습','010-0000-0093']]){
  await api('save',{op:'save',nonce:nonce(),row:{kind:'member',name,phone}})
 }
 await click('#page [data-fn=bridgeFile]');await page.locator('input[type=file]').setInputFiles({name:'backup_예시.sql',mimeType:'text/plain',buffer:Buffer.from(sql)});
 await click('#layer [type=submit]');await page.locator('[name=match]').first().waitFor();
 const match=page.locator('[name=match]'),separate=page.locator('[name=accept]').first();
 assert.equal(await match.count(),2);
 await match.first().check();assert(await page.locator('#utility [type=submit]').isDisabled());
 await separate.check();assert(!(await match.first().isChecked()));assert(await page.locator('#utility [type=submit]').isEnabled());
 await match.first().check();assert(!(await separate.isChecked()));
 await click('#unpickMatches');assert(!(await match.first().isChecked()));
 await match.first().check();await click('#matchPreview');await page.locator('#plannedMembers').waitFor();
 assert.equal((await api('state')).rows.length,2);
 assert.equal(await match.count(),1);
 await click('#clearMatches');await page.locator('#plannedMembers').waitFor({state:'hidden'});
 assert.equal(await match.count(),2);
 await match.first().check();await match.last().check();await click('#matchPreview');
 const table=page.locator('#plannedMembers');await table.waitFor();
 assert.equal(await table.locator('tbody tr').count(),2);
 await page.screenshot({path:'artifacts/member-match.png'});
 await page.locator('[name=verified]').check();await click('#utility [type=submit]');
 assert.equal((await api('state')).rows.length,2);
 await page.locator('[name=confirmMatches]').check();await click('#utility [type=submit]');
 await page.locator('#layer .modal').waitFor({state:'hidden'});
 const rows=(await api('state')).rows;
 assert.equal(rows.filter(r=>r.kind==='member'&&r.external).length,2);
 assert.equal(rows.length,3);assert.match(await page.locator('.bridgeStatus').innerText(),/신도 연결 2명/);
 console.log('PASS transition duplicate choices exclusive, matching preview separate, reset, explicit identity approval and two members linked without duplicates');
},{demo:false,entry:'--transition',width:1366,height:820});
