// Run with Tests/Verify-Transition.ps1. Uses synthetic fixtures on loopback only.
// Stop the disposable MariaDB during a refresh. Every desk must retain a coherent view.
import {withMaria} from './maria-fixture.mjs';
import {deskTest,upload,nonce} from './fixture.mjs';
import {setTimeout as pause} from 'node:timers/promises';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
const settings={lan:true},EXE=process.env.EXE,ALT=process.env.HAEJU_ALT_DESK;
const start=Date.now(),size=14000,speeds=['blocked',0,6,18,35,80,150,400,'complete'];
const log=(event,extra={})=>console.log(JSON.stringify({event,seconds:(Date.now()-start)/1000,...extra}));
let complete=0,stopped=0,copies=0,unsettled=0,restored=0;
for(let i=0;i<speeds.length;i++){
 const ms=speeds[i],exe=i%2?ALT:EXE,other=i%2?EXE:ALT;
 let archive,rows;
 await deskTest(async d=>await deskTest(async customer=>{
  const begin=(await d.state()).today;
  let initial,backup,pending,who,observed,done=false;
  await withMaria(async({client,query,pin,dump,blockRead})=>{
    assert.equal(client.server,'127.0.0.1');
    query('ALTER TABLE suib ADD COLUMN suji INT NOT NULL DEFAULT 1, ADD COLUMN del_gb TINYINT NOT NULL DEFAULT 1');
    const p=await d.api('bridge/preview',{...client,pin});
    assert.equal(p.total,6);assert.equal(p.proof.due,'4000');
    await d.api('bridge/apply',{ticket:p.ticket,remember:true});
    initial=await d.state();assert.equal(initial.rows.length,6);assert(!initial.sourceAttention);
    await d.api('network',{op:'start',address:'127.0.0.1'});
    const {ticket}=await d.api('network',{op:'invite',name:'매표연습',counterOnly:true,maskContacts:true});
    await customer.api('network',{op:'connect',data:ticket});
    const first=await customer.state();who=first.rows.find(r=>r.name==='연습구름'&&r.kind==='member');
    assert(who.id);assert(!JSON.stringify(first).includes('010-0000-0101'));
    // A completed, point-in-time backup made by the fixture's owner.
    query("START TRANSACTION; UPDATE suib SET keum=7250; UPDATE haengsa SET misu=2750;"+
          "INSERT INTO sindo2(mcode,rcode,irum,birum) SELECT CONCAT('S',LPAD(seq,5,'0')),'01',CONCAT('가상',seq),'연습' FROM seq_1_to_"+size+"; COMMIT;");
    backup=gzipSync(dump(Boolean(i%2)));
    const hold=ms==='blocked'?await blockRead():null;
    pending=d.api('bridge/refresh',{}).then(data=>{done=true;return{data}},err=>{
     done=true;
     assert(![client.user,client.password,pin,client.database].some(s=>err.message.includes(s)));
     assert.match(err.message,/expected 200 got 50[34]/);return {interrupted:true};
    });
    // Include one fully completed preview as a reference even on slow machines.
    if(hold)await hold.interrupt();
    else if(ms==='complete')await pending;
    else await pause(ms);
    observed=!done;
    // Every timing case other than 'blocked' uses a normal fixture shutdown.
  },{tls:true});
  const result=await pending;
  if(ms==='blocked')assert(result.interrupted,'The interrupted read returned a preview');
  if(observed)unsettled++;
  if(result.interrupted){stopped++;assert((await customer.state()).sourceAttention)}
  else{
    complete++;assert.equal(result.data.total,size+6);assert.equal(result.data.proof.due,'2750');assert.equal(result.data.proof.income,'7250');
    await d.api('bridge/cancel',{ticket:result.data.ticket});
  }
  const before=await d.state();assert.deepEqual(before.rows,initial.rows);assert.equal(before.version,initial.version);
  await d.api('bridge/refresh',{},503);
  const failed=await customer.state();
  assert(failed.sourceAttention);assert.equal(failed.rows.length,6);
  const preview=await d.api('bridge/file',upload(backup,'backup_2026년12월14일.sql.gz'));
  assert.equal(preview.total,6+size);assert.equal(preview.proof.due,'2750');assert.equal(preview.proof.income,'7250');
  assert((await customer.state()).sourceAttention);
  const local={nonce:nonce(),mode:'join',name:'새 업무 '+i,id:who.id,rev:who.rev,day:begin,amount:30000,paid:1000+i,category:'기도',method:'현금'};
  const a=await customer.command('counter',local);assert((await customer.command('counter',local)).repeated);
  const applied=await d.api('bridge/apply',{ticket:preview.ticket,checkedDate:true,recheck:true});
  assert(applied.result.rechecked);copies++;
  const after=await d.state();
  assert(!after.sourceAttention);assert.equal(after.rows.length,8+size);
  assert(!after.rows.find(r=>r.id===who.id).deleted);
  assert.equal(after.rows.find(r=>r.category==='이전 행사').legacyDue,2750);
  assert.equal(after.rows.find(r=>r.category==='이전 회계').amount,7250);
  assert.equal(after.rows.filter(r=>r.kind==='ledger').length,1);
  assert.equal(after.rows.find(r=>r.kind==='ledger').amount,1000+i);
  const mirror=await customer.state();assert(!mirror.sourceAttention);assert.equal(mirror.version,after.version);
  const lookup=await customer.command('lookupCounter',{nonce:local.nonce});assert.equal(lookup.received,local.paid);
  assert.equal(mirror.rows.find(r=>r.id===a.id).name,local.name);
  const password=nonce();archive={password,arr:await d.api('backup',{password},200,true)};
  rows=new Map(after.rows.map(r=>[r.id,r]));
 },{...settings,exe:other}),{...settings,exe});
 await deskTest(async r=>{
   const key=await r.api('restore',upload(archive.arr,'fallback.kdb',{password:archive.password}));
   await r.api('restore',upload(archive.arr,'fallback.kdb',{password:archive.password,confirm:'yes',fingerprint:key.fingerprint}));
   const now=await r.state();assert.equal(now.rows.length,rows.size);
   for(const v of now.rows)assert.deepEqual(v,rows.get(v.id));
   restored++;
 },{exe:other});
 log('round',{ms,complete,stopped,unsettled,copies,restored})
}
assert.equal(copies,speeds.length);assert.equal(restored,speeds.length);assert(stopped>0&&complete>0);
log('PASS',{complete,stopped,unsettled,copies,restored});
