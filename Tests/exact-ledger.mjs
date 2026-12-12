import {launch} from './run.mjs';
import assert from 'node:assert/strict';
import {nonce,deskTest,upload} from './fixture.mjs';

// Stress integer arithmetic above 2^53 by using valid individual postings
// and comparing the visible sums to an independent integer reference.
const password=nonce();
let copy,total=0n,received=0n,closing;
const group=200;
const display=n=>n.toLocaleString('ko-KR')+'원';
await launch(async(page,errors,root,url)=>{
 page.setDefaultTimeout(35000);
 const headers={Authorization:'Bearer '+url.hash.slice(1),'Content-Type':'application/json'};
 const api=async(route,payload,binary=false)=>{
  const res=await fetch(url.origin+'/api/'+route,{method:payload?'POST':'GET',headers,body:payload&&JSON.stringify(payload)});
  if(!res.ok)throw Error(route+' '+res.status+' '+(await res.text()).slice(0,130));
  return binary?new Uint8Array(await res.arrayBuffer()):res.json()
 };
 const initial=await api('state'),day=initial.today;
 headers['X-Desk-Instance']=initial.instance;
 const save=row=>api('save',{nonce:nonce(),op:'save',row});
 const event=await save({kind:'event',name:'합계 검증',day});
 for(let i=0;i<group;i+=20){
  await Promise.all(Array.from({length:20},(_,j)=>save({kind:'member',name:'금액 연습'+(i+j)})))
 }
 const pre=await api('state'),rev=pre.rows.find(r=>r.id===event.id).rev;
 const members=pre.rows.filter(r=>r.kind==='member').map(r=>({id:r.id,rev:r.rev}));
 for(let i=0;i<51;i++){
  const amount=999999999999-2*i,picks=i===50?members.slice(0,1):members;
  const paid=amount-2;
  await api('work',{nonce:nonce(),op:'enroll',mode:'each',id:event.id,rev,day,amount,paid,paymentDay:day,method:'현금',picks});
  total+=BigInt(amount)*BigInt(picks.length);received+=BigInt(paid)*BigInt(picks.length)
 }
 assert(received>2n**53n&&received%2n===1n);
 const out=await save({kind:'ledger',day,flow:'out',name:'지출 연습',amount:87,method:'카드'});
 const counts={count:10002,income:String(received),expense:'87',cashIn:String(received),cashOut:'0'};
 closing=await api('work',{nonce:nonce(),op:'closeLedger',day,rev:out.version,totals:counts});
 await page.evaluate(async()=>{await sync(true);draw()});
 const cash=await api('handover',{day});assert.equal(cash.totals.cashIn,String(received));assert.equal(cash.closedThrough,day);
 const home=await page.locator('.stat[data-fn=todayLedger] strong').textContent();
 assert.equal(home,display(received));
 await page.click('#nav [data-go=ledger]');
 const stats=async()=>page.locator('#totals .stat strong').allTextContents();
 assert.deepEqual(await stats(),[received,87n,received-87n].map(display));
 await page.click('#nav [data-go=request]');
 assert.deepEqual(await stats(),[total,received,total-received].map(display));
 await page.evaluate(id=>details(id),event.id);
 assert((await page.innerText('#layer')).includes(display(received)));
 copy=await api('backup',{password},true);
 console.log('PASS exact won from 10,001 registration payments above 2^53 across dashboard, requests, event, ledger, subtraction, cash and saved closing: '+received)
},{demo:false,width:1240,height:840});
await deskTest(async d=>{
 const p=await d.api('restore',upload(copy,'exact.kdb',{password}));
 await d.api('restore',upload(copy,'exact.kdb',{password,fingerprint:p.fingerprint,confirm:'yes'}));
 const state=await d.state();
 assert.equal(state.rows.filter(r=>r.kind==='ledger'&&r.flow==='in').reduce((s,r)=>s+BigInt(r.amount),0n),received);
 assert.equal(state.rows.find(r=>r.id===closing.id).closed.income,String(received));
 console.log('PASS 10,002 postings and exact closing after encrypted restore')
})
