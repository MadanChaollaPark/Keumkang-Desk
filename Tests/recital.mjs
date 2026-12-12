import {launch} from './run.mjs';
import assert from 'node:assert/strict';
import {nonce} from './fixture.mjs';
await launch(async(page,errors,root,url)=>{
 const h={Authorization:'Bearer '+url.hash.slice(1),'Content-Type':'application/json'};
 const state=async()=>await (await fetch(url.origin+'/api/state',{headers:h})).json();
 h['X-Desk-Instance']=(await state()).instance;
 const save=async (row,similarRev)=>{
  const res=await fetch(url.origin+'/api/save',{method:'POST',headers:h,body:JSON.stringify({op:'save',row,nonce:nonce(),similarRev})});
  if(!res.ok)throw Error(await res.text());return res.json()
 };
 const m=await save({kind:'member',name:'연습보살',phone:'010-0000-1000',address:'연습 주소',note:'비공개메모',day:'1965-11-23'});
 const spirit=await save({kind:'spirit',name:'연습영가',link:m.id});
 const event=await save({kind:'event',name:'정월 기도',day:'2026-01-01',numberFrom:1,numberTo:42});
 let reviewed;
 for(let i=1;i<=3;i++)reviewed=(await save({kind:'request',link:m.id,name:'정월 기도',eventId:event.id,amount:32500,day:'2026-01-01',intention:'온 가족의 건강과 평안을 기원합니다.',note:'비공개접수',spiritId:i===3?spirit.id:null},reviewed)).version;
 const initial=await state();
 const click=s=>page.locator(s).first().click();
 await page.reload();await page.locator('.hero').waitFor();
 await click('#nav [data-go=request]');await click('[data-fn=prayerPapers]');await page.check('#allPetitions');
 await click('#readPetitions');
 const text=()=>page.locator('.recital').innerText();
 assert(!/연습보살|연습영가|비공개/.test(await text()));
 await page.selectOption('#recitalMode','living');await page.selectOption('#recitalTime','10');
 await click('#recitalStart');
 assert.match(await text(),/연습보살/);assert.match(await text(),/1 \/ 2/);assert.match(await text(),/생축/);
 assert(!/연습영가|온 가족|비공개|연습 주소|1965|010-0000|32,500|32500/.test(await text()));
 await page.keyboard.press('ArrowRight');assert.match(await text(),/2 \/ 2/);
 await page.keyboard.press('ArrowLeft');assert.match(await text(),/1 \/ 2/);
 await click('#recitalAuto');assert.match(await text(),/자동 중지/);
 await page.keyboard.press('b');assert(!/연습보살/.test(await text()));assert.match(await text(),/잠시 가립니다/);
 assert.match(await text(),/자동 시작/);await page.keyboard.press('b');
 await click('#recitalAuto');
 await page.waitForFunction(()=>document.querySelector('#recitalCount')?.textContent==='2 / 2',undefined,{timeout:14500});
 assert(await page.locator('#recitalAuto').isDisabled());assert.match(await text(),/자동 시작/);
 await page.keyboard.press('Escape');assert(!/연습보살/.test(await text()));
 await click('#recitalExit');assert(await page.locator('#allPetitions').isChecked());
 await click('#readPetitions');await page.selectOption('#recitalMode','spirit');
 await page.check('#recitalWords');await click('#recitalStart');assert.match(await text(),/1 \/ 1/);
 assert.match(await text(),/망축/);assert.match(await text(),/연습영가/);assert(!/영가 영가/.test(await text()));
 assert.match(await text(),/온 가족/);assert(!/연습보살|비공개|연습 주소|010-0000|32,500|32500/.test(await text()));
 await page.screenshot({path:'artifacts/recital.png'});
 if(await page.locator('#recitalFull').isVisible()){
  await click('#recitalFull');await page.waitForFunction(()=>document.fullscreenElement?.classList.contains('recital'));
  await click('#recitalFull');await page.locator('.recital.covered').waitFor();await click('#recitalHide')
 }
 assert.equal((await state()).version,initial.version);
 const changed=initial.rows.find(r=>r.kind==='request'&&r.spiritId);
 await save({...changed,note:'변경 후 숨김'});
 await page.locator('.recital.covered').waitFor({timeout:15000});
 assert.match(await text(),/명단 확인 필요/);assert(await page.locator('#recitalHide').isDisabled());
 await click('#recitalExit');assert.equal(await page.locator('.recital').count(),0);
 console.log('PASS separate living and memorial slides, excluded private data, arrows, timed advance, fullscreen, privacy cover, stale-data pause and no ceremony edits');
},{demo:false,width:1280,height:760});
