import {deskTest,upload,temp} from './fixture.mjs';
import {launch} from './run.mjs';
import {withMaria} from './maria-fixture.mjs';
import assert from 'node:assert/strict';
const data=`INSERT INTO sindo1(mcode,daeju) VALUES ('001','연습구름');
INSERT INTO sindo2(mcode,rcode,irum) VALUES ('001','01','연습구름');
INSERT INTO hmaster(hnum,h_title,keum,h_class,yy,gubun_na) VALUES ('012','연습등',10000,'003','2026','일시');
INSERT INTO haengsa(mcode,rcode,hnum,hsjsno,hcode,s_date,keum,misu,ibkeum,gido) VALUES ('001','01','012',31,'07','2026-01-02',10000,2000,8000,'건강 기원');`;
const extra=`CREATE TABLE sujicd(ghm varchar(24),suji int,mcd varchar(60),gcd_1 varchar(40),hcd_1 varchar(40),ignored varchar(40));
INSERT INTO sujicd VALUES ('100-01',1,'연등 후원','관','항','NOT-PROJECTED'),('100-00',1,'','관','항','OMIT');
CREATE TABLE ysgs(ghm varchar(24),yyyy varchar(4),keum_ys decimal(14,2),private_field varchar(50));
INSERT INTO ysgs VALUES ('100-01','2026',60000.00,'NOT-PROJECTED');
CREATE TABLE hsjeobsu(hsjsno int,hnum varchar(20),mcode varchar(20),sname varchar(60),sny varchar(12),keum int,misu int);
INSERT INTO hsjeobsu VALUES (31,'012','001','연습구름','2026',10000,2000);
CREATE TABLE yghs(hnum varchar(20),mcode varchar(20),hcode varchar(20),rcode varchar(20),num int,yirum varchar(60),birum varchar(60),s_date date);
INSERT INTO yghs VALUES ('012','001','07','01',12,'예시 영가','연습구름','2026-01-02');`;
async function verify(api,state,p,live=false){
 assert.deepEqual([p.counts.sujicd,p.counts.hsjeobsu,p.counts.yghs],[2,1,1]);assert.equal(p.proof.events,1);
 assert.equal(p.proof.due,live?'4000':'2000');assert.equal(p.proof.income,'0');
 await api('bridge/apply',{ticket:p.ticket});const {rows}=await state();
 const cat=name=>rows.find(r=>r.category===name);
 const item=cat('금강 행사 설정');assert.equal(item.legacyEventNo,'012');assert.equal(item.name,'연습등');
 if(!live){assert.equal(item.legacyEventType,'연등');assert.equal(item.legacyEventYear,'2026');assert.equal(cat('이전 행사').intention,'건강 기원')}
 assert.equal(p.counts.ysgs,1);const budget=cat('금강 예산');assert.equal(budget.amount,60000);assert.equal(budget.flow,'in');assert.equal(budget.budgetYear,'2026');
 const acct=cat('금강 계정과목');assert.equal(acct.flow,'in');assert.equal(acct.legacyAccount,'100-01');
 assert.equal(rows.filter(r=>r.category==='금강 계정과목').length,1);
 assert(!JSON.stringify(rows).includes('NOT-PROJECTED'));
 assert.equal(cat('이전 영가 동참').link,cat('이전 접수표').link);
 assert.equal(cat('이전 영가 동참').place,'07');assert.equal(cat('이전 접수표').name,'연습등');
 assert(!rows.some(r=>r.kind==='ledger'||r.kind==='event'||r.kind==='request'));
}
await deskTest(async({api,state})=>{
 const preview=()=>api('bridge/file',upload(data+'\n'+extra,'additional.sql'));
 await verify(api,state,await preview());const again=await preview();assert.equal(again.same,7);assert.equal(again.held,0);
 console.log('PASS catalog, event enrollment header, linked spirits and leaf accounts without duplicated prior income or dues');
});
await launch(async page=>{
 const click=s=>page.locator(s).first().click(),submit=()=>click('#layer [type=submit]');
 await click('#page [data-fn=bridgeFile]');await page.locator('input[type=file]').setInputFiles({name:'sample.sql',mimeType:'text/plain',buffer:Buffer.from(data+'\n'+extra)});
 await submit();await page.locator('#layer [name=verified]').check();await submit();await page.locator('#layer .modal').waitFor({state:'hidden'});
 await click('#nav [data-go=history]');await page.selectOption('[aria-label="금강 행사 선택"]','012');
 assert.equal(await page.locator('#results tbody tr').count(),4);
 await click('[data-fn=clearFilters]');await click('[data-fn=filter][data-arg="금강 계정과목"]');
 await click('#results [data-fn=detail]');await click('#layer [data-fn=newAccount]');
 assert.equal(await page.locator('#field-name').inputValue(),'연등 후원');await submit();
 await page.locator('#window-title').filter({hasText:'계정과목 관리'}).waitFor();
 assert.match(await page.locator('#layer').innerText(),/100-01/);
 console.log('PASS filter prior records by event and activate one reviewed account from Kumgang');
},{demo:false,entry:'--transition',width:1200,height:800});
await withMaria(async({query,seed})=>{
 const folder=temp('catalog-');seed(folder);query(extra);
 await deskTest(async({api,state})=>{
  await verify(api,state,await api('bridge/preview',{installed:true,localPlain:true}),true);
  assert.equal((await api('bridge/preview',{installed:true,localPlain:true,scope:'people'})).total,3);
  console.log('PASS additional catalog tables read through MariaDB and excluded from people-only reading');
 },{folder})
});
