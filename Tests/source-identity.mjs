import {deskTest,upload} from './fixture.mjs';
import assert from 'node:assert/strict';
const sql=({serial=true,changed=false,owner=1,extra=false}={})=>{
 const col=serial?'num,':'',n=serial?"'00082',":'';
 return `INSERT INTO sindo1(mcode,daeju) VALUES ('1','모의일'),('2','모의이');
INSERT INTO sindo2(mcode,rcode,irum) VALUES ('1','1','모의일'),('2','1','모의이');
INSERT INTO haengsa (${col}mcode,rcode,hnum,hcode,hsjsno,keum,misu,irum,s_date) VALUES (${n}'${owner}','1',1,'${changed?'510':'120'}','73',10000,${changed?2000:4000},'${owner===1?'모의일':'모의이'}','2026-12-02')${extra?",(82,'2','1',1,'220','74',10000,4000,'모의이','2026-12-01')":''};
INSERT INTO keumcld (${serial?'no,':''}nalja,head,memo) VALUES (${serial?'15,':''}'${changed?'20261225':'20261221'}','모의 일정','${changed?'오후':'오전'}');
INSERT INTO chuck_memo (${serial?'no,':''}mcode,nalja,memo) VALUES (${serial?'7,':''}'1','20261221','${changed?'변경':'초기'} 기원');`;
};
await deskTest(async({api,state,command})=>{
 const read=(options,code=200)=>api('bridge/file',upload(sql(options),'source.sql'),code);
 const apply=p=>api('bridge/apply',{ticket:p.ticket});
 const item=async category=>(await state()).rows.find(r=>r.category===category);
 await apply(await read({serial:false}));
 const initial=(await state()).rows;
 assert.equal(initial.length,5);
 const upgrade=await read();
 assert.equal(upgrade.added,0);assert.equal(upgrade.absent,0);assert.equal(upgrade.updated,3);assert.equal(upgrade.balanceHolds,0);
 assert.deepEqual((await state()).rows,initial);
 await apply(upgrade);
 const original=await item('이전 행사');
 assert.equal(original.external,'haengsa:id/1/82');
 for(const old of initial){
  const current=(await state()).rows.find(r=>r.id===old.id);
  assert.equal(current.code,old.code);assert.equal(current.name,old.name);
 }
 await command('carry',{id:original.id,rev:original.rev,amount:10000,due:4000});
 const p=await read({changed:true});
 assert.equal(p.added,0);assert.equal(p.updated,3);assert.equal(p.absent,0);assert.equal(p.held,0);
 await apply(p);
 const s=await state(),enrollment=await item('이전 행사');
 assert.equal(s.rows.length,6);assert.equal(original.id,enrollment.id);assert.equal(enrollment.place,'510');
 assert.equal(enrollment.legacyDue,2000);assert.equal((await item('이전 일정')).day,'2026-12-25');
 assert.match((await item('이전 축원')).note,/변경/);
 const req=s.rows.find(x=>x.kind==='request');
 assert.equal(req.originId,enrollment.id);assert.notEqual(req.originHash,enrollment.sourceHash);
 await command('carry',{id:enrollment.id,rev:enrollment.rev,amount:10000,due:2000},409);
 const same=await read({changed:true});assert.equal(same.same,5);
 const reassigned=await read({changed:true,owner:2});assert.equal(reassigned.held,1);assert.equal(reassigned.balanceHolds,1);
 await apply(reassigned);
 assert.equal((await item('이전 행사')).link,original.link);assert((await item('이전 행사')).sourceHeld);
 await read({extra:true},400);await read({serial:false},409);
 assert.equal((await state()).rows.length,6);
 console.log('PASS older import adopts original serials in place, renumbered lantern and changed schedule and prayer update once, pending balance requires review, reused owner and missing or duplicate serial guarded');
});
await deskTest(async({api,state})=>{
 const p=await api('bridge/file',upload(sql(),'src.sql'));
 assert.equal(p.added,5);assert.equal(p.warnings.filter(w=>w.includes('고유 번호')).length,0);
 await api('bridge/apply',{ticket:p.ticket});
 const again=await api('bridge/file',upload(sql().replace('00082','82'),'src.sql'));
 assert.equal(again.same,5);
 assert.equal((await state()).rows.filter(r=>r.external.includes(':id/')).length,3);
 console.log('PASS supported optional serial columns preserve identities across textual zero padding');
});
