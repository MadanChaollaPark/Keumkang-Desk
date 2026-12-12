import {deskTest,upload} from './fixture.mjs';
import {launch} from './run.mjs';
import assert from 'node:assert/strict';
const dump=renewed=>{
 const r=Array.from({length:86},(_,i)=>[String(i).padStart(4,'0'),(renewed&&i?'변경':'처음')+String(i).padStart(3,'0')]);
 return `INSERT INTO sindo1(mcode,daeju) VALUES ${r.map(([k,n])=>`('B${k}','${n}')`).join(',')};
INSERT INTO sindo2(mcode,rcode,irum,handphone) VALUES ${r.map(([k,n],i)=>`('B${k}','01','${n}','${i===1&&!renewed?'010-0000-8800':''}')`).join(',')};`
};
await deskTest(async({api,state})=>{
 const pre=next=>api('bridge/file',upload(dump(next),'source.sql'));
 await api('bridge/apply',{ticket:(await pre(false)).ticket});
 const {ticket,issues,held}=await pre(true);
 assert.equal(held,85);assert.equal(issues.length,75);
 const pg=(params,code=200)=>api('bridge/issues',{ticket,...params},code);
 await pg({ticket:'other'},409);await pg({page:3},400);await pg({page:-1},400);
 const second=await pg({page:2});assert.equal(second.issues.length,10);assert.equal(second.total,85);
 const field=await pg({term:'휴대전화'});assert.equal(field.issues.length,1);
 assert.deepEqual(field.issues[0].emptyFields,['휴대전화']);
 const hit=await pg({term:'변경082',selectable:true});assert.equal(hit.issues.length,1);
 assert.equal((await pg({term:'어딘가'})).total,0);
 const act=(accept,code=200)=>api('bridge/apply',{ticket,accept},code);
 await act(['nonexistent'],400);await act([...issues.map(v=>v.key),second.issues[0].key],400);
 await act([issues[0].key,hit.issues[0].key]);
 const list=(await state()).rows.filter(r=>r.name.startsWith('변경'));
 assert.equal(list.length,2);assert(list.some(x=>x.name==='변경082'));
 await pg({},409);
 console.log('PASS all 85 conflicts reachable, search, invalid pages, 75-item selection limit, accept across pages and expired ticket');
});
await launch(async(page,errors,folder,url)=>{
 const click=s=>page.locator(s).first().click();
 async function preview(renewed){
  await click('#page [data-fn=bridgeFile]');await page.locator('input[type=file]').setInputFiles({name:'source.sql',mimeType:'text/plain',buffer:Buffer.from(dump(renewed))});
  if(renewed)await page.check('#layer input[type=checkbox][required]');
  await click('#layer [type=submit]');await page.locator('#layer [name=verified]').waitFor()
 }
 const apply=async()=>{
  await page.check('#layer [name=verified]');await click('#layer [type=submit]');await page.locator('#layer .modal').waitFor({state:'hidden'})
 };
 await preview(false);await apply();await preview(true);
 assert.match(await page.locator('.conflict').first().innerText(),/지워지는 항목.*휴대전화/);
 const target=page.locator('.conflict [name=accept]').first();
 await target.check();await click('#issueNext');await page.locator('#issuePage').filter({hasText:'2 / 2'}).waitFor();
 assert.equal(await page.locator('.conflict').count(),10);
 await page.fill('#issueTerm','변경082');await page.press('#issueTerm','Enter');await page.locator('#issuePage').filter({hasText:'1 / 1'}).waitFor();
 assert.equal(await page.locator('.conflict').count(),1);
 await target.check();await click('#issueReset');await page.locator('#issuePage').filter({hasText:'1 / 2'}).waitFor();
 assert(await target.isChecked());assert.match(await page.locator('#issueCount').innerText(),/2건/);
 await page.screenshot({path:'artifacts/conflicts.png'});
 await apply();
 const rows=(await (await fetch(url.origin+'/api/state',{headers:{Authorization:'Bearer '+url.hash.slice(1)}})).json()).rows;
 assert.equal(rows.filter(r=>r.name.startsWith('변경')).length,2);
 console.log('PASS browser paging and selection persist through conflict search and reset');
},{demo:false,entry:'--transition',width:1366,height:800});
