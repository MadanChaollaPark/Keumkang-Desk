import {launch} from './run.mjs';
import {nonce,upload} from './fixture.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';

await launch(async(p,errors,folder,url)=>{
 const headers={Authorization:'Bearer '+url.hash.slice(1)};
 const api=async(route,body)=>{
  const options=body instanceof FormData?{method:'POST',headers,body}:body?{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)}:{headers};
  const r=await fetch(url.origin+'/api/'+route,options);assert.equal(r.status,200,route);return r.json()
 };
 const initial=await api('state');headers['X-Desk-Instance']=initial.instance;const day=initial.today,year=day.slice(0,4);
 const sql=`INSERT INTO sindo2(mcode,rcode,irum) VALUES ('0001',1,'예시');
 INSERT INTO sujicd(suji,ghm,mcd) VALUES (2,'210','유지비'),(1,'101','법회');
 INSERT INTO ysgs(yyyy,ghm,keum_ys) VALUES ('${year}','210','60000'),('${year}','101','84000'),('${year}','229','-10');
 INSERT INTO suib(num,ghm,nalja,suji,mcd,keum) VALUES (1,'210','${day}',2,'유지비','9500'),(2,'101','${day}',1,'법회','25000');`;
 const preview=await api('bridge/file',upload(sql,'prior.sql'));await api('bridge/apply',{ticket:preview.ticket});
 const a=await api('work',{op:'createAccount',nonce:nonce(),accountNumber:'210',name:'시설 유지',flow:'out'});
 await api('work',{op:'createAccount',nonce:nonce(),accountNumber:'101',name:'법회',flow:'in'});
 for(const [flow,accountNumber,amount] of [['out','210',27000],['in','101',33500],['in',undefined,7500],['out',undefined,1500]]){
  await api('save',{op:'save',nonce:nonce(),row:{kind:'ledger',day,name:'모의 수납',method:'현금',category:'기타',amount,flow,accountNumber}})
 }
 const click=s=>p.locator(s).first().click(),action=n=>click('[data-fn='+n+']');
 const plan=()=>click('[data-fn=planEdit][data-arg="'+a.id+'"]');
 const submit=async()=>{await click('#layer [type=submit]');await p.locator('.budgetRows').waitFor()};
 const read=async()=>p.locator('.budgetTotal tbody tr').evaluateAll(rr=>rr.map(r=>[...r.cells].map(x=>x.textContent)));
 await action('refresh');await click('#nav [data-go=ledger]');await action('finance');await action('budgets');
 assert.equal(await p.inputValue('#field-planYear'),year);await plan();
 assert.match(await p.locator('#layer').innerText(),/60,000원/);assert.equal(await p.inputValue('#field-planAmount'),'');
 await p.fill('#field-planAmount','20000');await submit();
 assert.deepEqual(await read(),[['수입','미편성','0','41,000','41,000'],['지출','20,000','27,000','1,500','28,500']]);
 assert.match(await p.locator('.budgetRows').innerText(),/초과/);
 await plan();await p.fill('#field-planAmount','35000');
 assert(await p.locator('[name=planReason]').evaluate(el=>el.required));await p.fill('#field-planReason','예산 재검토');await submit();
 assert.doesNotMatch(await p.locator('.budgetRows').innerText(),/초과/);
 const exportFile=p.waitForEvent('download');await click('#planExport');const csv=fs.readFileSync(await (await exportFile).path(),'utf8');
 assert(csv.includes('35000')&&csv.includes('27000'));assert(!csv.includes('60000'));
 await p.selectOption('#field-planSource','prior');
 assert.equal(await p.locator('[data-fn=planEdit]').count(),0);
 assert.deepEqual(await read(),[['수입','84,000','25,000','0','25,000'],['지출','60,000','9,500','0','9,500']]);
 assert.match(await p.locator('#layer').innerText(),/1건은 합계에서 제외/);
 await p.screenshot({path:'artifacts/budget-prior.png'});
 await p.evaluate(()=>window.print=()=>{});await click('#planPrint');
 const pdf='artifacts/print-plan.pdf';await p.pdf({path:pdf,preferCSSPageSize:true});
 if(process.env.PRINT_CHECK==='1')assert.match(execFileSync('pdfinfo',[pdf],{encoding:'utf8',windowsHide:true}),/Pages:\s+1/);
 await p.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
 await p.selectOption('#field-planSource','haeju');await p.selectOption('#field-planYear',String(Number(year)+1));
 assert.equal((await read())[1][1],'미편성');await p.selectOption('#field-planYear',year);
 await p.screenshot({path:'artifacts/budget-current.png'});await plan();await p.check('[name=removePlan]');
 assert(await p.locator('[name=planAmount]').isDisabled());await p.fill('[name=planReason]','편성 해제');await submit();
 assert.equal((await read())[1][1],'미편성');
 await p.setViewportSize({width:375,height:720});await click('#layer [data-fn=layout][data-arg=classic]');
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector('.modal').scrollWidth<=document.querySelector('.modal').clientWidth+1));
 const after=await api('state');assert.equal(after.rows.filter(r=>r.kind==='ledger').length,4);
 console.log('PASS annual comparison, per-account amount, expense overrun, uncoded totals, CSV, A4, previous plan read-only, next year, remove and narrow display');
},{demo:false,width:1340,height:885});
