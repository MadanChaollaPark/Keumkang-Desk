import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {launchDesk,nonce,temp,deskTest,upload} from './fixture.mjs';
const opts={folder:temp('confirm-volume-')};
let desk=await launchDesk(opts);
try{
 const {today,instance}=await desk.state(),expected=[],started=Date.now();
 const n=Number(process.argv[2]||5100);
 assert(n>=5100&&n<=15000);
 for(let i=0;i<n;i++){
  const key=nonce();
  await desk.api('counter-watch',{op:'begin',nonce:key});
  let code='A'+String(i+1).padStart(6,'0'),amount;
  // Seed enough retained real operations for multiple comparison pages.
  if(i>=n-512){
   amount=2000+i;
   code=(await desk.save({kind:'ledger',name:'테스트'+i,guest:'모의',amount,flow:'in',day:today,method:'현금'},{nonce:key})).code
  }
  await desk.api('counter-watch',{op:'confirmed',nonce:key,code});
  expected.push({tag:createHash('sha256').update('haeju-counter-v1|'+instance+'|'+key).digest('hex').toUpperCase(),code,amount});
  if(i===n-200){await desk.interrupt();desk=await launchDesk(opts)}
 }
 const a=await desk.api('desk-receipts',{day:today}),last=(await desk.state()).today;
 let all=a.entries;
 if(last!==today)all=all.concat((await desk.api('desk-receipts',{day:last})).entries);
 assert.equal(all.length,5000);assert(a.limited);
 assert.deepEqual(all.map(e=>e.tag),expected.slice(-5000).map(e=>e.tag));
 assert.equal(new Set(all.map(e=>e.tag)).size,5000);
 const verify=async d=>{
  let found=0;
  for(let at=0;at<5000;at+=250){
   const slice=all.slice(at,at+250),tags=slice.map(e=>e.tag);
   const {results}=await d.api('check-receipts',{tags});
   for(let i=0;i<slice.length;i++){
    const goal=expected.at(-5000+at+i);
    assert.equal(results[i].found,!!goal.amount);
    if(results[i].found){
     assert.equal(results[i].code,goal.code);assert.equal(results[i].received,goal.amount);found++
    }
   }
  }
  assert.equal(found,512)
 };
 await verify(desk);
 const password=nonce(),data=await desk.api('backup',{password},200,true);
 await deskTest(async spare=>{
  await spare.api('restore',upload(data,'restored.kdb',{confirm:'yes',password}));
  await spare.state();assert.equal((await spare.api('desk-receipts',{day:today})).entries.length,0);
  await verify(spare)
 });
 console.log('PASS',n,'acknowledgements, abrupt stop, 5000 retained, two sets of 20 comparison pages, 512 exact postings behind 4488 nonmatching fingerprints, independent restore in',Date.now()-started,'ms')
}finally{await desk.stop()}
