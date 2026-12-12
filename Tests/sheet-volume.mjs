// Prove that the first row is also held when the contradictory record comes at the very end.
import assert from 'node:assert/strict';
import {deskTest,upload} from './fixture.mjs';
await deskTest(async ({api,state})=>{
 const n=75000,header='신도번호,이름,휴대전화\r\n';
 const top=Array.from({length:n},(_,i)=>i+',연습'+i+',010'+String(i).padStart(8,'0'));
 const tail=Array.from({length:n},(_,i)=>(n-1-i)+',다른이름'+i+',');
 const full=header+top.join('\r\n')+'\r\n'+tail.join('\r\n'),t=Date.now();
 const p=await api('import',upload(full,'large.csv'));
 assert.equal(p.total,0);assert.equal(p.held,2*n);assert.equal(p.skip,0);
 assert.equal(p.omitted.length,1);const a=p.omitted[0].lines;
 assert.equal(a.length,2*n);assert.equal(a[0],2);assert.equal(a.at(-1),2*n+1);
 await api('import',upload(full+'\r\n추가,넘침,','overflow.csv'),400);
 assert.equal((await state()).rows.length,0);
 console.log('PASS all 150,000 contradictory rows held including first and last, cap applied at 150,001, no partial writes in '+(Date.now()-t)+' ms');
});
