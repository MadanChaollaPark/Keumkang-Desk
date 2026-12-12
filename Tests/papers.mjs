import {launch} from './run.mjs';
import assert from 'node:assert/strict';
import {nonce} from './fixture.mjs';
import {execFileSync} from 'node:child_process';
await launch(async(page,errors,root,url)=>{
 const click=s=>page.locator(s).first().click(),submit=()=>click('#layer [type=submit]');
 const nav=k=>click('#nav [data-go='+k+']'),action=k=>click('[data-fn='+k+']'),field=(k,v)=>page.locator('#field-'+k).fill(v);
 const headers={Authorization:'Bearer '+url.hash.slice(1),'Content-Type':'application/json'};
 const state=async()=>await (await fetch(url.origin+'/api/state',{headers})).json();
 headers['X-Desk-Instance']=(await state()).instance;
 const send=async(path,params,status=200)=>{
  const res=await fetch(url.origin+'/api/'+path,{method:'POST',headers,body:JSON.stringify({nonce:nonce(),...params})});
  assert.equal(res.status,status);return res.json()
 };
 const save=(row,similarRev)=>send('save',{op:'save',row,similarRev});
 const day='2026-01-12';
 await save({kind:'office',name:'해주 연습 사찰'});
 const member=await save({kind:'member',name:'연습신도',address:'연습 주소 미출력',day:'1976-01-02',calendar:'양력',relation:'대주'});
 const e=await save({kind:'event',name:'새해 연등',day,numberFrom:1,numberTo:36});
 let reviewed;
 for(let i=1;i<=9;i++){
  const s=i<=3?await save({kind:'spirit',name:'예시영가'+i,category:'연습',link:member.id}):null;
  reviewed=(await save({kind:'request',eventId:e.id,name:'새해 연등',day,link:member.id,amount:2000,category:'연등',intention:'가정의 평안과 건강을 기원합니다.',spiritId:s?.id},reviewed)).version;
 }
 const before=(await state()).rows.filter(r=>r.kind==='request');
 const data={op:'prayers',mode:'replace',intention:'새 내용',reason:'연습',picks:before.map(x=>({id:x.id,rev:x.rev}))};
 data.picks[8].rev--;
 await send('work',data,409);
 assert.deepEqual((await state()).rows.filter(r=>r.kind==='request'),before);
 await action('refresh');await page.waitForFunction(()=>document.querySelector('#railEnd').innerText.includes('해주 연습'));
 await nav('request');await action('prayerPapers');await page.check('#allPetitions');
 await page.screenshot({path:'artifacts/print-register.png'});
 await page.evaluate(()=>{window.print=()=>{}});
 async function print(output,caption,total,check){
  await page.selectOption('#field-paperType',output);await click('#printPetitions');
  await page.locator('#paper article').waitFor({state:'attached'});const body=await page.locator('#paper').textContent();
  assert(body.includes(caption));assert(!body.includes('연습 주소 미출력'));assert(!body.includes('1976-01-02'));
  const path='artifacts/print-'+output+'.pdf';
  await page.pdf({path,preferCSSPageSize:true,printBackground:true});
  if(process.env.PRINT_CHECK==='1'){
   const info=execFileSync('pdfinfo',[path],{windowsHide:true,encoding:'utf8'});
   assert.equal(Number(info.match(/Pages:\s+(\d+)/)[1]),total,'A4 page count for '+output);
   if(process.env.PDF_TEXT_CHECK==='1'){
   const plain=execFileSync('pdftotext',['-layout','-enc','UTF-8',path,'-'],{windowsHide:true,encoding:'utf8'});
   if(check)assert(plain.replace(/\s/g,'').includes(check),output+' PDF lost visible text');
   }
  }
  await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
 }
 await print('lantern','연습신도',2,'새해연등');
 await print('prayer','가정의 평안',9,'가정의평안');
 await print('summary','축원 집계표',1,'18,000원');
 await print('roll','축원 명부',1,'예시영가1');
 await page.selectOption('#petitionState','spirit');await page.check('#allPetitions');
 await print('tablet','예시영가3',2,'연습신도');
 await click('#petitionEdit');await field('intention','두 번째 축원');await field('reason','공통 문구 추가');
 await page.check('.agree input');await submit();await page.locator('#layer .modal').waitFor({state:'hidden'});
 assert.equal((await state()).rows.filter(r=>r.intention?.includes('\n두 번째 축원')).length,3);
 console.log('PASS print register, protected bulk prayer update, A4 tag pages, individual prayer sheets, ritual summary, names and tablets, privacy defaults');
},{demo:false,width:1366,height:860});
