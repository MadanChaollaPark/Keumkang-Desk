import {launchDesk,nonce,temp} from './fixture.mjs';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
const probe=createServer();
await new Promise(ok=>probe.listen(0,'127.0.0.1',ok));
const port=probe.address().port;await new Promise(ok=>probe.close(ok));
const host={folder:temp('counter-proof-main-'),lan:true,port},station={folder:temp('counter-proof-client-'),lan:true,port};
let main=await launchDesk(host),desk;
try{
 const day=(await main.state()).today;
 const m=await main.save({kind:'member',name:'접수확인테스트'});
 const member=(await main.state()).rows.find(r=>r.id===m.id);
 await main.api('network',{op:'start',address:'127.0.0.1'});
 const invite=await main.api('network',{op:'invite',name:'창구 2'});
 desk=await launchDesk(station);
 await desk.api('network',{op:'connect',data:invite.ticket});const s=await desk.state();
 const key=nonce(),other=nonce();
 const mark=(op,params={},code=200)=>desk.api('counter-watch',{op,nonce:key,...params},code);
 const status=async()=> (await desk.api('status')).counterWatch;
 const lookup=()=>desk.command('lookupCounter',{nonce:key});
 await mark('begin',{nonce:'invalid'},400);await mark('begin');await mark('begin');
 await mark('begin',{nonce:other},409);await mark('dismiss',{},400);
 assert.equal((await lookup()).found,false);
 const entry={mode:'join',day,id:m.id,rev:member.rev,method:'현금',category:'기도',name:'시범 접수',amount:65000,paid:24000,nonce:key};
 const saved=await desk.command('counter',entry);
 const initial=await main.state();
 const money=initial.rows.find(r=>r.kind==='ledger');
 assert(money.id);assert.equal(initial.rows.length,3);
 assert.equal((await main.api('status')).counterWatch,undefined);
 const brief=await status();assert(brief.pending);assert.equal(brief.book,s.instance);assert.equal(brief.nonce,key);
 assert(!JSON.stringify(brief).includes('접수확인테스트'));assert(!JSON.stringify(brief).includes('24000'));
 // Stop both test processes without acknowledging the browser response.
 await desk.interrupt();await main.interrupt();
 main=await launchDesk(host);desk=await launchDesk(station);
 assert.deepEqual(await status(),brief);
 const result=await lookup();
 assert.equal(result.found,true);assert.equal(result.id,saved.id);assert.equal(result.paymentId,money.id);
 assert.equal(result.paymentCode,money.code);assert.equal(result.received,24000);assert(!result.cancelled);
 assert.equal((await desk.command('counter',entry)).repeated,true);
 assert.equal((await main.state()).version,initial.version);
 await mark('confirmed');assert.equal((await status()).pending,false);
 await mark('begin',{nonce:other});await mark('confirmed',{},409);
 assert.equal((await desk.command('lookupCounter',{nonce:other})).found,false);
 await mark('dismiss',{nonce:other,reviewed:true});assert.equal(await status(),undefined);
 await main.api('save',{op:'void',nonce:nonce(),row:money,reason:'시험 수납 정정'});
 const later=await lookup();assert.equal(later.cancelled,true);assert.equal(later.received,24000);
 assert.equal((await main.state()).version,initial.version+1);
 console.log('PASS two abrupt process stops, pending check survives, no personal data on local marker, recovered registration and payment IDs, stale tabs blocked, void detected, read-only lookup creates no charge');
}finally{
 if(desk)await desk.stop().catch(()=>{});
 await main.stop().catch(()=>{})
}
