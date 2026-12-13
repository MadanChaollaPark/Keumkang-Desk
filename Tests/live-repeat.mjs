// Query audit and repeated live reads. This is a disposable loopback database
// managed by the test harness. Logging is never requested on an office server.
import {withMaria} from './maria-fixture.mjs';
import {deskTest,temp} from './fixture.mjs';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

await withMaria(async({query,seed})=>{
 const folder=temp('repeat-live-');
 seed(folder);const file=path.join(folder,'fixture.ini');
 fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('[local]','[DB]'));
 // Populate unrelated households without large transfers to the app.
 query(`
 CREATE TABLE sunab(mcode varchar(20),hnum varchar(20),misu integer);
 CREATE TABLE hsjeobsu(hsjsno int,hnum varchar(20),mcode varchar(20));
 CREATE TABLE yghs(hnum varchar(20),mcode varchar(20),yirum varchar(60));
 CREATE TABLE sujicd(ghm varchar(24),suji int,mcd varchar(60));
 CREATE TABLE ysgs(ghm varchar(24),yyyy varchar(4),keum_ys decimal(14,2));
 CREATE TABLE modum(hnum int,mdtit varchar(36));
 CREATE TABLE jeonggi_hs(mcode varchar(20),hnum varchar(20));
 CREATE TABLE keumcld(nalja date,memo text);
 CREATE TABLE chuck_memo(mcode varchar(20),memo text);
 CREATE VIEW unwanted_view AS SELECT irum FROM sindo2;
 INSERT INTO sindo2(mcode,rcode,irum,handphone)
 SELECT LPAD(seq,8,'0'),'01',CONCAT('테스트',seq),'010-1234-0000' FROM seq_1_to_25000;
 INSERT INTO suib(mcode,num,nalja,keum)
 SELECT LPAD(seq,8,'0'),seq+1000,'2026-12-31',1 FROM seq_1_to_25000;
 CREATE INDEX member_on_income ON suib(mcode);
 SET GLOBAL log_output='TABLE';
 SET GLOBAL general_log=ON;`);
 try{
  const where=" FROM mysql.general_log WHERE user_host LIKE 'kg_reader%' AND command_type='Query'";
  const count=clause=>Number(query('SELECT COUNT(*)'+where+' AND ('+clause+');'));
  await deskTest(async({api,state})=>{
   const before=await state();
   const start=async scope=>{
    const check=await api('bridge/check',{installed:true,scope});
    assert(!check.ready&&check.offer?.legacy);
    const opened=await api('bridge/live-open',{ticket:check.offer.ticket,confirmRisk:true});
    assert(opened.live,opened.check.message);
    return opened
   };
   const first=await start('all');
   assert.equal(first.check.tables.length,15);assert(first.check.consistent);
   assert(count("argument LIKE 'SELECT %LIMIT 0'")>=25);
   assert.equal(count("argument LIKE 'SELECT %' AND argument NOT LIKE '%information_schema.%' AND argument NOT LIKE '%LIMIT 0' AND argument NOT LIKE 'SELECT @@%'"),0);
   console.log('PASS 15-table installation, only metadata and zero-result business projections in the connection check');
   const rounds=Number(process.env.LIVE_ROUNDS||6);
   assert(Number.isInteger(rounds)&&rounds>=2&&rounds<=60);
   let actions=0;
   for(let i=0;i<rounds;i++){
    const scope=['all','people','desk','year-2026'][i%4],id=(i===0?first:await start(scope)).live.id;
    const request=async extra=>{
     const result=await api('bridge/live-find',{id,...extra});actions++;return result
    };
    for(const [mode,term] of [['name','연습구름'],['phone','0101'],['number','001'],['spirit','연습영가'],['name','테스트25000']]){
     const result=await request({mode,term});
     const row=result.groups[0].rows[0];
     assert.equal(row.mcode,term==='테스트25000'?'00025000':'001');
     const detail=await request({mode:'family',pick:row.pick});
     assert(detail.groups.every(g=>g.rows.every(r=>r.mcode===row.mcode)));
     assert.equal(detail.groups.some(g=>g.table==='suib'),scope==='all'||scope==='year-2026');
    }
    await api('bridge/live-close',{id});
   }
   assert.deepEqual(await state(),before);
   assert.equal(count("argument LIKE '%information_schema.COLUMNS%' OR argument LIKE '%SHOW COLUMNS%'"),0);
   assert.equal(count("argument LIKE '%SELECT * FROM%' AND argument NOT LIKE '%LIMIT 0'"),0);
   assert.equal(count("argument REGEXP '(^|;)[[:space:]]*(INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|TRUNCATE|LOAD|REPLACE|GRANT|LOCK|CALL|COMMIT)[[:space:];]?'"),0);
   const starts=count("argument LIKE '%START TRANSACTION READ ONLY%'"),ends=count("argument LIKE '%ROLLBACK%'");
   assert.equal(starts,rounds+actions);assert.equal(ends,starts);
   assert.equal(query('SELECT COUNT(*) FROM sindo2'),'25002');
   console.log('PASS',actions,'fresh live requests across all scopes and 50,000 unrelated rows,',ends,'read-only rollbacks, no source writes or local imports');
  },{folder});
 }finally{query('SET GLOBAL general_log=OFF;')}
},{disableTls:true});
