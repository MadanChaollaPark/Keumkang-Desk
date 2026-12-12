// Terminate only the synthetic primary, while compound registrations are in
// flight. Check the acknowledged set BEFORE resending anything. This is not
// a power-failure simulator for a drive controller or the Windows filesystem.
import {deskTest,launchDesk,nonce,temp,upload} from './fixture.mjs';
import assert from 'node:assert/strict';
const cycles=Number(process.argv[2]||4),size=Number(process.argv[3]||32);
assert(Number.isInteger(cycles)&&cycles>0&&cycles<=80&&Number.isInteger(size)&&size>=15&&size<=100);
const opts={folder:temp('inflight-'),lan:true};
let primary=await launchDesk(opts),remote,committed=0,uncertain=0,refused=0,paid=0;
const attempts=new Map(),all=new Set();
async function verify(d,done){
 const s=await d.state();
 const regs=s.rows.filter(x=>x.kind==='request'),money=s.rows.filter(x=>x.kind==='ledger');
 assert.equal(s.version,regs.length*2+1);
 assert.equal(money.length,regs.length);
 const map=new Map(regs.map(r=>[r.name,r]));
 assert.equal(map.size,regs.length);
 const byId=new Map(money.map(p=>[p.requestId,p]));
 assert.equal(byId.size,regs.length);
 for(const [name,request] of map){
  const expected=attempts.get(name),p=byId.get(request.id);assert(expected&&p);
  assert.equal(p.amount,expected.paid);assert.equal(p.name,name);assert.equal(p.link,expected.id);
  assert.equal(request.amount,expected.amount);assert.equal(request.link,expected.id);
  assert.equal(request.rev+1,p.rev)
 }
 for(const name of done)assert(map.has(name),'missing acknowledged write');
 return map
}
try{
 const {id}=await primary.save({kind:'member',name:'복구 접수 연습'});
 const {today:day,rows}=await primary.state(),rev=rows[0].rev;
 await primary.api('network',{op:'start',address:'127.0.0.1'});
 const {ticket}=await primary.api('network',{op:'invite',name:'복구 창구',counterOnly:true});
 remote=await launchDesk({lan:true});
 await remote.api('network',{op:'connect',data:ticket});await remote.state();
 for(let cycle=0;cycle<cycles;cycle++){
  const commands=Array.from({length:size},(_,i)=>({
   op:'counter',nonce:nonce(),mode:'join',category:'기도',method:'계좌이체',amount:100000,paid:101+cycle*size+i,
   name:'저장 복구 '+cycle+'-'+i,id,rev,day
  }));
  for(const cmd of commands)attempts.set(cmd.name,cmd);
  // Acknowledgement of one request triggers an interruption while other
  // requests are waiting, replying or in the transaction.
  let stopping,reported=0;
  const stopAfter=1+cycle%7;
  const send=async (cmd,i)=>{
   const result=await (i%2?primary:remote).api('work',cmd);
   reported++;all.add(cmd.name);
   if(reported===stopAfter)stopping=primary.interrupt();
   return result
  };
  const results=await Promise.allSettled(commands.map(send));
  assert(stopping);await stopping;
  for(const x of results)if(x.status==='rejected'){
   assert.match(x.reason.message,/fetch failed|got 503|got 502|terminated|socket|aborted|network/i);
   refused++
  }
  primary=await launchDesk(opts);
  const survived=await verify(primary,all);
  assert.equal((await remote.state()).rows.length,2*survived.size+1);
  for(const cmd of commands){
   const retained=survived.get(cmd.name),ack=all.has(cmd.name);
   const proof=await remote.command('lookupCounter',{nonce:cmd.nonce});
   assert.equal(proof.found,!!retained);
   if(retained){
    committed++;assert.equal(proof.id,retained.id);
    assert.equal(proof.received,cmd.paid);
    if(!ack)uncertain++
   }
   const result=await remote.api('work',cmd);
   assert.equal(!!result.repeated,!!retained);
   if(ack)assert.equal(result.id,retained.id);
   all.add(cmd.name);paid+=cmd.paid
  }
  assert.equal((await verify(primary,all)).size,attempts.size);
  await primary.api('office-check',{})
 }
 assert(refused>0);
 const password=nonce(),copy=await primary.api('backup',{password},200,true);
 await deskTest(async restored=>{
  const report=await restored.api('restore',upload(copy,'interrupted.kdb',{password}));
  await restored.api('restore',upload(copy,'interrupted.kdb',{password,confirm:'yes',fingerprint:report.fingerprint}));
  assert.equal((await verify(restored,all)).size,attempts.size);
  const ledger=(await restored.state()).rows.filter(r=>r.kind==='ledger');
  assert.equal(ledger.reduce((n,r)=>n+r.amount,0),paid);
  for(const cmd of attempts.values())assert((await restored.api('work',cmd)).repeated)
 });
 console.log('PASS in-flight primary interruptions, lost replies, remote proof and same-number retries, no partial registrations or duplicate postings after restore '+JSON.stringify({cycles,size,committedBeforeRetry:committed,unacknowledgedButSaved:uncertain,failedReplies:refused,unique:all.size,paid}))
}finally{
 await remote?.stop();await primary.stop()
}
