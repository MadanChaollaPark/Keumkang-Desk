// Exercise one ordinary migration route from an old server with no TLS,
// through an actual MariaDB SQL export, into a separately secured replica.
// Fixture owner sets up both disposable databases. The app only has SELECT.
import {withMaria} from './maria-fixture.mjs';
import {deskTest,upload,temp,nonce} from './fixture.mjs';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const more=`ALTER TABLE sindo1 ADD COLUMN mdsw1 int NOT NULL DEFAULT 1;
ALTER TABLE sindo2 CONVERT TO CHARACTER SET euckr;
ALTER TABLE haengsa ADD COLUMN num int AUTO_INCREMENT PRIMARY KEY;
ALTER TABLE suib ADD COLUMN suji int NOT NULL DEFAULT 1, ADD COLUMN del_gb tinyint NOT NULL DEFAULT 1;
CREATE TABLE modum(hnum int,mdtit varchar(36));
INSERT INTO modum VALUES (1,'연습모임');
CREATE TABLE sujicd(ghm varchar(24),suji int,mcd varchar(60),gcd_1 varchar(40),hcd_1 varchar(40));
INSERT INTO sujicd VALUES ('100-01',1,'연등 후원','관','항');
CREATE TABLE ysgs(ghm varchar(24),yyyy varchar(4),keum_ys decimal(14,2));
INSERT INTO ysgs VALUES ('100-01','2026',60000.00);
CREATE TABLE hsjeobsu(hsjsno int,hnum varchar(20),mcode varchar(20),sname varchar(60),sny varchar(12),keum int,misu int);
INSERT INTO hsjeobsu VALUES (1001,'012','001','연습구름','2026',10000,4000);
CREATE TABLE yghs(hnum varchar(20),mcode varchar(20),hcode varchar(20),rcode varchar(20),num int,yirum varchar(60),birum varchar(60),s_date date);
INSERT INTO yghs VALUES ('012','001','16','01',12,'연습영가','연습구름','2026-12-14');
CREATE TABLE sunab(mcode varchar(20),rcode varchar(20),hnum varchar(20),hsjsno int,irum varchar(40),keum int,misu int);
INSERT INTO sunab VALUES ('001','01','012',1001,'연습구름',6000,4000);
CREATE TABLE jeonggi_hs(mcode varchar(20),rcode varchar(20),hnum varchar(20),hsjsno int,sny int,keum int,misu int,m1 int);
INSERT INTO jeonggi_hs VALUES ('001','01','012',1001,2026,50000,5000,45000);
CREATE TABLE keumcld(no int PRIMARY KEY,nalja date,head varchar(40),memo text);
INSERT INTO keumcld VALUES (34,'2026-12-21','연습 일정','법회');
CREATE TABLE chuck_memo(no int PRIMARY KEY,nalja date,mcode varchar(30),memo text) ENGINE=MyISAM;
INSERT INTO chuck_memo VALUES (74,'2026-12-15','001','현장 메모');`;
const folder=temp('backup-then-tls-');
let rows,archive;
const coverage=p=>{
 assert.equal(p.coverage.tables.length,15);
 assert.deepEqual(p.coverage.tables.filter(t=>t.state!=='read'||t.rows<1).map(t=>t.table),[]);
 assert.equal(p.proof.due,'4000');assert.equal(p.proof.income,'6000');assert.equal(p.held,0);
 assert(!JSON.stringify(p).includes('UNSELECTED-FIELD'));
};
await withMaria(async({seed,query,dump})=>{
 seed(folder);query(more);assert.equal(query('SELECT @@have_ssl'),'DISABLED');
 const original=query('SELECT * FROM sindo2 ORDER BY rcode');
 await deskTest(async({api,state,save})=>{
  const check=await api('bridge/check',{installed:true});assert(!check.ready);assert.match(check.message,/TLS/);
  assert.equal((await state()).rows.length,0);
  // Explicit choice of a finished export with database name, leaving
  // the original host unbound in case the service provider changes it.
  const p=await api('bridge/file',upload(dump(false),'backup_2026년12월12일.sql'));
  coverage(p);assert(!p.live);
  await api('bridge/apply',{ticket:p.ticket,checkedDate:true});
  rows=(await state()).rows;
  const checkFile=(await api('office-check',{})).source;
  assert(!checkFile.incomplete);assert.equal(checkFile.excluded+checkFile.unseen,0);
  const head=rows.find(x=>x.external==='sindo:001/01');
  assert.equal(head.name,'연습구름');assert.match(head.kumgangGroups[0],/연습모임/);
  assert.equal(rows.find(x=>x.name==='연습하늘').link,head.id);
  assert.equal(rows.find(x=>x.category==='금강 예산').amount,60000);
  assert(!rows.some(x=>x.kind==='ledger'));
  const local=await save({kind:'ledger',flow:'in',link:head.id,amount:12345,name:'현장 보시',method:'현금',day:(await state()).today});
  assert(local.id);assert.equal(query('SELECT * FROM sindo2 ORDER BY rcode'),original);
  assert.equal(query('SELECT COUNT(*) FROM suib'),'1');
  assert(!fs.existsSync(path.join(folder,'source.dpapi')));
  console.log('PASS all 15 supported tables in a positional legacy export with Korean text, original households, totals and new local work after TLS refusal');
 },{folder})
},{disableTls:true});
await withMaria(async({client,pin,query,dump})=>{
 query(more);
 const account={...client,pin};
 await deskTest(async({api,state})=>{
  const checked=await api('bridge/check',account);
  assert(checked.ready&&!checked.consistent);assert.equal(checked.tables.length,15);
  assert.deepEqual(checked.unavailable,[]);assert.deepEqual(checked.incompatible,[]);
  const first=await api('bridge/preview',account);
  coverage(first);assert(!first.consistent);assert.equal(first.same,rows.length);assert.equal(first.added+first.absent+first.updated,0);
  await api('bridge/apply',{ticket:first.ticket,remember:true,minutes:5},400);
  assert.equal((await state()).bridge.mode,'file');
  await api('bridge/apply',{ticket:first.ticket,remember:true});
  assert.equal((await state()).bridge.mode,'db');
  assert.equal((await api('office-check',{})).source.incomplete,false);
  assert.equal((await api('status')).bridgeOptions.minutes,0);
  console.log('PASS matching protected replica, EUC-KR and UTF-8, 15 tables unchanged. MyISAM blocks auto refresh');
 },{folder});
 query("ALTER TABLE chuck_memo ENGINE=InnoDB; UPDATE sindo2 SET birum='새법명' WHERE rcode='01';");
 await deskTest(async({api,state})=>{
  const p=await api('bridge/refresh',{});coverage(p);
  assert(p.consistent);assert.equal(p.updated,1);assert.equal(p.same,rows.length-1);
  await api('bridge/apply',{ticket:p.ticket,remember:true,minutes:5});
  assert.equal((await api('status')).bridgeOptions.minutes,5);
  const now=await state();
  assert.equal(now.rows.length,rows.length+1);assert.equal(now.rows.filter(x=>x.kind==='ledger').length,1);
  assert.equal(now.rows.find(x=>x.kind==='ledger').amount,12345);
  for(const old of rows)assert(now.rows.some(x=>x.external===old.external&&x.id===old.id&&x.code===old.code));
  assert.equal(now.rows.find(x=>x.name==='연습구름').dharma,'새법명');
  const again=await api('bridge/file',upload(gzipSync(dump(true)),'backup_오늘.sql.gz'));
  coverage(again);assert.equal(again.same,rows.length);assert.equal(again.updated+again.added+again.held,0);
  await api('bridge/apply',{ticket:again.ticket,checkedDate:true});
  assert.equal((await api('status')).bridgeOptions.minutes,0);
  assert.equal(query('SELECT COUNT(*) FROM suib'),'1');
  const password=nonce();archive={password,data:await api('backup',{password},200,true),rows:(await state()).rows};
 },{folder});
},{tls:true});
await deskTest(async({api,state})=>{
 await api('restore',upload(archive.data,'transition.kdb',{password:archive.password,confirm:'yes'}));
 const order=(a,b)=>a.rev-b.rev;
 assert.deepEqual((await state()).rows.sort(order),archive.rows.sort(order));assert(!(await api('bridge/status')).saved);
 console.log('PASS restart, one changed member refreshed in place, named compressed export matched, Haeju payment preserved and encrypted backup restored without the connection');
});
