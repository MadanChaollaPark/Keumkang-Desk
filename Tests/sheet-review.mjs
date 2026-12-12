import {deskTest,upload,nonce} from './fixture.mjs';
import {workbook,row} from './sheet-fixture.mjs';
import assert from 'node:assert/strict';
const data=(...records)=>['신도번호,이름,휴대전화,주소',...records].join('\n');
const sample=data('1,연습첫째,010-0000-1234,주소A','2,연습둘째,010-0000-2345,주소B','3,연습셋째,010-0000-3456,주소C');
const expected=p=>p.skip+p.held+p.total;
await deskTest(async d=>{
 const read=(s,code=200,extra={})=>d.api('import',upload(s,Buffer.isBuffer(s)?'명부.xlsx':'명부.csv',extra),code);
 const accept=(s,p,others=false,code=200)=>read(s,code,{fingerprint:p.fingerprint,confirm:'yes',version:p.version,holdOthers:others?'yes':'no'});
 await accept(sample,await read(sample));
 const one=(await d.state()).rows.find(x=>x.external==='csv:1');
 const third=(await d.state()).rows.find(x=>x.external==='csv:3');
 await d.save(third,{op:'void',reason:'연습 삭제'});
 const changed=data(
  '1,연습첫째,01000001234,주소A',                  // safe duplicate
  '1A,연습추가,010-0000-8899,주소A',              // explicit extra
  '3,연습셋째,010-0000-3456,주소C',               // retired ID
  '2,연습둘째,010-0000-2345,새주소',              // changed, no overwrite
  '중복,이전대주,,','중복,다른이름,,',             // hold both sides
  ',동명,없음,',',동명,비공개,',                    // no phone evidence
  '가,연락처충돌,010-0000-5544,주소','나,연락처충돌,+82 10 0000 5544,주소',
  ',두줄,01000007987,',',두줄,010-0000-7987,',
  ',같은이름,1234,',',같은이름,1234,',
  '6,시간없음,,','6,시간없음,,'
 );
 const p=await read(changed);assert.equal(expected(p),16);assert.equal(p.skip,3);assert.equal(p.held,6);assert.equal(p.total,7);
 assert.deepEqual(p.omitted.filter(g=>g.held).flatMap(g=>g.lines).sort((a,b)=>a-b),[4,5,6,7,10,11]);
 assert(!JSON.stringify(p.omitted).includes('연습'));assert(!JSON.stringify(p.omitted).includes('010'));
 await accept(changed,p,false,409);
 await accept(changed+'\n',p,true,400);
 const headers={Authorization:'Bearer '+d.url.hash.slice(1),'X-Desk-Instance':nonce()};
 const reply=await fetch(d.url.origin+'/api/import',{headers,method:'POST',body:upload(changed,'held.csv',{fingerprint:p.fingerprint,confirm:'yes',version:p.version,holdOthers:'yes'})});
 assert.equal(reply.status,409);
 await d.save({kind:'member',name:'동시 편집'});await accept(changed,p,true,409);
 const again=await read(changed);
 const attempts=await Promise.all(Array.from({length:8},async()=>{
  const h={...headers,'X-Desk-Instance':(await d.state()).instance};
  const res=await fetch(d.url.origin+'/api/import',{method:'POST',headers:h,body:upload(changed,'review.csv',{confirm:'yes',version:again.version,fingerprint:again.fingerprint,holdOthers:'yes'})});
  return res.status
 }));
 assert.equal(attempts.filter(c=>c===200).length,1);assert(attempts.every(c=>[200,400,409].includes(c)));
 const {rows}=await d.state();
 assert.deepEqual(rows.find(x=>x.id===one.id),one);
 assert(!rows.some(x=>x.name==='다른이름'||x.name==='이전대주'||x.name==='연락처충돌'));
 assert.equal(rows.filter(x=>x.name==='두줄').length,1);assert.equal(rows.filter(x=>x.name==='동명').length,2);
 assert.equal(rows.filter(x=>x.name==='같은이름').length,2);assert(!rows.some(x=>x.address==='새주소'));
 const cross=await read(data('2,연습첫째,010-0000-1234,주소A'));
 assert.equal(cross.held,1);assert.match(cross.omitted[0].reason,/서로 다른/);
 const book=workbook(row(3,['신도번호','이름'])+row(8,['ABC','테스트'])+row(135,['ABC','확인']));
 const conflict=await read(book);assert.equal(conflict.total,0);assert.deepEqual(conflict.omitted[0].lines,[8,135]);
 const password=nonce(),backup=await d.api('backup',{password},200,true);
 await deskTest(async restored=>{
  await restored.api('restore',upload(backup,'copy.kdb',{confirm:'yes',password}));
  await restored.api('import',upload(changed,'copy.csv'),400);
  assert.equal((await restored.state()).rows.length,rows.length)
 });
 console.log('PASS source numbers, no guesses without full phones, prior deletions, both rows held, actual Excel rows, stale book and preview, 1 of 8 concurrent confirmations and restored history')
});
