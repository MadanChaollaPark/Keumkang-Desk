// Run with Tests/Verify-Transition.ps1. Uses synthetic fixtures on loopback only.
// Two installments against each imported balance. Every connected desk tries at once.
import {deskTest,upload,nonce,launchDesk} from './fixture.mjs';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
const N=Number(process.env.HAEJU_ROUNDS||75),chairs=Number(process.env.HAEJU_SEATS||20),start=Date.now();
assert(Number.isInteger(N)&&N>0&&N<=500&&chairs>=2&&chairs<=20);
const fixture=Array.from({length:N},(_,j)=>{
 const i=j+1;const id='A'+String(i).padStart(4,'0');
 return "INSERT INTO sindo1(mcode,daeju) VALUES('"+id+"','가상신도"+i+"');\n"+
 "INSERT INTO sindo2(mcode,rcode,irum,handphone) VALUES('"+id+"','01','가상신도"+i+"','010-0000-"+String(i).padStart(4,'0')+"');\n"+
 "INSERT INTO haengsa(mcode,rcode,hnum,hcode,hsjsno,keum,misu,irum,s_date) VALUES('"+id+"','01','321','"+i+"','"+i+"',40000,"+(10000+i)+",'가상신도"+i+"','2026-12-02');";
}).join('\n');
const say=(event,extra={})=>console.log(JSON.stringify({event,seconds:(Date.now()-start)/1000,desks:chairs,n:N,...extra}));
let blank,after,amountTotal=0,wins=0,stale=0,retries=0,approved=new Set(),winners=new Set();
const run={lan:true};
await deskTest(async primary=>{
 const p=await primary.api('bridge/file',upload(gzipSync(fixture),'example.sql.gz'));
 assert.equal(p.total,2*N);assert.equal(p.held,0);
 const expected=N*10000+N*(N+1)/2;
 assert.equal(p.proof.due,String(expected));
 await primary.api('bridge/apply',{ticket:p.ticket,checkedDate:true});
 const orig=await primary.state(),legacy=orig.rows.filter(r=>r.category==='이전 행사');
 assert.equal(legacy.length,N);
 for(const row of legacy)await primary.command('carry',{id:row.id,rev:row.rev,amount:row.amount,due:row.legacyDue});
 const before=await primary.state(),req=before.rows.filter(r=>r.kind==='request'),people=new Map(before.rows.filter(r=>r.kind==='member').map(r=>[r.id,r]));
 assert.equal(req.length,N);
 assert(!before.rows.some(r=>r.kind==='ledger'));
 const day=before.today;const desks=[primary];
 await primary.api('network',{op:'start',address:'127.0.0.1'});
 try{
  for(let i=1;i<chairs;i++){
    const limited=i%5!==0;
    const {ticket}=await primary.api('network',{op:'invite',name:'창구 '+(i+1),counterOnly:limited,maskContacts:limited});
    const d=await launchDesk({...run,exe:i%2?process.env.HAEJU_ALT_DESK:process.env.EXE});desks.push(d);
    await d.api('network',{op:'connect',data:ticket});
    const data=await d.state();
    assert.equal(data.rows.filter(r=>r.kind==='request').length,N);
    if(limited)assert(!JSON.stringify(data).includes('010-0000-'));
  }
  say('ready');
  const collect=async (due,amount,r,person,offset)=>{
    const jobs=Array.from({length:chairs},(_,j)=>{
      const i=(j+offset)%chairs,d=desks[i];
      const requestRev=r.rev,method='현금',key=nonce();
      const row={kind:'ledger',name:r.name,day,flow:'in',requestId:r.id,method,amount};
      const pay={mode:'pay',day,id:person.id,rev:person.rev,requestId:r.id,requestRev,due,method,amount,nonce:key};
      const execute=()=>i%5!==0?d.command('counter',pay):d.save(row,{requestRev,expectedDue:due,nonce:key});
      return {execute,seat:i};
    });
    const results=await Promise.allSettled(jobs.map(x=>x.execute()));
    const success=results.filter(x=>x.status==='fulfilled');
    assert.equal(success.length,1);
    const winner=jobs[results.findIndex(x=>x.status==='fulfilled')];winners.add(winner.seat);
    assert(!approved.has(success[0].value.id));approved.add(success[0].value.id);
    assert(results.filter(x=>x.status==='rejected').every(x=>x.reason.message.includes('got 409')));
    wins++;stale+=chairs-1;amountTotal+=amount;
    const ret=await winner.execute();assert(ret.repeated);assert.equal(ret.id,success[0].value.id);retries++;
  };
  for(let i=0;i<req.length;i++){
    const r=req[i],person=people.get(r.link),due=r.amount-r.openingPaid;
    assert(person);assert(due>10000&&due<=10000+N);
    await collect(due,1000,r,person,i);
    await collect(due-1000,due-1000,r,person,i+3);
    if(i%25===24)say('block',{completed:i+1,wins,stale,retries});
  }
  const state=await primary.state();
  assert.equal(wins,2*N);assert.equal(stale,2*N*(chairs-1));assert.equal(amountTotal,expected);
  const ledger=state.rows.filter(r=>r.kind==='ledger');
  assert.equal(ledger.length,2*N);assert.equal(ledger.reduce((n,r)=>n+r.amount,0),expected);
  assert(ledger.every(x=>approved.has(x.id)));
  for(const r of req){
    const linked=ledger.filter(x=>x.requestId===r.id);
    assert.equal(linked.length,2);assert(linked.every(x=>x.link===r.link));
    assert.equal(linked[0].amount+linked[1].amount+r.openingPaid,r.amount);
  }
  await Promise.all(desks.map(async d=>{
    const s=await d.state();
    assert.equal(s.version,state.version);
    assert.equal(s.rows.filter(r=>r.kind==='ledger').reduce((n,r)=>n+r.amount,0),expected);
  }));
  const pw=nonce();blank={pw,copy:await primary.api('backup',{password:pw},200,true)};after=new Map(state.rows.map(r=>[r.id,r]));
 }finally{
  await Promise.allSettled(desks.slice(1).map(d=>d.stop()));
  await primary.api('network',{op:'stop'});
 }
},run);
await deskTest(async d=>{
 const preview=await d.api('restore',upload(blank.copy,'reconcile.kdb',{password:blank.pw}));
 await d.api('restore',upload(blank.copy,'reconcile.kdb',{password:blank.pw,confirm:'yes',fingerprint:preview.fingerprint}));
 const data=await d.state();assert.equal(data.rows.length,after.size);
 for(const r of data.rows)assert.deepEqual(r,after.get(r.id));
 say('PASS',{wins,stale,retries,amountTotal,restored:data.rows.length,distinctWinners:winners.size});
},{exe:process.env.HAEJU_ALT_DESK});
