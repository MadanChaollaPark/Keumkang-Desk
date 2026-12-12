import {temp,deskTest,upload} from './fixture.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
const folder=temp('dump-identity-');
const sql="INSERT INTO sindo1 (mcode,daeju) VALUES ('01','연습 한글');";
const first='training_room_01',other='separate_office_02';
const done='-- Dump completed on 2026-12-09 11:17:00';
const header=name=>'-- MySQL dump 10.13\n-- Host: training.invalid    Database: '+name+'\n';
const data=name=>header(name)+sql+'\n'+done+'\n';
fs.writeFileSync(path.join(folder,'fixture.ini'),'[local]\nSERVER=training.example.invalid\nPORT=3306\nDB='+first+'\n');
await deskTest(async d=>{
 const read=(s,code=200,more={},name='sample.sql')=>d.api('bridge/file',upload(s,name,more),code);
 const wrong=await read(data(other),409,{installed:'yes'});
 assert(!JSON.stringify(wrong).includes(other));assert(!JSON.stringify(wrong).includes(first));
 await read(header(first)+'USE '+other+';\n'+sql,400);
 await read(header(first)+'-- Current Database: `'+other+'`\n'+sql,400);
 await read(header(first)+'\nINSERT INTO '+other+'.sindo1(mcode,daeju) VALUES ("01","모의");',400);
 await read(data(first)+data(first),400);
 await read(data(first)+sql,400);
 const before=Buffer.from('\ufeffINSERT INTO sindo1 (mcode,daeju) VALUES ("02","');
 const broken=Buffer.concat([before,Buffer.from([0xff]),Buffer.from('");')]);
 await read(broken,400);await read(gzipSync(broken),400,{},'copy.sql.gz');
 await read(sql.replace('한글','\ufffd'),400);
 for(const separator of ['\r','\n','\r\n']){
  const content=data(first).replaceAll('\n',separator);
  for(const bytes of [Buffer.from('\ufeff'+content),Buffer.from('\ufeff'+content,'utf16le'),Buffer.from('\ufeff'+content,'utf16le').swap16()]){
   const parsed=await read(bytes);assert.equal(parsed.example[0].name,'연습 한글');assert.equal(parsed.dumpedAt,'2026-12-09 11:17:00')
  }
 }
 assert.equal((await d.state()).version,0);
 const incomplete=header(first)+sql;
 const proposal=await d.api('import',upload(incomplete,'partial.sql'));
 await d.api('import',upload(incomplete,'partial.sql',{confirm:'yes',version:String(proposal.version),fingerprint:proposal.fingerprint}),409);
 assert.equal((await d.state()).version,0);
 const clean=await read(data(first),200,{installed:'yes'});assert(!JSON.stringify(clean).includes(first));
 await d.api('bridge/apply',{ticket:clean.ticket});const saved=await d.state();
 const cross=await read(data(other),409);assert(!JSON.stringify(cross).includes(other));
 assert.deepEqual(await d.state(),saved);
 console.log('PASS header-only names compared privately with the selected office, qualified names and future reads. Mixed dumps, appended rows and damaged Unicode rejected. CR, LF, CRLF, UTF-8 and both UTF-16 byte orders accepted.');
},{folder});
