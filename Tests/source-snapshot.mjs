// Run with Tests/Verify-Transition.ps1. Uses synthetic fixtures on loopback only.
// Each update changes three linked values in a single transaction. A read must see one set.
import {withMaria} from './maria-fixture.mjs';
import {deskTest,upload,nonce} from './fixture.mjs';
import {setTimeout as pause} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
const total=Number(process.env.HAEJU_ROUNDS||16), extra=Number(process.env.HAEJU_HOMES||2600), start=Date.now();
assert(Number.isInteger(total)&&total>0&&total<=70&&Number.isInteger(extra)&&extra<=15000&&extra>=50);
const say=(event,fields={})=>console.log(JSON.stringify({event,rounds:total,rows:extra+6,seconds:(Date.now()-start)/1000,...fields}));
let localId=null,changes=0,overlapping=0,middle=0,inspections=0,retries=0,copy,last;
await withMaria(async({query,client,pin,dump})=>{
  assert.equal(client.server,'127.0.0.1');
  const account={...client,pin};
  query("ALTER TABLE suib ADD COLUMN suji INT NOT NULL DEFAULT 1, ADD COLUMN del_gb INT NOT NULL DEFAULT 1; UPDATE sindo2 SET birum='일치0' WHERE rcode='01';"+
    "INSERT INTO sindo2(mcode,rcode,irum,birum) SELECT CONCAT('D',LPAD(seq,6,'0')),'01',CONCAT('가상인',seq),'확인용' FROM seq_1_to_"+extra+";");
  const change=()=>{
    const n=++changes;assert(n<3000);
    query("START TRANSACTION; UPDATE sindo2 SET birum='일치"+n+"' WHERE mcode='001' AND rcode='01';"+
      "UPDATE haengsa SET misu="+(4000-n)+" WHERE mcode='001'; UPDATE suib SET keum="+(6000+n)+" WHERE num=10; COMMIT;")
  };
  await deskTest(async d=>{
    const apply=async (plan,from,through)=>{
      assert.equal(plan.total,6+extra);assert.equal(plan.held,0);
      const n=Number(plan.proof.income)-6000;
      assert(n>=from&&n<=through);
      assert.equal(4000-Number(plan.proof.due),n);
      if(n<through)overlapping++;if(n>from&&n<through)middle++;
      await d.api('bridge/apply',{ticket:plan.ticket,checkedDate:true,recheck:true});
      const state=await d.state(),head=state.rows.find(x=>x.external==='sindo:001/01');
      assert.equal(head.dharma,'일치'+n);
      assert.equal(state.rows.find(x=>x.category==='이전 회계').amount,6000+n);
      assert.equal(state.rows.find(x=>x.category==='이전 행사').legacyDue,4000-n);
      assert.equal(state.rows.filter(x=>x.kind==='member').length,extra+2+(localId?1:0));
      if(localId)assert.equal(state.rows.find(x=>x.id===localId).name,'현장 신규회원');
      assert.equal(state.rows.filter(x=>x.kind==='ledger').length,retries);
      assert.equal(state.rows.filter(x=>x.kind==='ledger').reduce((a,b)=>a+b.amount,0),retries*(retries+1)*50);
      inspections++;
      return {head,state};
    };
    const plan=()=>d.api('bridge/preview',account);
    let current=await apply(await plan(),0,0);
    const local=await d.save({kind:'member',name:'현장 신규회원'});
    localId=local.id;
    const localRow=(await d.state()).rows.find(r=>r.id===local.id);
    say('initial');
    for(let j=0;j<total;j++){
      const from=changes;
      let running=true;
      const staged=plan().finally(()=>{running=false});
      await pause(4+2*(j%5));
      change();
      const payment={id:local.id,rev:localRow.rev,nonce:nonce(),day:current.state.today,method:'현금',mode:'join',paid:100*(j+1),amount:50000,name:'청구 확인 '+(j+1),category:'기도'};
      const response=d.command('counter',payment);
      for(let k=0;k<5&&running;k++){await pause(3);if(running)change()}
      const snapshot=await staged;
      assert(snapshot.consistent);
      await response;
      assert((await d.command('counter',payment)).repeated);retries++;
      current=await apply(snapshot,from,changes);
      if((j+1)%10===0)say('round',{j:j+1,changes,overlapping,middle});
    }
    const end=changes;
    current=await apply(await plan(),end,end);
    const complete=await d.api('bridge/file',upload(gzipSync(dump(true)),'backup_2026년12월14일.sql.gz'));
    assert.equal(complete.same,6+extra);assert.equal(complete.added+complete.updated+complete.absent+complete.held,0);
    current=await apply(complete,end,end);
    assert.equal(query("SELECT COUNT(*) FROM suib",true),'1');
    assert.equal(query("SELECT keum FROM suib WHERE num=10",true),String(6000+end));
    const password=nonce();
    copy={password,bytes:await d.api('backup',{password},200,true)};
    last=current.state.rows;
  });
},{tls:true});
await deskTest(async d=>{
 await d.api('restore',upload(copy.bytes,'saved.kdb',{password:copy.password,confirm:'yes'}));
 const rows=(await d.state()).rows;
 assert.equal(rows.length,last.length);
 const wanted=new Map(last.map(r=>[r.id,r]));
 for(const r of rows)assert.deepEqual(wanted.get(r.id),r);
 assert.equal(inspections,total+3);assert(overlapping>0);
 say('PASS',{changes,inspections,overlapping,middle,postings:retries,actualRestored:rows.length})
},{exe:process.env.HAEJU_ALT_DESK});
