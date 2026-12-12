import {launch} from './run.mjs';
import assert from 'node:assert/strict';
import {nonce} from './fixture.mjs';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
await launch(async(page,errors,root,url)=>{
 const click=s=>page.locator(s).first().click(),nav=k=>click('#nav [data-go='+k+']');
 const headers={Authorization:'Bearer '+url.hash.slice(1),'Content-Type':'application/json'};
 const state=async()=>await (await fetch(url.origin+'/api/state',{headers})).json();
 headers['X-Desk-Instance']=(await state()).instance;
 const save=async(row,code=200)=>{
  const r=await fetch(url.origin+'/api/save',{method:'POST',headers,body:JSON.stringify({op:'save',nonce:nonce(),row})});assert.equal(r.status,code);return r.json()
 };
 const base={kind:'member',zip:'01003',address:'가상시 가상구 연습길 11, 101동 101호',phone:'010-0000-0241',allowPost:true,allowText:true,groups:'연습',note:'PRIVATE NOTE'};
 const a=await save({...base,name:'연습 대주',allowMail:true,email:'post@example.invalid'});
 await save({...base,name:'가족',relation:'자녀',link:a.id});
 await save({...base,name:'비동의',allowPost:false,allowText:false,phone:'010-0000-0134'});
 await save({...base,name:'다른 가구',phone:'010-0000-0242'});
 await click('[data-fn=refresh]');await nav('member');await click('[data-fn=contacts]');await page.check('#contactAll');
 await page.locator('#contactName').fill('수련회');page.once('dialog',d=>d.accept());await click('#contactDo');
 await page.locator('#layer .modal').waitFor({state:'hidden'});
 assert.equal((await state()).rows.filter(r=>r.groups==='연습, 수련회').length,4);
 await click('[data-fn=contacts]');await page.selectOption('#contactKind','post');
 assert.equal(await page.locator('#deliveryList label').count(),2);
 await page.check('#contactAll');await page.selectOption('#field-startAt','11');
 await page.evaluate(()=>window.print=()=>{});await click('#contactLabels');await page.locator('#paper article').waitFor({state:'attached'});
 assert.equal(await page.locator('#paper .postalAddress').count(),2);assert.equal(await page.locator('#paper .cutPage').count(),2);
 const postal='artifacts/print-postal.pdf';await page.pdf({path:postal,preferCSSPageSize:true});
 if(process.env.PRINT_CHECK==='1')assert.match(execFileSync('pdfinfo',[postal],{encoding:'utf8',windowsHide:true}),/Pages:\s+2/);
 await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
 for(const [k,count] of [['text',2],['mail',1],['post',2]]){
  await page.selectOption('#contactKind',k);assert.equal(await page.locator('#deliveryList label').count(),count);
  await page.check('#contactAll');
  const done=page.waitForEvent('download');await click('#contactDo');const file=await done;
  const csv=fs.readFileSync(await file.path(),'utf8');
  assert(csv.includes('연습 대주'));assert(!/비동의|PRIVATE NOTE/.test(csv));assert.equal(csv.split('\n').length,count+1);
  if(k!=='mail')assert(!csv.includes('@example'));if(k!=='post')assert(!csv.includes('연습길'));if(k!=='text')assert(!csv.includes('010-0000'))
 }
 await page.screenshot({path:'artifacts/contacts.png'});
 const donor=(await state()).rows.find(r=>r.id===a.id);await save({...donor,allowPost:false});
 let exports=0;page.on('download',()=>{exports++});await click('#contactDo');
 await page.locator('#message').filter({hasText:'수신 동의가 바뀌었습니다'}).waitFor();
 assert.equal(exports,0);
 console.log('PASS group membership, household suppression, per-channel consent, minimal CSV, A4 postal labels and change of consent during preview');
},{demo:false,width:1366,height:860});
