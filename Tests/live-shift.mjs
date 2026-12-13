// A sustained mixed Windows shift. Only synthetic records and loopback.
// Usage: node Tests/live-shift.mjs 20 30  (20 rounds, 30 seconds apart).
import {withMaria} from './maria-fixture.mjs';
import {launchDesk,deskTest,nonce,upload,temp} from './fixture.mjs';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rounds=Number(process.argv[2]||3),spacing=Number(process.argv[3]||0);
assert(Number.isInteger(rounds)&&rounds>=2&&rounds<=60);
assert(Number.isInteger(spacing)&&spacing>=0&&spacing<=60);
const alt=process.env.HAEJU_ALT_DESK||process.env.EXE,begin=Date.now(),password=nonce();
const progress=(state,counts)=>console.log(JSON.stringify({state,seconds:Math.round((Date.now()-begin)/1000),...counts}));
const work=async tasks=>{
 const values=await Promise.allSettled(tasks);
 for(const item of values)if(item.status==='rejected')throw item.reason;
 return values.map(v=>v.value);
};
let snapshot,after;
const code=i=>'L'+String(i+1).padStart(3,'0');
await withMaria(async({query,seed,client})=>{
 const folder=temp('live-shift-');seed(folder);
 const file=path.join(folder,'fixture.ini');
 fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('[local]','[DB]'));
 query(Array.from({length:20},(_,i)=>`
 INSERT INTO sindo1(mcode,daeju) VALUES ('${code(i)}','접수${i+1}연습');
 INSERT INTO sindo2(mcode,rcode,irum,famiry) VALUES ('${code(i)}','01','접수${i+1}연습','본인');`).join('\n'));
 const main=await launchDesk({folder,lan:true}),all=[main],handles=new Map();
 try{
  const {offer}=await main.api('bridge/check',{installed:true});
  const {live}=await main.api('bridge/live-open',{ticket:offer.ticket,confirmRisk:true});
  const view=await main.api('bridge/live-preview',{id:live.id});
  await main.api('bridge/apply',{ticket:view.ticket});
  const starting=await main.state();
  await main.api('network',{op:'start',address:'127.0.0.1'});
  for(let start=1;start<20;start+=4){
   await work(Array.from({length:Math.min(4,20-start)},async(_,i)=>{
    const n=i+start;
    const desk=await launchDesk({lan:true,exe:n%2?alt:process.env.EXE});all[n]=desk;
    const {ticket}=await main.api('network',{op:'invite',name:'원본 대조 연습 '+n});
    await desk.api('network',{op:'connect',data:ticket});await desk.state();
   }))
  }
  const peers=(await main.api('status')).network.peers;
  assert.equal(peers.length,19);
  const share=async on=>main.api('bridge/live-share',{id:live.id,desks:on?peers.map(x=>x.id):[],confirm:on});
  async function permit(){
   await share(true);handles.set(main,live.id);
   await work(all.slice(1).map(async desk=>{
    const {live:access}=await desk.api('live-desk',{mode:'status'});
    assert(access.id!==live.id&&access.id!==handles.get(desk));
    handles.set(desk,access.id);
   }));
   assert.equal(new Set(handles.values()).size,20);
  }
  await permit();
  const start=Date.now();let reads=0,payments=0,total=0,worst=0;
  for(let r=0;r<rounds;r++){
   await delay(Math.max(0,start+r*spacing*1000-Date.now()));
   if(r===Math.floor(rounds/2)){
    await share(false);
    await work(all.slice(1).map(d=>d.api('live-desk',{mode:'number',id:handles.get(d),term:'001'},409)));
    await permit();
   }
   const now=Date.now(),balance=2000+r,income=10000-balance;
   query('START TRANSACTION; UPDATE haengsa SET misu='+balance+'; UPDATE suib SET keum='+income+'; COMMIT;');
   const s=await main.state();
   const jobs=all.flatMap((desk,i)=>{
    const lookup=async()=>{
     const request=data=>desk.api(i?'live-desk':'bridge/live-find',{id:handles.get(desk),...data});
     const result=await request([{mode:'phone',term:'0101'},{mode:'number',term:'001'},{mode:'name',term:'연습구름'},{mode:'spirit',term:'연습영가'}][(r+i)%4]);
     const hit=result.groups.flatMap(g=>g.rows).find(x=>x.mcode==='001');assert(hit);
     const detail=await request({mode:'family',pick:hit.pick});
     assert.equal(Number(detail.groups.find(g=>g.table==='haengsa').rows[0].misu),balance);
     assert.equal(Number(detail.groups.find(g=>g.table==='suib').rows[0].keum),income);
     for(const v of [client.password,client.user,client.database,client.server,'010-0000-0101'])assert(!JSON.stringify([detail,result]).includes(v));
     reads+=2;
    };
    const posting=async()=>{
     const member=s.rows.find(x=>x.external==='sindo:'+code(i)+'/01');assert(member);
     const paid=(i+1)*100;
     const action={nonce:nonce(),id:member.id,rev:member.rev,mode:'join',day:s.today,category:'기도',name:'동시 접수 연습 '+(r+1),method:'현금',amount:paid,paid};
     const receipt=await desk.command('counter',action);assert(receipt.code);
     assert((await desk.command('counter',action)).repeated);
     payments++;total+=paid;
    };
    return [lookup(),posting()]
   });
   await work(jobs);
   const state=await main.state(),ledgers=state.rows.filter(row=>row.kind==='ledger');
   assert.equal(state.bridge.at,starting.bridge.at);
   assert.equal(ledgers.length,payments);assert.equal(ledgers.reduce((n,row)=>n+row.amount,0),total);
   assert.equal(query('SELECT COUNT(*) FROM suib'),'1');assert.equal(query('SELECT keum FROM suib'),String(income));
   await work(all.slice(1).map(async desk=>{
    assert.equal((await desk.state()).version,state.version);
    assert(!fs.existsSync(path.join(desk.folder,'source.dpapi')));
   }));
   worst=Math.max(worst,Date.now()-now);
   progress('round',{round:r+1,reads,payments,total,worst});
  }
  assert.equal(reads,40*rounds);assert.equal(payments,20*rounds);assert.equal(total,21000*rounds);
  await main.api('bridge/live-close',{id:live.id});
  for(const desk of all.slice(1))assert(!(await desk.api('live-desk',{mode:'status'})).live);
  after=await main.state();
  snapshot=await main.api('backup',{password},200,true);
  progress('PASS simultaneous lookup and payment retries, reapproval, no write-back',{reads,payments,total,worst});
 }finally{await work(all.filter(Boolean).map(d=>d.stop()))}
},{disableTls:true});
await deskTest(async d=>{
 const file=extra=>upload(snapshot,'reopen.kdb',{password,...extra});
 const check=await d.api('restore',file());
 await d.api('restore',file({confirm:'yes',fingerprint:check.fingerprint}));
 assert.deepEqual((await d.state()).rows,after.rows);
 const status=await d.api('status');assert(!status.bridgeOptions.live&&!status.bridgeOptions.saved&&!status.network.hosting);
 progress('PASS restored every row without live permissions',{rows:after.rows.length});
},{exe:alt});
