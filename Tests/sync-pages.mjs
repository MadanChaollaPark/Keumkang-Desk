import {deskTest,launchDesk,upload} from './fixture.mjs';
import {createServer} from 'node:net';
import assert from 'node:assert/strict';
const listener=createServer();await new Promise(ok=>listener.listen(0,'127.0.0.1',ok));
const port=listener.address().port;await new Promise(ok=>listener.close(ok));assert(port>=49152);
const size=Number(process.argv[2]||3500),seats=Number(process.argv[3]||1);
assert(Number.isInteger(size)&&size>=2000&&size<=60000&&seats>=1&&seats<=19);
const opts={lan:true,port};
await deskTest(async({api,state,save})=>{
 const mock=Array.from({length:size},(_,i)=>`INSERT INTO sindo2(mcode,rcode,irum,birum,bigo) VALUES ('${i+1}','01','가상인${i}','연습${i}','명부 읽기 성능 시험 전용');`).join('\n');
 const preview=await api('bridge/file',upload(mock,'only-test.sql'));await api('bridge/apply',{ticket:preview.ticket});
 const e=await state();assert.equal(e.rows.length,size);
 await api('state?limit=4001',undefined,400);await api('state?limit=0',undefined,400);
 const memo=await save({kind:'memo',name:'비공개 상담',note:'PRIVATE LOG',link:e.rows[0].id,day:e.today});
 const gone=await save({kind:'member',name:'취소할 연습 신도',phone:'010-0000-4567'});
 await api('network',{op:'start',address:'127.0.0.1'});
 const clients=[];
 try{
  for(let i=0;i<seats;i++){
   const acct=await api('network',{op:'invite',name:'자료 시험'+i});
   const desk=await launchDesk(opts);clients.push(desk);
   await desk.api('network',{op:'connect',data:acct.ticket})
  }
  const first=clients[0];
  const slice=(c,since,limit=2000)=>c.api(`state?limit=${limit}&since=${since}&instance=${since<0?'':e.instance}`);
  let page=await slice(first,-1,13);assert(page.reset&&page.more);
  const seen=new Map();
  for(const r of page.rows)seen.set(r.id,r);
  const x=page.rows[0];
  await save({...x,note:'페이지 사이 변경'});
  const cancel=(await state()).rows.find(r=>r.id===gone.id);
  await save(cancel,{op:'void',reason:'비공개 취소 사유'});
  const created=await save({kind:'member',name:'새로 등록한 연습자'});
  let tombstones=0;
  while(page.more){
   const old=page.version;page=await slice(first,page.version,345);
   assert(!page.reset);assert(page.version>old);
   for(const r of page.rows){
    assert(r.id!==memo.id);
    if(r.deleted){assert.equal(r.id,gone.id);assert(!r.phone&&!r.name&&!r.voidReason);tombstones++;seen.delete(r.id)}
    else seen.set(r.id,r)
   }
  }
  assert.equal(tombstones,1);assert.equal(seen.get(x.id).note,'페이지 사이 변경');
  assert(seen.has(created.id));assert.equal(seen.size,size+1);
  const tail=await slice(first,page.version);assert.equal(tail.rows.length,0);
  console.log('PASS consistent revision cursor while editing, adding and voiding between pages; restricted rows and cancellation details kept off client');
  const start=performance.now();
  const timings=await Promise.all(Array.from({length:20},async(_,i)=>{
   const c=i===0?{api}:clients[(i-1)%clients.length];let p,stored=0,last=-1;
   do{
    p=await slice(c,last);
    assert(p.rows.length<=2000);
    for(const r of p.rows){
     assert(r.rev>last);
     if(r.id===memo.id)assert.equal(i,0);
     if(!r.deleted)stored++;last=r.rev
    }
    last=p.version
   }while(p.more);
   assert.equal(stored,size+1+(i===0?1:0));
   return Math.round(performance.now()-start)
  }));
  console.log(JSON.stringify({state:'PASS',readers:20,processes:seats+1,recordsPerReader:size+1,maxMs:Math.max(...timings),minMs:Math.min(...timings)}));
 }finally{
  await Promise.all(clients.map(x=>x.stop()));await api('network',{op:'stop'})
 }
},opts);
