import {launch} from './run.mjs';
import {nonce} from './fixture.mjs';
import assert from 'node:assert/strict';
await launch(async(page,errors,root,url)=>{
 const headers={Authorization:'Bearer '+url.hash.slice(1),'Content-Type':'application/json'};
 const state=async()=>await (await fetch(url.origin+'/api/state',{headers})).json();
 headers['X-Desk-Instance']=(await state()).instance;
 const write=async (row,op='save')=>{
  const response=await fetch(url.origin+'/api/save',{method:'POST',headers,body:JSON.stringify({nonce:nonce(),op,row,reason:'테스트'})});
  assert.equal(response.status,200);return response.json()
 };
 const member=await write({kind:'member',name:'연습신도01',phone:'010-0000-8801'});
 const refreshDuring=async(id,value,extra=async()=>{})=>{
  let release,signal;
  const paused=new Promise(resolve=>signal=resolve),ready=new Promise(resolve=>release=resolve);
  const route=async r=>{signal();await ready;await r.continue()};
  await page.route('**/api/state?**',route,{times:1});
  await page.evaluate(()=>{window.pendingDraw=actions.refresh()});
  await paused;
  try{
   await page.fill('#'+id,value);
   await page.evaluate(id=>document.getElementById(id).setSelectionRange(1,3),id);
   await extra()
  }finally{release()}
  await page.evaluate(()=>window.pendingDraw);
  return page.evaluate(id=>{const t=document.getElementById(id);return [t.value,t===document.activeElement,t.selectionStart,t.selectionEnd]},id)
 };
 assert.deepEqual(await refreshDuring('counterFind','8801'),['8801',true,1,3]);
 assert.equal(await page.textContent('#counterMatches b'),'연습신도01');
 const r=(await state()).rows.find(x=>x.id===member.id);
 assert.deepEqual(await refreshDuring('counterFind','8801',()=>write({...r,phone:'010-0000-9901'})),['8801',true,1,3]);
 assert.equal(await page.locator('#counterMatches [data-fn=counterChoose]').count(),0);
 assert.match(await page.textContent('#counterMatches'),/없습니다/);
 assert.deepEqual(await refreshDuring('counterFind','9901'),['9901',true,1,3]);
 await page.press('#counterFind','Enter');await page.locator('.counterName').waitFor();
 await page.locator('#page [data-fn=counterReset]').first().click();assert.equal(await page.inputValue('#counterFind'),'');
 await page.locator('#page [data-go=home]').first().click();
 assert.deepEqual(await refreshDuring('lookup','연습신도'),['연습신도',true,1,3]);
 assert.equal(await page.textContent('#hits button b'),'연습신도01');
 await page.evaluate(async()=>{
  const input=document.getElementById('lookup');input.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true,data:'연'}));
  window.retained=input;await actions.refresh()
 });
 assert(await page.evaluate(()=>window.retained===document.getElementById('lookup')));
 await page.evaluate(()=>window.retained.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'연습'})));
 await page.waitForFunction(()=>window.retained!==document.getElementById('lookup'));
 assert.equal(await page.inputValue('#lookup'),'연습신도');
 await page.press('#lookup','Escape');await page.click('#nav [data-go=member]');
 assert.equal(await page.inputValue('#lookup'),'');
 assert.deepEqual(await refreshDuring('filterTerm','연습신도'),['연습신도',true,1,3]);
 assert.equal(await page.locator('#results tbody tr').count(),1);
 console.log('PASS forced server reply between typing and redraw. Counter, header and table retain cursor, new matches appear, old matches disappear, next customer starts empty.');
},{demo:false,entry:'--counter'});
