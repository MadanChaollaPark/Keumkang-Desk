import {deskTest,nonce,launchDesk} from './fixture.mjs';
import assert from 'node:assert/strict';
await deskTest(async({api,state,save,command})=>{
 const today=(await state()).today;
 const member=await save({kind:'member',name:'가상 하나'});
 const event=await save({kind:'event',day:today,name:'연습 행사',numberFrom:1,numberTo:10,category:'연등',amount:80000});
 const row=async x=>(await state()).rows.find(r=>r.id===x.id);
 const base={id:member.id,rev:(await row(member)).rev,day:today,method:'현금',amount:80000};
 const enroll={...base,mode:'join',eventId:event.id,eventRev:(await row(event)).rev,paid:30000,intention:'연습'};
 const send=(p,code=200)=>command('counter',p,code);
 await send({...enroll,day:'2001-01-01'},409);await send({...enroll,amount:20000,paid:0},409);
 await send({...enroll,eventRev:0},409);await send({...enroll,rev:0},409);
 await send({...enroll,paid:90000},400);
 const key=nonce();
 const a=await send({...enroll,nonce:key});assert.equal(a.total,2);
 assert((await send({...enroll,nonce:key})).repeated);
 const req=await row(a);assert.equal(req.place,'1');assert.equal(req.intention,'연습');assert.equal(req.link,member.id);
 await send(enroll,409);await send({...enroll,picks:[{id:req.id,rev:req.rev+1}]},409);
 await send({...enroll,picks:[{id:req.id,rev:req.rev}],place:'01'},409);
 const inc={...base,mode:'pay',requestId:a.id,requestRev:req.rev,amount:5000,due:50000};
 await send({...inc,due:55000},409);
 const race=await Promise.all(Array.from({length:20},async()=>{
  try{await send(inc);return 1}catch(e){assert.match(e.message,/got 409/);return 0}
 }));
 assert.equal(race.reduce((a,b)=>a+b,0),1);
 await send({...inc,due:45000,amount:45000});
 const gift={...base,mode:'gift',name:'불전',category:'불전'};
 const g=await row(await send(gift));assert.equal(g.flow,'in');assert.equal(g.amount,80000);
 await send(gift,409);await send({...gift,picks:[{id:g.id,rev:g.rev}]});
 await send({...gift,guest:'둘'},400);await send({...gift,id:'',guest:'둘',amount:7000});
 await send({...inc,id:'',guest:'둘'},409);
 const history=(await state()).rows;
 assert.equal(history.filter(x=>x.kind==='ledger').reduce((n,r)=>n+r.amount,0),247000);
 assert.equal(history.filter(x=>x.kind==='request').length,1);
 console.log('PASS counter member and event versions, automatic number, partial and final payment, duplicate review and atomic 20-way same-balance race');
 await api('network',{op:'start',address:'127.0.0.1'});
 try{
  for(const viewOnly of [true,false]){
   const ticket=(await api('network',{op:'invite',viewOnly,name:viewOnly?'읽기 전용':'실습 창구'})).ticket;
   const client=await launchDesk({lan:true});
   try{
    await client.api('network',{op:'connect',data:ticket});await client.state();
    await client.command('counter',{...gift,amount:5210},viewOnly?403:200)
   }finally{await client.stop()}
  }
 }finally{await api('network',{op:'stop'})}
 const posted=(await state()).rows.filter(r=>r.kind==='ledger'&&r.amount===5210);assert.equal(posted.length,1);
 assert.equal(posted[0].author,'실습 창구');
 console.log('PASS read-only seat refused and paired desk posted with correct operator attribution');
},{lan:true});
