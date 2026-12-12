import {launch} from './run.mjs';
import {upload} from './fixture.mjs';
import {createServer} from 'node:net';
import assert from 'node:assert/strict';

const socket=createServer();await new Promise(ok=>socket.listen(0,'127.0.0.1',ok));const port=socket.address().port;
await new Promise(ok=>socket.close(ok));assert(port>=49152);
const options={lan:true,port,demo:false,width:1300,height:850};
const sql=due=>`INSERT INTO sindo1 (mcode,daeju) VALUES ('001','연습');
INSERT INTO sindo2 (mcode,rcode,irum,handphone) VALUES ('001','01','연습','010-0000-4511');
INSERT INTO hmaster (hnum,h_title) VALUES ('21','기도 예시'),('22','연등 예시');
INSERT INTO haengsa (mcode,rcode,hnum,hcode,hsjsno,keum,misu,irum,s_date) VALUES
('001','01','21','120','01',10000,${due},'연습','2026-12-02'),('001','01','22','130','02',10000,13000,'연습','2026-12-03');`;
const counter=async p=>{
 await p.locator('#counterFind').waitFor();
 await p.fill('#counterFind','4511');await p.click('#counterMatches button');
 await p.locator('.counterSource').waitFor();
 assert.match(await p.locator('.counterSource').innerText(),/4,000원/);
 assert.match(await p.locator('.counterSource').innerText(),/대조 1건/);
 assert.match(await p.locator('.counterDue').innerText(),/미납 이어받기/);
 await p.click('[data-fn=previousCounter]');assert.match(await p.locator('.counterPrior').innerText(),/6,000원/);
 assert.equal(await p.locator('.counterPrior .dueCard').count(),2)
};
await launch(async(p,_,root,url)=>{
 const headers={Authorization:'Bearer '+url.hash.slice(1)};
 const api=async(route,body)=>{
  const post=body instanceof FormData?{headers,method:'POST',body}:body?{headers:{...headers,'Content-Type':'application/json'},method:'POST',body:JSON.stringify(body)}:{headers};
  const result=await fetch(url.origin+'/api/'+route,post);assert.equal(result.status,200,route);return result.json()
 };
 headers['X-Desk-Instance']=(await api('state')).instance;
 const apply=async due=>{const q=await api('bridge/file',upload(sql(due),'prior.sql'));return api('bridge/apply',{ticket:q.ticket})};
 await apply(4000);await api('network',{op:'start',address:'127.0.0.1'});
 const {ticket}=await api('network',{op:'invite',counterOnly:true,name:'창구 연습 2'});
 await p.click('[data-fn=refresh]');await p.waitForFunction(()=>S.bridge&&rows('member').length===1&&!document.querySelector('[data-fn=refresh]').disabled);await counter(p);
 assert.equal(await p.locator('.counterPrior [data-fn=carry]').count(),1);
 await p.screenshot({path:'artifacts/counter-source-review.png'});
 await launch(async client=>{
  await client.locator('#layer [name=file]').setInputFiles({name:'example.kdesk',mimeType:'application/json',buffer:Buffer.from(ticket)});
  const submit=async page=>page.click('#layer button[type=submit]');
  await client.check('#layer [type=checkbox]');await submit(client);await counter(client);
  assert.equal(await client.locator('#layer [data-fn=carry]').count(),0);
  assert.match(await client.locator('.counterPrior').innerText(),/담당자/);
  await client.click('#layer footer [data-fn=close]');await client.screenshot({path:'artifacts/counter-source-limited.png',fullPage:true});
  await p.click('.counterPrior [data-fn=carry]');await p.check('#layer [type=checkbox]');await submit(p);
  await p.locator('[data-fn=counterPay]').waitFor();
  assert.equal((await api('state')).rows.filter(r=>r.kind==='ledger').length,0);
  await client.click('[data-fn=refresh]');await client.locator('[data-fn=counterPay]').waitFor();
  assert.match(await client.locator('.counterDue').innerText(),/금강 이월/);
  await client.click('[data-fn=counterPay]');assert.match(await client.locator('#layer').innerText(),/이전 수납분 6,000원/);
  await client.click('[data-quick=all]');await submit(client);
  assert.match(await client.locator('.counterCheck').innerText(),/6,000원/);
  await client.check('[name=confirmed]');await submit(client);await client.locator('.counterComplete').waitFor();
  const cash=(await api('state')).rows.filter(r=>r.kind==='ledger');assert.equal(cash.length,1);assert.equal(cash[0].amount,4000);
  const partial=await api('bridge/file',upload(sql(4000).split('INSERT INTO haengsa')[0],'partial.sql'));
  assert.equal(partial.balanceHolds,1);
  await api('bridge/apply',{ticket:partial.ticket});await p.click('[data-fn=refresh]');
  await p.locator('.dueCard').filter({hasText:'금강 변경'}).waitFor();
  assert.equal(await p.locator('[data-fn=counterPay]').count(),0);
  await p.click('.counterDue [data-fn=detail]');await p.locator('#layer').getByText(/입금을 보류/).first().waitFor();
  assert.equal(await p.locator('#layer [data-fn=reconcile]').count(),0);
  await p.click('#layer footer [data-fn=close]');
  await apply(5500);await p.click('[data-fn=refresh]');await p.locator('.dueCard').filter({hasText:'금강 변경'}).waitFor();
  assert.equal(await p.locator('[data-fn=counterPay]').count(),0);
  await p.setViewportSize({width:390,height:780});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await p.click('.counterSource [data-fn=statement]');await p.locator('#statementResults').waitFor();
  assert.match(await p.locator('#statementResults').innerText(),/원본 대조/);
  console.log('PASS two desks, prior balance held for review, primary carries, limited counter collects exact remainder, later legacy change alerts even after Haeju paid in full');
 },{...options,entry:'--connect'})
},{...options,entry:'--counter'});
