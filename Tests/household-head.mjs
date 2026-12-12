import {deskTest,upload} from './fixture.mjs';
import assert from 'node:assert/strict';
const example=(address='예시가족',one='',two='.',n1='예시가족',n2='예시가족',role1='',role2='')=>`INSERT INTO sindo1(mcode,daeju,juso) VALUES ('A32','${address}','연습 주소');
INSERT INTO sindo2(mcode,rcode,irum,ox,birum,famiry) VALUES ('A32','001','${n1}','${one}','연습하나','${role1}'),('A32','002','${n2}','${two}','연습둘','${role2}');
INSERT INTO youngga(mcode,num,yirum) VALUES ('A32',87,'모의영가');
INSERT INTO suib(mcode,rcode,num,suji,nalja,keum) VALUES ('A32','001',123,1,'20261214',12000);`;
await deskTest(async({api,state})=>{
 const read=(...args)=>api('bridge/file',upload(example(...args),'head.sql'));
 let p=await read();assert.equal(p.held,0);assert.equal(p.proof.households,1);assert.equal(p.reviewHeads,0);
 await api('bridge/apply',{ticket:p.ticket});
 const check=async(leader,child)=>{
  const rows=(await state()).rows;
  const head=rows.find(x=>x.dharma===leader),other=rows.find(x=>x.dharma===child);
  assert(!head.link);assert.equal(head.relation,'대주');assert.equal(other.link,head.id);
  assert.equal(rows.find(x=>x.kind==='spirit').link,head.id);
  assert.equal(rows.find(x=>x.kind==='history').link,rows.find(x=>x.external==='sindo:A32/001').id);
  assert.equal(rows.length,4)
 };
 await check('연습둘','연습하나');
 p=await read('예시가족','.','');assert.equal(p.updated,3);
 await api('bridge/apply',{ticket:p.ticket});await check('연습하나','연습둘');
 p=await read('예시가족','.','');assert.equal(p.same,4);
 console.log('PASS marked household head wins over name and row order, change of head updates dependents, individual payment remains linked by number');
});
await deskTest(async({api,state})=>{
 const read=(...args)=>api('bridge/file',upload(example(...args),'head.sql'));
 for(const args of [['예시가족','.','.'],['예시가족','',''],['주소대주','','.','다른예시','표시대주']]){
  const p=await read(...args);assert.equal(p.held,1);assert.equal(p.skipped,3);
  assert(p.issues[0].reviewHead);assert.equal(p.reviewHeads,1);assert.equal(p.added,0);
  await api('bridge/apply',{ticket:p.ticket});assert.equal((await state()).rows.length,0);
 }
 const p=await read('주소대주','','.','다른예시','표시대주');
 assert.match(p.issues[0].incoming,/표시대주/);
 await api('bridge/apply',{ticket:p.ticket,accept:[p.issues[0].key]});
 assert.equal((await state()).rows.length,4);
 const h=(await state()).rows.find(x=>x.name==='표시대주');assert(!h.link);
 console.log('PASS duplicate or contradictory head markers hold the entire household until explicit approval');
});
await deskTest(async({api,state})=>{
 const txt=example('예시가족','','','예시가족','예시가족','가족','본인');
 const p=await api('bridge/file',upload(txt,'head.sql'));
 assert.equal(p.held,0);await api('bridge/apply',{ticket:p.ticket});
 assert(!(await state()).rows.find(x=>x.dharma==='연습둘').link);
 console.log('PASS unmarked same-name family resolved by a unique explicit role');
});
