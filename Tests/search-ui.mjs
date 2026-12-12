import {launch} from './run.mjs';
import {nonce} from './fixture.mjs';
import assert from 'node:assert/strict';
await launch(async(page,errors,root,url)=>{
 const headers={Authorization:'Bearer '+url.hash.slice(1),'Content-Type':'application/json'};
 const state=async()=>await (await fetch(url.origin+'/api/state',{headers})).json();
 headers['X-Desk-Instance']=(await state()).instance;
 const save=async row=>{
  const response=await fetch(url.origin+'/api/save',{method:'POST',headers,body:JSON.stringify({op:'save',row,nonce:nonce()})});
  assert.equal(response.status,200);return response.json()
 };
 const one=await save({kind:'member',name:'한겨울',dharma:'청연',phone:'000-000-4312'});
 await save({kind:'member',name:'한겨울빛',phone:'000-000-4300',land:'02-1111-2020'});
 await save({kind:'member',name:'테스트 가족',link:one.id,relation:'자녀'});
 const click=s=>page.locator(s).first().click(),lookup=page.locator('#lookup');
 await click('#bar [data-fn=refresh]');await page.waitForFunction(()=>db.size===3);
 await page.keyboard.press('F2');assert(await lookup.evaluate(el=>el===document.activeElement));
 await lookup.fill('ㅎㄱㅇ');assert.equal(await page.locator('#hits button').count(),3);
 await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowUp');assert.equal(await page.locator('#hits [aria-selected=true]').count(),1);
 await page.keyboard.press('Escape');assert.equal(await lookup.getAttribute('aria-expanded'),'false');
 await lookup.fill('한겨울');assert.equal(await page.locator('#hits b').first().textContent(),'한겨울');
 await lookup.press('ArrowDown');await lookup.press('Enter');await page.locator('#window-title').filter({hasText:'신도 상세'}).waitFor();
 assert.equal(await page.locator('.summary h2').textContent(),'한겨울');await click('#layer [data-fn=close]');
 await lookup.fill('000 (000) 4312');await lookup.press('Enter');assert.equal(await page.locator('#results tbody tr').count(),2);
 const old=(await state()).rows.find(x=>x.id===one.id);
 await save({...old,phone:'000-000-2020'});await click('#bar [data-fn=refresh]');await page.waitForFunction(()=>S.version===4);
 assert.equal(await page.locator('#results tbody tr').count(),0);
 await lookup.fill('한겨울빛 2020');assert.equal(await page.locator('#hits button b').innerText(),'한겨울빛');
 await lookup.fill('');await click('#nav [data-go=request]');await click('#page [data-fn=new][data-arg=request]');
 const pick=page.locator('#pick-link');await pick.fill('ㅊㅇ');
 await pick.press('Escape');assert(await page.locator('#record').isVisible());
 await pick.fill('청연 2020');await pick.press('ArrowDown');await pick.press('Enter');
 assert.equal(await page.locator('#record [name=link]').inputValue(),one.id);
 assert.equal(await pick.getAttribute('aria-expanded'),'false');
 assert.equal((await state()).rows.filter(x=>x.kind==='request').length,0);
 console.log('PASS F2, Hangul initials, exact match first, up and down, return, escape, linked family refresh and keyboard choice without submission');
},{demo:false,width:1024,height:768});
