// SQL here belongs solely to the disposable fixture owner. The real reader has SELECT only.
import {withMaria} from './maria-fixture.mjs';
import {temp,deskTest} from './fixture.mjs';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';
function installation(seed,folder){
 seed(folder);
 const file=path.join(folder,'fixture.ini');
 fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('[local]','[DB]'));
}
const rows=(page,key)=>page.groups.find(g=>g.table===key)?.rows;
await withMaria(async({seed,query,client})=>{
 const folder=temp('find-');installation(seed,folder);
 query(`
 ALTER TABLE sindo2 CONVERT TO CHARACTER SET euckr;
 UPDATE sindo2 SET handphone='(010) 0000-0199',bigo='PRIVATE NOTE' WHERE rcode='01';
 ALTER TABLE sindo1 ADD phone1 varchar(24);
 UPDATE sindo1 SET phone1='042-000-1234';
 INSERT INTO sindo1(mcode,daeju) VALUES ('1','다른가구'),('012','다른나무');
 INSERT INTO sindo2(mcode,rcode,irum,birum,handphone) VALUES ('1','01','다른가구','해주','010-9999-3299'),('012','01','다른나무','길','010-0000-4444');
 ALTER TABLE suib ADD del_gb tinyint DEFAULT 1,ADD suji int DEFAULT 1;
 INSERT INTO suib(mcode,num,nalja,keum,suji,del_gb) VALUES ('001',11,'2025-05-05',41000,2,1),('001',12,'2026-12-16',7500,1,2),
 ('001',13,'2026-11-12',100,2,NULL),('1',14,'2026-12-01',47000,1,1);
 CREATE TABLE sunab(mcode varchar(20),hnum varchar(20),irum varchar(50),keum int,misu int,ibkeum int,hsjsno varchar(20));
 INSERT INTO sunab VALUES ('001','012','연습구름',10000,4000,6000,'1001');
 `);
 await deskTest(async({api,state})=>{
  const before=await state();
  const start=async scope=>{
   const check=await api('bridge/check',{installed:true,scope});
   const opened=await api('bridge/live-open',{ticket:check.offer.ticket,confirmRisk:true});
   assert(opened.live,opened.check.message);return opened.live.id
  };
  let id=await start('all');
  const ask=(mode,term,status=200,pick)=>api('bridge/live-find',{id,mode,term,pick},status);
  const family=(pick,status=200)=>ask('family','1',status,pick);
  for(const [mode,term] of [['name',''],['name','김'],['spirit','천'],['number',' '],['phone','42'],['phone','1a00'],['anything','연습'],['name','z'.repeat(70)]])await ask(mode,term,400);
  for(const term of ["' OR 1=1",'%_',"'--",'ZZZ'])assert.equal((await ask('name',term)).groups.flatMap(g=>g.rows).length,0);
  await family('invented',409);
  const found=await ask('name','정진');
  assert(found.legacy&&found.consistent&&found.at);
  const match=rows(found,'sindo2')[0];assert.equal(match.mcode,'001');assert.equal(match.handphone,'0199');
  assert(!JSON.stringify(found).includes('연습하늘'));
  const card=await family(match.pick);
  for(const g of card.groups)for(const row of g.rows)assert.equal(row.mcode,'001');
  assert.equal(rows(card,'sindo2').length,2);assert.equal(rows(card,'youngga')[0].yirum,'연습영가');
  assert.equal(rows(card,'haengsa')[0].h_title,'연습등');
  assert.equal(rows(card,'sunab')[0].ibkeum,'6000');
  assert.deepEqual(rows(card,'suib').map(r=>r.del_gb),['2','1','','1']);
  for(const x of [client.database,client.user,client.password,client.server,'다른가구','연습동','PRIVATE NOTE','EXCLUDED-DATA','010-0000','UNSELECTED-FIELD','(010)'])assert(!JSON.stringify([found,card]).includes(x));
  query("UPDATE haengsa SET misu=1000 WHERE mcode='001';");
  assert.equal(rows(await family(match.pick),'haengsa')[0].misu,'1000');
  query("UPDATE sindo2 SET irum='바뀐이름' WHERE mcode='001' AND rcode='01'");
  await family(match.pick,409);
  assert.equal(rows(await ask('phone','0199'),'sindo2')[0].irum,'바뀐이름');
  assert.equal(rows(await ask('phone','1234'),'sindo1')[0].daeju,'연습구름');
  const spirit=rows(await ask('spirit','연습영가'),'youngga')[0];
  assert.equal(rows(await family(spirit.pick),'sindo2').length,2);
  const exact=rows(await ask('number','1'),'sindo2');assert.equal(exact.length,1);assert.equal(exact[0].mcode,'1');
  await family(spirit.pick,409);
  assert.deepEqual(await state(),before);
  console.log('PASS direct server search, Korean cross-encoding, limited fields, exact household, phone endings, updated payments, changed selection held');
  const old=id;
  id=await start('people');
  await api('bridge/live-find',{id:old,mode:'name',term:'연습'},409);await family(exact[0].pick,409);
  const one=async()=>family(rows(await ask('number','001'),'sindo2')[0].pick);
  assert.deepEqual((await one()).groups.map(g=>g.table),['sindo1','sindo2','youngga']);
  id=await start('desk');
  const service=await one();assert(!rows(service,'suib'));assert.equal(rows(service,'haengsa').length,1);
  id=await start('year-2026');
  const selected=rows(await one(),'suib');
  assert.equal(selected.length,3);assert(selected.every(r=>r.nalja.startsWith('2026')));
  query("INSERT INTO hmaster VALUES ('012','중복',3000)");
  assert.equal(rows(await one(),'haengsa')[0].h_title,undefined);
  query('ALTER TABLE youngga ENGINE=MyISAM;');
  assert.equal((await one()).consistent,false);
  query('INSERT INTO sindo2(mcode,rcode,irum) VALUES '+Array.from({length:71},(_,i)=>"('888','"+i+"','동명이인')").join(','));
  const many=await ask('name','동명이인');
  assert.equal(rows(many,'sindo2').length,25);assert(many.groups.find(g=>g.table==='sindo2').more);
  const manyFamily=await family(rows(many,'sindo2')[0].pick);
  assert.equal(rows(manyFamily,'sindo2').length,60);assert(manyFamily.groups.find(g=>g.table==='sindo2').more);
  await api('bridge/live-close',{id});await ask('number','001',409);
  assert.deepEqual(await state(),before);
  assert(!fs.existsSync(path.join(folder,'source.dpapi')));
  console.log('PASS scopes, year isolation, repeated event header, mixed engines, read limits, unchanged local book and end session');
 },{folder});
},{disableTls:true});
