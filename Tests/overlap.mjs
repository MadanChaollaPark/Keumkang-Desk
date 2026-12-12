import {launch} from './run.mjs';
import {nonce,upload} from './fixture.mjs';
import assert from 'node:assert/strict';

const dates=Array.from({length:20},(_,i)=>'2025-03-'+String(i+1).padStart(2,'0'));
const fixture=`INSERT INTO sindo1(mcode,daeju) VALUES ('A','대조연습');
INSERT INTO sindo2(mcode,rcode,irum,famiry) VALUES ('A','01','대조연습','대주'),('A','02','분할연습','가족'),('A','03','별도연습','가족');
INSERT INTO suib(mcode,rcode,num,nalja,mcd,suji,keum,del_gb) VALUES
 ${dates.map((d,i)=>`('A','01',${i+1},'${d}','시주',1,10000,1)`).join(',\n ')},
 ${Array.from({length:34},(_,i)=>`('A','01',${i+60},'2025-03-20','추가',1,10000,1)`).join(',\n ')},
 ('A','02',41,'2025-03-04','분할',1,12000,1),
 ('A','03',42,'2025-03-04','별도',1,15000,1),
 ('A','03',43,'2025-03-04','지출',2,5000,1),
 ('A','03',44,'2025-03-04','삭제',1,5000,2),
 ('A','03',45,'2025-03-04','확인',9,5000,1);`;
await launch(async(page,errors,root,url)=>{
 const headers={Authorization:'Bearer '+url.hash.slice(1)};
 async function api(key,body){
  const h={...headers};
  if(body&&!(body instanceof FormData)){body=JSON.stringify(body);h['Content-Type']='application/json'}
  const r=await fetch(url.origin+'/api/'+key,{headers:h,body,method:body?'POST':'GET'});
  if(!r.ok)throw Error(key+' '+r.status+' '+(await r.text()).slice(0,90));return r.json()
 }
 const click=s=>page.locator(s).first().click(),state=()=>api('state');
 headers['X-Desk-Instance']=(await state()).instance;
 const p=await api('bridge/file',upload(fixture,'sample.sql'));
 await api('bridge/apply',{ticket:p.ticket,checkedDate:true});
 const first=await state();
 const id=name=>first.rows.find(x=>x.kind==='member'&&x.name===name).id;
 const gift=(link,amount,day=dates[3],more={})=>api('save',{op:'save',nonce:nonce(),row:{kind:'ledger',flow:'in',name:'비공개 내역',link,day,method:'현금',amount,...more}});
 for(const day of dates)await gift(id('대조연습'),10000,day);
 await gift(id('분할연습'),3000);await gift(id('분할연습'),9000);
 await gift(id('별도연습'),5000);
 await gift(undefined,15000,dates[3],{guest:'별도연습'});
 const anonymous=await api('save',{op:'save',nonce:nonce(),row:{kind:'member',name:'별도연습'}});
 await gift(anonymous.id,15000);await gift(id('별도연습'),15000,dates[3],{flow:'out'});
 const before=await state();
 await click('#bar [data-fn=refresh]');await page.waitForFunction(v=>S.version>=v,before.version);
 await click('#nav [data-go=bridge]');await click('#page [data-fn=overlap]');
 const area=page.locator('#overlapSummary'),items=page.locator('.overlapPair');
 await area.filter({hasText:'21묶음'}).waitFor();
 assert.equal(await items.count(),15);assert.match(await area.innerText(),/비교 제외.*금강 1건.*해주 미연결 1건/);
 const prior=items.first().locator('[data-side=prior]');await click('.overlapPair summary');
 assert.equal(await prior.locator('tbody tr').count(),30);
 await prior.locator('[data-line="30"]').click();
 assert.equal(await prior.locator('tbody tr').count(),5);assert.match(await prior.innerText(),/양쪽 금액/);
 await prior.locator('[data-line="0"]').click();assert.equal(await prior.locator('tbody tr').count(),30);
 await click('#pairNext');assert.equal(await items.count(),6);await click('#pairPrev');
 const term=page.locator('#field-overlapWho');await term.fill('분할연습');
 assert.equal(await items.count(),1);assert.match(await items.first().innerText(),/하루 합계 같음/);
 await click('.overlapPair summary');assert.equal(await items.locator('tbody tr').count(),3);
 assert.match(await items.innerText(),/12,000원/);
 await page.screenshot({path:'artifacts/overlap-check.png'});
 await term.fill('별도연습');assert.equal(await items.count(),0);
 await page.selectOption('#field-overlapView','all');assert.equal(await items.count(),1);
 assert.match(await items.innerText(),/같은 날 입금/);assert.match(await items.innerText(),/5,000원/);
 await term.fill('');await page.fill('#field-overlapFrom','2025-03-04');await page.fill('#field-overlapTo','2025-03-04');
 assert.equal(await items.count(),3);await page.selectOption('#field-overlapView','match');assert.equal(await items.count(),2);
 await page.fill('#field-overlapTo','2025-03-03');assert(await page.isDisabled('#overlapPrint'));
 await page.fill('#field-overlapTo','2025-03-04');assert.equal(await items.count(),2);
 assert.deepEqual(await state(),before);
 await page.evaluate(()=>{window.print=()=>{window.printCount=(window.printCount||0)+1}});
 const changing=before.rows.find(x=>x.kind==='ledger'&&x.amount===3000);
 await api('save',{op:'void',row:changing,nonce:nonce(),reason:'부분 수납 정정'});
 await click('#overlapPrint');await page.locator('#layer .alert').filter({hasText:'바뀌어'}).waitFor();
 assert(!await page.evaluate(()=>window.printCount));assert.equal(await items.count(),1);
 await click('#overlapPrint');await page.waitForFunction(()=>window.printCount===1);
 const printed=await page.locator('#paper').textContent();assert.match(printed,/10,000/);
 assert.doesNotMatch(printed,/비공개 내역|대조연습|분할연습/);
 await page.pdf({path:'artifacts/print-overlap.pdf',format:'A4'});await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
 await click('#layer [data-fn=close]');await click('#nav [data-go=ledger]');await click('[data-fn=finance]');
 await click('#page [data-fn=overlap]');await area.filter({hasText:'20묶음'}).waitFor();
 await page.setViewportSize({width:410,height:780});await click('.overlapPair summary');
 assert(await page.locator('#layer .modalBody').evaluate(el=>el.scrollWidth<=el.clientWidth+2));
 assert.equal((await state()).version,before.version+1);
 console.log('PASS same linked person, split-day total and unmatched amounts, excluding other household members, namesakes, unknown, voids and expenses. Date filters, paging, stale print and privacy checked.');
},{demo:false,width:1280,height:910});
