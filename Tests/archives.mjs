import {deskTest,upload,temp} from './fixture.mjs';
import {gzipSync,crc32} from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
function zip(inputs){
 const blocks=[],central=[];let at=0;
 for(const [key,value] of inputs){
  const name=Buffer.from(key),body=Buffer.from(value),header=Buffer.alloc(30),entry=Buffer.alloc(46);
  header.writeUInt32LE(0x04034b50);header.writeUInt16LE(20,4);header.writeUInt32LE(crc32(body),14);
  header.writeUInt32LE(body.length,18);header.writeUInt32LE(body.length,22);header.writeUInt16LE(name.length,26);
  entry.writeUInt32LE(0x02014b50);entry.writeUInt16LE(20,4);header.copy(entry,6,4);entry.writeUInt32LE(at,42);
  blocks.push(header,name,body);central.push(entry,name);at+=header.length+name.length+body.length
 }
 const directory=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);
 end.writeUInt16LE(inputs.length,8);end.writeUInt16LE(inputs.length,10);
 end.writeUInt32LE(directory.length,12);end.writeUInt32LE(at,16);
 return Buffer.concat([...blocks,directory,end])
}
const data=`-- MySQL dump 10.13
USE \x60temple\x60;
/* INSERT INTO sindo1(mcode,daeju) VALUES('000','무시'); */
CREATE TABLE \x60sindo1\x60 (
 \x60mcode\x60 char(5) NOT NULL, \x60daeju\x60 varchar(40),\x60bigo\x60 varchar(50),
 PRIMARY KEY (\x60mcode\x60)
) ENGINE=InnoDB;
LOCK TABLES sindo1 WRITE;
INSERT INTO \x60sindo1\x60 VALUES ('001','예시;가족','처음; // 다음');
INSERT INTO sindo2(mcode,rcode,irum,famiry) VALUES
 ('001','01','예시;가족','대주'),('001','02','가족''예시','자녀');
INSERT INTO suib (num,nalja,mcode,keum,ghm,bigo) VALUES (1,'20261214','001','3000','연습','NULL');
-- INSERT INTO sindo1 VALUES ('ABC','무시',NULL);
DELIMITER ;;
CREATE PROCEDURE temp_only()
BEGIN
INSERT INTO sindo1 VALUES ('ZZZ','무시',NULL);
END;;
DELIMITER ;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
-- Dump completed on 2026-12-12 10:00:00
`;
const folder=temp('archives-');const dir=path.join(folder,'backup');fs.mkdirSync(dir);
const file=path.join(dir,'backup_2026년12월12일.sql');fs.writeFileSync(file,data);
fs.writeFileSync(path.join(dir,'unrelated.sql'),'not to be listed');
await deskTest(async({api,state})=>{
 const choices=await api('bridge/backups');assert.equal(choices.length,1);
 assert(!JSON.stringify(choices).includes(dir));
 await api('bridge/pick',{id:'..\\something.sql'},409);
 const local=await api('bridge/pick',{id:choices[0].id,scope:'all'});
 assert.equal(local.total,3);assert.equal(local.counts.sindo1,1);
 assert(local.warnings.some(s=>s.includes('2026-12-12 10:00:00')));
 fs.appendFileSync(file,'\n');await api('bridge/pick',{id:choices[0].id},409);
 const single=zip([['folder/backup.sql',data],['ignore.txt','unused']]);
 for(const [buffer,name] of [[single,'a.zip'],[gzipSync(data),'a.sql.gz'],[Buffer.from(data),'a.sql']]){
  const preview=await api('bridge/file',upload(buffer,name));
  assert.equal(preview.total,3);assert.equal(preview.added,3);
  assert(preview.example.some(r=>r.name==="가족'예시"));assert(!preview.example.some(r=>r.name==='무시'));
  assert(!preview.example.some(r=>r.name==='비밀'));
  const people=await api('bridge/file',upload(buffer,name,{scope:'people'}));assert.equal(people.total,2);
 }
 await api('bridge/file',upload(zip([['a.sql',data],['b.sql',data]]),'mix.zip'),400);
 const damaged=Buffer.from(single),amount=damaged.indexOf("3000");assert(amount>0);
 // A valid SQL statement can survive a changed digit. The archive CRC must catch it.
 damaged[amount]=0x39;
 await api('bridge/file',upload(damaged,'bad-amount.zip'),400);
 await api('bridge/file',upload(gzipSync(data).subarray(0,-8),'cut-short.sql.gz'),400);
 await api('bridge/file',upload('no data','bad.zip'),400);
 await api('bridge/file',upload('no data','bad.gz'),400);
 await api('bridge/file',upload(data+"\nUSE another; INSERT INTO sindo1 VALUES ('2','위험',NULL);",'mix.sql'),400);
 await api('bridge/file',upload(data+"\nINSERT INTO sindo1 VALUES ('2','끝이없는",'partial.sql'),400);
 await api('bridge/file',upload(data+"\n/* unfinished",'partial.sql'),400);
 const cp=Buffer.concat([Buffer.from("INSERT INTO sindo1(mcode,daeju) VALUES ('1','"),Buffer.from([0xc7,0xd1,0xb1,0xdb]),Buffer.from("');")]);
 const cpCheck=await api('bridge/file',upload(cp,'old.sql'));assert.match(cpCheck.format,/CP949/);assert.equal(cpCheck.example[0].name,'한글');
 assert.equal((await state()).rows.length,0);
 const full=await api('bridge/file',upload(single,'test.zip'));
 await api('bridge/apply',{ticket:full.ticket});
 const {rows}=await state();assert.equal(rows.length,3);
 assert.match(rows.find(r=>r.kind==='history').note,/NULL/);
 console.log('PASS backup finder, damaged ZIP amount, truncated GZip, one SQL per archive, GZip, CP949, quotes, delimiters, metadata, preview and incomplete dump rejection');
},{folder});
