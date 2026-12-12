import {deskTest,upload} from './fixture.mjs';
import assert from 'node:assert/strict';
const name='연습 갑',schema='USE\n`practice`;\nCREATE TABLE `practice` . `sindo1` (`mcode` char(8),`daeju` varchar(200),`ignored` longblob, PRIMARY KEY (`mcode`));\n';
await deskTest(async d=>{
 const read=(sql,code=200)=>d.api('bridge/file',upload(sql,'variety.sql'),code);
 const insert="INSERT INTO sindo1(mcode,daeju) VALUES ('001','연습 갑');";
 const sample=schema+
  "INSERT LOW_PRIORITY IGNORE INTO  `practice` . `sindo1` VALUE ('001',_utf8mb4'연습 갑',NULL);\n"+
  "REPLACE DELAYED `sindo1` VALUES ('002',N'연습 을','discard');\n"+
  "INSERT HIGH_PRIORITY sindo1 VALUES ('003',_euckr '연습 병','"+"z".repeat(70000)+"');\n"+
  "INSERT /* column list */ INTO sindo1(mcode,daeju) VALUES ('004',_utf8 '연습 정');";
 const plan=await read(sample);
 assert.equal(plan.total,4);assert.equal(plan.counts.sindo1,4);
 assert.equal(plan.example[0].name,name);assert.deepEqual(plan.example.slice(1).map(x=>x.name),['연습 을','연습 병','연습 정']);
 await read(insert+'DELETE FROM sindo1;',400);
 await read(insert+'DROP TABLE IF EXISTS `practice`.`sindo1`;',400);
 await read(insert+'UPDATE sindo1 SET daeju="변경";',400);
 await read(insert+'TRUNCATE TABLE sindo1;',400);
 await read(insert+'LOAD DATA INFILE "other.txt" INTO TABLE sindo1;',400);
 await read(insert+'INSERT INTO sindo1(mcode,daeju) VALUES ("002",CONCAT("연습","을"));',400);
 await read(insert.replace("'연습 갑'",'0xABCD'),400);
 await read(insert.replace(name,'x'.repeat(71000)),400);
 const safe=await read('DROP TABLE IF EXISTS sindo1;\n'+insert+'UPDATE unknown SET ignored=0;');
 assert.equal(safe.total,1);
 assert.equal((await d.state()).version,0);
 console.log('PASS qualified positional INSERTs, optional INTO, VALUE, character introducers and large unused fields. Selected binary values, truncation, unsupported expressions and post-load mutations cannot be silently applied.');
});
