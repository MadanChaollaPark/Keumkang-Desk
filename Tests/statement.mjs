import {launch} from './run.mjs';
import {upload,nonce} from './fixture.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const data=`INSERT INTO sindo1(mcode,daeju) VALUES ('1','연습구름');
INSERT INTO sindo2(mcode,rcode,irum,famiry) VALUES ('1','01','연습구름','대주'),('1','02','연습하늘','자녀');
INSERT INTO haengsa(mcode,rcode,hnum,hcode,hsjsno,keum,misu,irum,s_date) VALUES
 ('1','01',1,'01','0101',10000,4000,'연습구름','2026-12-02'),
 ('1','02',1,'02','0102',15000,5000,'연습하늘','2026-12-04');
INSERT INTO suib(mcode,rcode,num,nalja,mcd,suji,keum,del_gb) VALUES
 ('1','01',1,'2026-12-02','시주',1,6000,1),('1','01',2,'2026-12-02','삭제',1,900000,2),
 ('1','01',3,'2026-12-02','지출',2,8000,1),('1','02',4,'2026-12-04','연등',1,10000,1);`;
await launch(async(page,errors,root,url)=>{
 let instance='';
 const api=async(key,body)=>{
  const headers={Authorization:'Bearer '+url.hash.slice(1),'X-Desk-Instance':instance};
  if(body&&!(body instanceof FormData)){headers['Content-Type']='application/json';body=JSON.stringify(body)}
  const response=await fetch(url.origin+'/api/'+key,{method:body?'POST':'GET',headers,body});
  if(!response.ok)throw Error(await response.text());
  const result=await response.json();if(result.instance)instance=result.instance;return result
 };
 const save=(row,opts={})=>api('save',{op:'save',row,nonce:nonce(),...opts});
 await api('state');const p=await api('bridge/file',upload(data,'sample.sql'));await api('bridge/apply',{ticket:p.ticket});
 const s=await api('state'),head=s.rows.find(x=>x.name==='연습구름'&&x.kind==='member'),child=s.rows.find(x=>x.name==='연습하늘'&&x.kind==='member');
 assert.equal(child.link,head.id);
 const previous=s.rows.find(x=>x.category==='이전 행사'&&x.link===head.id);
 const carried=await api('work',{op:'carry',nonce:nonce(),id:previous.id,rev:previous.rev,amount:10000,due:4000});
 const requestRev=(await api('state')).rows.find(r=>r.id===carried.id).rev;
 await save({kind:'ledger',name:'나머지',flow:'in',requestId:carried.id,day:'2026-12-11',amount:1000},{requestRev,expectedDue:4000});
 await save({kind:'request',name:'가족 기도',link:child.id,day:'2026-12-12',amount:30000},{paid:20000,day:'2026-12-12'});
 await save({kind:'ledger',flow:'in',name:'개인 시주',link:head.id,day:'2026-12-10',amount:12000,note:'TEST-PRIVATE-NOTE'});
 await page.reload();await page.locator('.hero').waitFor();
 const click=s=>page.locator(s).first().click();
 await page.fill('#lookup','연습구름');await click('#hits button[data-fn=detail]');await click('[data-fn=statement]');
 const value=k=>page.locator('.statementCards [data-bucket='+k+'] strong').innerText();
 assert.equal(await value('local'),'13,000원');assert.equal(await value('prior'),'6,000원');
 assert.equal(await value('due'),'3,000원');assert.equal(await value('carry'),'0원');
 await page.selectOption('#statementWho','family');
 assert.equal(await value('local'),'33,000원');assert.equal(await value('prior'),'16,000원');
 assert.equal(await value('due'),'13,000원');assert.equal(await value('carry'),'5,000원');
 await page.screenshot({path:'artifacts/statement.png'});
 await click('[data-bucket=carry]');assert.equal(await page.locator('#statementResults tbody tr').count(),1);
 await click('[data-bucket=""]');
 await page.fill('#statementFrom','2026-12-11');
 assert.equal(await value('prior'),'0원');assert.equal(await value('local'),'21,000원');assert.equal(await value('due'),'10,000원');
 await click('#statementAll');
 const [download]=await Promise.all([page.waitForEvent('download'),click('#statementExport')]);
 const file=fs.readFileSync(await download.path(),'utf8');assert.match(file,/33,000원/);assert(!/TEST-PRIVATE-NOTE|900,000/.test(file));
 await page.evaluate(()=>{window.print=()=>{window.didPrint=true}});
 await click('#statementPrint');await page.waitForFunction(()=>window.didPrint);
 assert.match(await page.locator('#paper').textContent(),/내부 대조용/);
 if(process.env.PRINT_CHECK){
  await page.emulateMedia({media:'print'});await page.pdf({path:'artifacts/print-statement.pdf',format:'A4',printBackground:true,preferCSSPageSize:true});await page.emulateMedia({media:'screen'})
 }
 await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
 await save({kind:'ledger',name:'후속 입금',flow:'in',requestId:carried.id,day:'2026-12-12',amount:3000},{requestRev,expectedDue:3000});
 await click('#statementExport');await page.locator('#layer .alert:not([hidden])').waitFor();
 assert.equal(await value('due'),'10,000원');assert.equal(await value('local'),'36,000원');
 console.log('PASS individual and household statements, distinct books, dated filters, no carried double count, printed report and changed payment protection');
},{demo:false,width:1366,height:850});
