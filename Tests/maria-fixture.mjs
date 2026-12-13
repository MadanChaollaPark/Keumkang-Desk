// Ephemeral MariaDB on a random loopback port. Never accepts an external host or credentials.
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import {spawn,spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {temp} from './fixture.mjs';
const newPassword=()=>crypto.randomBytes(18).toString('hex');
const setup=`
CREATE DATABASE kg_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE kg_test;
CREATE TABLE sindo1(mcode varchar(20) primary key,daeju varchar(40),juso varchar(200),zcode varchar(8),bigo text,other_info text);
CREATE TABLE sindo2(mcode varchar(20),rcode varchar(20),irum varchar(40),birum varchar(40),famiry varchar(30),yy char(4),mm char(2),dd char(2),pm char(4),handphone varchar(30),bigo text,primary key(mcode,rcode));
CREATE TABLE youngga(mcode varchar(20),rcode varchar(20),num int,yirum varchar(20),ygwoan varchar(30),ibil varchar(20),primary key(mcode,rcode,num));
CREATE TABLE hmaster(hnum varchar(20),h_title varchar(60),keum int);
CREATE TABLE haengsa(hnum varchar(20),mcode varchar(20),rcode varchar(20),hcode varchar(20),s_date date,e_date date,hsjsno varchar(16),irum varchar(30),keum int,misu int,gido varchar(50));
CREATE TABLE suib(mcode varchar(20),rcode varchar(20),num int primary key,irum varchar(40),nalja date,keum int,si_gb varchar(3),ghm varchar(50));
CREATE TABLE outside_scope(testonly varchar(200));
INSERT INTO outside_scope VALUES('EXCLUDED-DATA');
INSERT INTO sindo1 VALUES ('001','연습구름','연습동 1','00001','메모','UNSELECTED-FIELD');
INSERT INTO sindo2 VALUES ('001','01','연습구름','정진','본인','1980','2','11','양','010-0000-0101','메모'),('001','02','연습하늘','지혜','자녀','2006','9','7','음','010-0000-0102',NULL);
INSERT INTO youngga VALUES ('001','01',12,'연습영가','부','20071203');
INSERT INTO hmaster VALUES ('012','연습등',10000);
INSERT INTO haengsa VALUES ('012','001','01','16','2026-12-14','2027-12-14','1001','연습구름',10000,4000,'건강');
INSERT INTO suib VALUES ('001','01',10,'연습구름','2026-12-14',6000,'수입','연습등');
`;
async function loopbackPort(){
 const s=net.createServer();
 await new Promise((resolve,reject)=>{s.once('error',reject);s.listen(0,'127.0.0.1',resolve)});
 const port=s.address().port;
 await new Promise(resolve=>s.close(resolve));return port;
}
export async function withMaria(fn,{tls=false,disableTls=false}={}){
 assert(process.env.MARIADB_BIN,'MARIADB_BIN must point at the MariaDB bin directory');
 const base=path.resolve(process.env.MARIADB_BIN),run=temp('maria-'),data=path.join(run,'data');
 const bin=name=>path.join(base,name+'.exe');
 const password=newPassword(),readPass=newPassword(),port=await loopbackPort();
 const init=spawnSync(bin('mariadb-install-db'),['--datadir='+data,'--password='+password,'--port='+port,'--silent'],{windowsHide:true,encoding:'utf8',timeout:60000});
 if(init.status!==0)throw Error('Temporary database initialization failed ('+init.status+')');
 assert(!(disableTls&&tls));
 const tlsArgs=disableTls?['--skip-ssl']:[];
 let pin;
 if(tls){
  const cert=spawnSync('pwsh',['-NoLogo','-NoProfile','-NonInteractive','-File',path.resolve('Tests/tls-fixture.ps1')],{cwd:run,windowsHide:true,encoding:'utf8',timeout:30000});
  if(cert.status!==0)throw Error('Test-only certificate unavailable '+String(cert.stderr||cert.error).slice(0,200));
  pin=cert.stdout.trim();
  assert.match(pin,/^[0-9A-F]{64}$/);
  tlsArgs.push('--ssl-cert='+path.join(run,'db.pem'),'--ssl-key='+path.join(run,'db.key'));
 }
 const log=fs.openSync(path.join(run,'server.log'),'w');
 // Concurrent test servers get independent working space for temporary tables.
 const scratch=path.join(data,'tmp');fs.mkdirSync(scratch);
 const srv=spawn(bin('mariadbd'),['--no-defaults','--datadir='+data,'--tmpdir='+scratch,'--bind-address=127.0.0.1','--port='+port,'--skip-name-resolve','--local-infile=0','--innodb-buffer-pool-size=32M','--innodb-log-file-size=16M','--max-connections=32',...tlsArgs,'--console'],{windowsHide:true,stdio:['ignore',log,log]});
 fs.closeSync(log);
 const sql=(stmt,reader=false)=>{
  if(srv.exitCode!==null)throw Error('Local database exited');
  const result=spawnSync(bin('mariadb'),['--no-defaults','--protocol=tcp','--host=127.0.0.1','--port='+port,'--user='+(reader?'kg_reader':'root'),'--default-character-set=utf8mb4','--connect-timeout=3','--batch','--skip-column-names'],{
   windowsHide:true,env:{...process.env,MYSQL_PWD:reader?readPass:password},encoding:'utf8',input:stmt+'\n',timeout:30000,maxBuffer:4*1024*1024
  });
  if(result.status!==0)throw Error('Test SQL failed '+(result.stderr||'').replaceAll(readPass,'<test>').replaceAll(password,'<test>').slice(-300));
  return result.stdout.trim();
 };
 try{
  for(let n=0;;n++){
   await wait(250);
   try{assert.equal(sql('SELECT 1;'),'1');break}catch(e){if(srv.exitCode!==null||n>=25)throw e}
  }
  sql(setup+`CREATE USER 'kg_reader'@'127.0.0.1' IDENTIFIED BY '${readPass}'; GRANT SELECT ON kg_test.* TO 'kg_reader'@'127.0.0.1';`);
  const query=(q,reader=false)=>sql('USE kg_test;\n'+q,reader);
  assert.equal(query('SELECT COUNT(*) FROM sindo2;',true),'2');
  assert.throws(()=>query('UPDATE sindo2 SET irum=irum WHERE 1=0;',true),/denied|command/i);
  console.log('PASS loopback MariaDB fixture, UTF-8 sample data and SELECT-only reader');
  const client={server:'127.0.0.1',port,database:'kg_test',user:'kg_reader',password:readPass};
  const seed=folder=>fs.writeFileSync(path.join(folder,'fixture.ini'),`[local]\nSERVER=127.0.0.1\nPORT=${port}\nDB=kg_test\nUID=kg_reader\nPWD=${readPass}\n`);
  const dump=(complete=false)=>{
   assert.equal(srv.exitCode,null);
   const result=spawnSync(bin('mariadb-dump'),['--no-defaults','--protocol=tcp','--host=127.0.0.1','--port='+port,'--user=kg_reader','--default-character-set=utf8mb4','--skip-lock-tables','--skip-triggers','--single-transaction',...(complete?['--complete-insert']:[]),'kg_test'],{
    windowsHide:true,env:{...process.env,MYSQL_PWD:readPass},timeout:30000,maxBuffer:4*1024*1024
   });
   if(result.status!==0)throw Error('Synthetic MariaDB dump failed '+String(result.stderr).replaceAll(readPass,'<test>').slice(0,180));
   return result.stdout;
  };
  // Hold a read on a synthetic table for a timed delay or interruption.
  // No PID, database name, address or SQL is accepted from the caller.
  const blockRead=async(brief=false)=>{
   const lock=spawn(bin('mariadb'),['--no-defaults','--protocol=tcp','--host=127.0.0.1','--port='+port,'--user=root','--connect-timeout=3','--batch'],{
    windowsHide:true,env:{...process.env,MYSQL_PWD:password},stdio:['pipe','ignore','ignore'],timeout:30000
   });
   lock.stdin.on('error',()=>{});
   lock.stdin.end("LOCK TABLES kg_test.sindo2 WRITE; DO GET_LOCK('fixture_held',0); DO SLEEP("+(brief?6:25)+");");
   for(let i=0;;i++){
    await wait(40);
    assert(i<60&&lock.exitCode===null&&lock.signalCode===null,'Synthetic lock was unavailable');
    if(sql("SELECT IS_FREE_LOCK('fixture_held')")==='0')break;
   }
   const waiting=async()=>{
    for(let i=0;;i++){
     assert(i<60&&lock.exitCode===null&&lock.signalCode===null,'Reader never reached the locked fixture table');
     if(sql("SELECT COUNT(*) FROM information_schema.PROCESSLIST WHERE USER='kg_reader' AND COMMAND='Query' AND STATE LIKE '%lock%'")==='1')break;
     await wait(40);
    }
   };
   return {waiting,interrupt:async()=>{
    await waiting();
    assert(srv.pid&&srv.exitCode===null&&srv.signalCode===null);
    assert(srv.kill(),'Temporary test database did not stop');
   }}
  };
  await fn({query,client,seed,pin,dump,blockRead});
 }finally{
  if(!srv.killed)try{sql('SHUTDOWN;')}catch{}
  for(let n=0;n<60&&srv.exitCode==null&&srv.signalCode==null;n++)await wait(100);
  if(srv.exitCode===null&&srv.signalCode===null)srv.kill();
  if(tls&&path.basename(run).startsWith('maria-'))for(const f of ['db.key','db.pem'])fs.rmSync(path.join(run,f),{force:true});
  const p=path.resolve(data);
  if(p===path.resolve(run,'data') && path.dirname(p)===run && path.basename(run).startsWith('maria-')&&fs.existsSync(p)&&!fs.lstatSync(p).isSymbolicLink())
   fs.rmSync(p,{recursive:true,force:true,maxRetries:5,retryDelay:300});
 }
}
