// A reference book derived from inputs, never from server totals. Run multiple
// deterministic seeds and compare every active payment after every action.
import {deskTest,launchDesk,nonce,upload,temp} from './fixture.mjs';
import assert from 'node:assert/strict';
const count=Number(process.argv[2]||130),initial=Number(process.argv[3]||1261226);
assert(Number.isInteger(count)&&count>=30&&count<=2500&&Number.isSafeInteger(initial));
let seed=initial>>>0;
function next(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)}
const pick=a=>a[next(a.length)];
const method=()=>pick(['현금','기타','계좌이체','카드']);
const amount=()=>pick([1,5,10,99,1000,23000,100001,999999999999,1+next(999999)]);
let d,day,folder=temp('daybook-'),version=0,denied=0,repeated=0,restored=0,interrupted=0;
let actions=0,now,org;
const cash=new Map(),orders=new Map(),members=[],documents=new Map(),trials=[],seen=new Map(),observed=new Map();
const part=v=>v>0?pick([1,v,1+next(v),Math.max(1,v-1)]):0;
const due=r=>r.amount-[...cash.values()].filter(p=>p.requestId===r.id).reduce((s,p)=>s+p.amount,0);
const ident=r=>({id:r.id,rev:r.rev});
const summary=()=>{
 const t={count:cash.size,income:0n,expense:0n,cashIn:0n,cashOut:0n};
 for(const p of cash.values()){
  const incoming=p.flow==='in';
  t[incoming?'income':'expense']+=BigInt(p.amount);
  if(p.method==='현금')t[incoming?'cashIn':'cashOut']+=BigInt(p.amount)
 }
 return Object.fromEntries(Object.entries(t).map(([k,v])=>[k,typeof v==='bigint'?String(v):v]))
};
const search=(kind,s=now)=>s.rows.filter(r=>r.kind===kind);
const row=id=>now.rows.find(r=>r.id===id);
const assertBook=async()=>{
 now=await d.state();assert.equal(now.version,version);
 assert.equal(search('ledger').length,cash.size);assert.equal(search('request').length,orders.size);
 assert.equal(search('receipt').length,documents.size);
 const index=new Map(now.rows.map(r=>[r.id,r]));assert.equal(index.size,now.rows.length);
 for(const r of now.rows){
  if(seen.has(r.id))assert.equal(r.code,seen.get(r.id));
  if(observed.has(r.code))assert.equal(r.id,observed.get(r.code));
  seen.set(r.id,r.code);observed.set(r.code,r.id)
 }
 for(const [id,expected] of [...cash,...orders,...documents]){
  const val=index.get(id);assert(val);
  for(const [key,value] of Object.entries(expected))assert.deepEqual(val[key],value,key+' of '+val.code+' after step '+actions);
  if(expected.kind==='request')assert(due(expected)>=0)
 }
};
const post=async(route,data,added=1)=>{
 const req={...data,nonce:nonce()};
 const saved=await d.api(route,req);actions++;version+=added;
 assert.equal(saved.version,version);
 trials.push({route,req,id:saved.id});
 now=await d.state();
 return saved.id
};
const reject=async(route,data,status=409)=>{
 const before=version;
 await d.api(route,{nonce:nonce(),...data},status);denied++;
 assert.equal((await d.state()).version,before)
};
const replay=async({route,req,id})=>{
 const result=await d.api(route,req);
 assert(result.repeated&&result.id===id);
 assert.equal((await d.state()).version,version);repeated++
};
const fromParty=()=>next(4)===0?{guest:'방문자 '+actions}:{link:pick(members).id};
const reg=async()=>{
 const party=fromParty(),per=amount(),paid=next(3)===0?0:part(per),how=method();
 const request={kind:'request',name:'접수 '+actions,category:'기도',day,amount:per,...party};
 const client=next(2)===1;
 const id=client?await post('work',{op:'counter',mode:'join',...(party.link?ident(row(party.link)):party),name:request.name,category:request.category,day,amount:per,paid,method:how},paid?2:1):
  await post('save',{op:'save',row:request,day,method:how,paid},paid?2:1);
 orders.set(id,{id,...request});
 if(paid){
  const linked=search('ledger').filter(r=>r.requestId===id);assert.equal(linked.length,1);
  cash.set(linked[0].id,{...party,kind:'ledger',requestId:id,flow:'in',amount:paid,day,method:how,name:request.name})
 }
};
const pay=async r=>{
 const balance=due(r),value=part(balance),how=method();
 const payment={kind:'ledger',name:r.name,requestId:r.id,flow:'in',day,amount:value,method:how};
 const cmd={op:'save',row:payment,requestRev:row(r.id).rev,expectedDue:balance};
 await reject('save',{...cmd,expectedDue:balance+1});
 if(balance<999999999999)await reject('save',{...cmd,row:{...payment,amount:balance+1}});
 const id=r.link&&next(2)?await post('work',{op:'counter',mode:'pay',...ident(row(r.link)),day,requestId:r.id,requestRev:cmd.requestRev,due:balance,method:how,amount:value}):await post('save',cmd);
 cash.set(id,{...payment,guest:r.guest,link:r.link});
 await reject('save',cmd);
 await reject('save',{op:'save',row:{...row(r.id),link:null,guest:'다른 신청자'}})
};
const bookMoney=async()=>{
 const expense=next(3)===0,party=fromParty();
 const item={kind:'ledger',...party,name:'수지 '+actions,amount:amount(),flow:expense?'out':'in',day,method:method(),category:expense?'공양비':'시주'};
 const id=!expense&&next(2)?await post('work',{op:'counter',mode:'gift',...(party.link?ident(row(party.link)):party),day,name:item.name,amount:item.amount,category:item.category,method:item.method}):
   await post('save',{op:'save',row:item});
 cash.set(id,item);
 await reject('save',{op:'save',row:item})
};
const issue=async p=>{
 const payment=row(p),owner=payment.link?ident(row(payment.link)):{name:payment.guest};
 const command={op:'issueReceipt',...owner,originRev:org.rev,picks:[ident(payment)],category:'시주금',amount:payment.amount};
 const id=await post('work',command);
 documents.set(id,{kind:'receipt',amount:payment.amount,receiptLines:[p],state:'issued',link:payment.link,printCount:0});
 await reject('save',{op:'void',row:payment,reason:'발급 중'});
 await reject('work',command);
 await post('work',{op:'printReceipt',...ident(row(id))});
 documents.get(id).printCount++
};
const issued=()=>[...documents].filter(([,r])=>r.state==='issued').map(([id])=>id);
const cancel=async id=>{
 await post('work',{op:'cancelReceipt',...ident(row(id)),reason:'확인서 정정'});
 documents.get(id).state='cancelled'
};
const voidEntry=async id=>{
 const original=row(id);
 await post('save',{op:'void',row:original,reason:'취소 연습'});
 (original.kind==='ledger'?cash:orders).delete(id);
 await reject('save',{op:'void',row:original,reason:'취소 연습'})
};
const amend=async r=>{
 const original=row(r.id),paid=r.amount-due(r);
 if(paid>0)await reject('save',{op:'save',row:{...original,amount:paid-1}},400);
 const value=Math.min(999999999999,paid+amount());
 await post('save',{op:'save',row:{...original,amount:value,note:'정정'}});
 r.amount=value;
 await reject('save',{op:'save',row:original})
};
const protectedIds=()=>new Set(issued().flatMap(id=>documents.get(id).receiptLines));
async function verifyRecovery(abrupt=false){
 const password=nonce(),old=now.instance;
 if(abrupt){await d.interrupt();interrupted++}
 else{
  const bytes=await d.api('backup',{password},200,true);
  await d.stop();folder=temp('daybook-restore-');
  await deskTest(async h=>{
   const report=await h.api('restore',upload(bytes,'reference.kdb',{password}));
   assert(report.protectedRequests===trials.length);
   await h.api('restore',upload(bytes,'reference.kdb',{password,confirm:'yes',fingerprint:report.fingerprint}))
  },{folder});
  restored++
 }
 d=await launchDesk({folder});await assertBook();
 assert.equal(now.instance===old,abrupt);
 for(const tr of [trials[0],trials.at(-1),pick(trials)])await replay(tr)
}
async function close(reopen){
 if(!cash.size)await bookMoney();
 const totals=summary();
 const check={op:'closeLedger',day,rev:version,totals};
 await reject('work',{...check,totals:{...totals,expense:String(BigInt(totals.expense)+1n)}});
 const id=await post('work',check);
 const saved=row(id);assert.deepEqual(saved.closed,totals);
 await reject('save',{op:'save',row:{kind:'ledger',flow:'in',amount:100,name:'마감 후',day}});
 await reject('save',{op:'void',row:row(pick([...cash.keys()])),reason:'마감 이후 변경'});
 await verifyRecovery();
 assert.deepEqual(row(id).closed,totals);
 if(reopen)await post('work',{op:'reopenLedger',...ident(row(id)),reason:'추가 확인'})
}
try{
 d=await launchDesk({folder});now=await d.state();day=now.today;
 org= row(await post('save',{op:'save',row:{kind:'office',name:'검증 전용'}}));
 for(let i=0;i<9;i++)members.push(row(await post('save',{op:'save',row:{kind:'member',name:'가상 '+i}})));
 for(let j=0;j<count;j++){
  const open=[...orders.values()].filter(r=>due(r)>0);
  const empty=[...orders.values()].filter(r=>due(r)===r.amount);
  const blocked=protectedIds(),free=[...cash.keys()].filter(id=>!blocked.has(id)),income=free.filter(id=>cash.get(id).flow==='in');
  const x=next(100);
  if(x<23)await reg();
  else if(x<43&&open.length)await pay(pick(open));
  else if(x<57)await bookMoney();
  else if(x<66&&free.length)await voidEntry(pick(free));
  else if(x<72&&empty.length)await voidEntry(pick(empty).id);
  else if(x<82&&income.length)await issue(pick(income));
  else if(x<89&&blocked.size)await cancel(pick(issued()));
  else if(x<94&&orders.size)await amend(pick([...orders.values()]));
  else await reg();
  await assertBook();
  if(j%5===1)await replay(pick(trials));
  if(j%65===17)await verifyRecovery(true);
  if(j%110===60)await close(true)
 }
 await close(false);
 for(const trial of trials.filter((v,i)=>i%7===0))await replay(trial);
 await assertBook();
 console.log('PASS independent daybook '+JSON.stringify({initial,steps:count,actions,denied,repeated,interrupted,restored,version,orders:orders.size,documents:documents.size,totals:summary()}))
}finally{if(d)await d.stop()}
