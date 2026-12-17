import {launch} from './run.mjs';
import {deskTest,upload,temp} from './fixture.mjs';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const latest='2026-12-12',older='2026-11-28',privateBook='privateExampleOffice';
const dump=(date,db=privateBook,complete=true)=>`-- MySQL dump 10.13
USE ${db};
INSERT INTO sindo1(mcode,daeju,juso) VALUES ('A1','대조연습','연습용 비공개 주소');
INSERT INTO sindo2(mcode,rcode,irum,handphone) VALUES ('A1','01','대조연습','010-0000-5212');
INSERT INTO suib(num,mcode,rcode,mcd,ghm,suji,nalja,keum,settle) VALUES (1,'A1','01','입금내용','1001',1,'${date}',30123,'X');
${complete?'-- Dump completed on '+date+' 17:01:06':''}
`;
const fresh=dump(latest),prior=dump(older),other=dump(older,'otherOfficeBook');
const populate=root=>{
 const where=root+'/selected';
 fs.mkdirSync(where);
 fs.writeFileSync(where+'/backup_first.sql',prior);
 fs.writeFileSync(where+'/backup_second.sql.gz',gzipSync(fresh));
 fs.utimesSync(where+'/backup_first.sql',new Date(),new Date('2026-12-12T10:00:00Z'));
 fs.utimesSync(where+'/backup_second.sql.gz',new Date(),new Date('2026-11-01T10:00:00Z'));
 return where
};
const test=temp('compare-');
await deskTest(async({api,state})=>{
 const before=await state();
 const current=await api('bridge/file',upload(fresh,'source.sql'));
 const compare=(text,extra={},status=200)=>api('bridge/compare-file',upload(text,'test.sql',{compare:'yes',...extra}),status);
 await compare(fresh,{compare:'no'},400);
 const a=await compare(fresh),b=await compare(prior),copy=await compare(fresh),c=await compare(other),inc=await compare(dump(latest,privateBook,false)),small=await compare(fresh,{scope:'people'});
 assert.equal(a.proof,copy.proof);assert.notEqual(a.proof,b.proof);assert.notEqual(a.proof,small.proof);
 assert.equal(a.databaseGroup,b.databaseGroup);assert.notEqual(a.databaseGroup,c.databaseGroup);
 assert.equal(a.people,1);assert.equal(a.families,1);assert.equal(a.lastEntry,latest);assert.equal(a.ledger,1);
 assert.equal(b.lastEntry,older);assert.equal(a.dumpedAt,latest+' 17:01:06');assert(inc.incomplete);
 assert(!small.lastEntry);assert(!a.ticket&&!a.example);
 for(const text of [privateBook,'대조연습','비공개','입금내용',':30123,','010-0000-5212'])
  assert(!JSON.stringify(a).includes(text),'raw detail escaped summary');
 assert.deepEqual(await state(),before);
 // Comparison never consumes the previous pending preview.
 await api('bridge/apply',{ticket:current.ticket});
 assert((await compare(other)).different);
 const previous=await state();
 await api('bridge/file',upload(prior,'source.sql',{compared:a.proof}),409);
 await api('bridge/file',upload(fresh,'source.sql',{scope:'people',compared:a.proof}),409);
 const from=populate(test),files=(await api('bridge/folder',{})).files;
 assert.equal(files.length,2);
 const request={fromFolder:true,confirm:true,id:files[0].id};
 await api('bridge/compare-pick',{...request,confirm:false},400);
 const x=await api('bridge/compare-pick',request);
 assert.equal(x.proof,b.proof);
 const y=await api('bridge/compare-pick',{...request,id:files[1].id});
 assert.equal(y.lastEntry,latest);
 await api('bridge/pick',{...request,compared:y.proof},409);
 const chosen=await api('bridge/pick',{...request,id:files[1].id,compared:y.proof});
 assert.equal(chosen.proof.lastEntry,latest);
 fs.writeFileSync(from+'/backup_first.sql',other);
 await api('bridge/compare-pick',request,409);
 assert.deepEqual(await state(),previous);
 console.log('PASS comparison without staging, duplicate and different office checks, no row contents, unchanged preview, digest binding to chosen scope and file')
},{folder:test});
await launch(async page=>{
 const click=s=>page.locator(s).first().click(),submit=()=>click('#utility [type=submit]');
 await click('.bridgeFlow [data-fn=compareBackups]');
 const files=[prior,fresh,fresh,other].map((text,i)=>({name:'test-'+(i+1)+'.sql',buffer:Buffer.from(text),mimeType:'text/plain'}));
 await page.setInputFiles('input[name=copies]',files.slice(0,1));
 await page.check('[name=allow]');await submit();
 await page.locator('#utility .alert').filter({hasText:'2 ~ 6개'}).waitFor();
 await page.setInputFiles('input[name=copies]',files);
 assert(!(await page.isChecked('[name=allow]')));await page.check('[name=allow]');await submit();
 await page.locator('#compareResults').waitFor();
 assert.equal(await page.locator('.copyCard').first().getAttribute('data-copy'),'2');
 const review=await page.innerText('#layer');assert.match(review,/서로 다릅니다/);assert.match(review,/같은 사본/);assert.match(review,/2026-12-12 17:01:06/);
 for(const word of [privateBook,'대조연습','비공개','30123'])assert(!review.includes(word));
 assert.equal(await page.locator('input[name=chosen]:checked').count(),0);
 await page.check('[name=chosen][value="1"]');await page.check('[name=verified]');
 await page.check('[name=chosen][value="2"]');assert(!(await page.isChecked('[name=verified]')));
 await page.screenshot({path:'artifacts/compare-copies.png'});
 await page.check('[name=verified]');await submit();
 await page.locator('#utility').filter({hasText:'대조연습'}).waitFor();
 assert.equal(await page.evaluate(async()=>(await api('state')).rows.length),0);
 await page.check('[name=verified]');await submit();
 await page.locator('.bridgeStatus').waitFor();
 assert.equal(await page.evaluate(()=>rows('history').find(r=>r.category==='이전 회계').day),latest);
 console.log('PASS named file comparison with duplicate warning, deliberate choice, reset on reselect and separate preview and apply')
},{demo:false,entry:'--transition',width:1220,height:820});
await launch(async page=>{
 await page.click('.bridgeFlow [data-fn=externalFolder]');await page.click('#compareList');
 await page.check('[name=candidate][value="0"]');await page.check('[name=candidate][value="1"]');
 await page.locator('#backupPaths').filter({hasText:'backup_second'}).filter({hasText:'backup_first'}).waitFor();
 await page.check('[name=allow]');await page.uncheck('[name=candidate][value="0"]');
 assert(!await page.isChecked('[name=allow]'));await page.check('[name=candidate][value="0"]');
 await page.check('[name=allow]');await page.click('#utility [type=submit]');
 await page.locator('#compareResults').waitFor();
 assert.match(await page.locator('.copyCard').first().innerText(),/직접 선택한 폴더.*selected.*backup_second/);
 assert.match(await page.locator('.copyCard').last().innerText(),/직접 선택한 폴더.*selected.*backup_first/);
 await page.check('[name=chosen][value="2"]');await page.check('[name=verified]');await page.click('#utility [type=submit]');
 await page.locator('#utility').filter({hasText:'대조연습'}).waitFor();
 assert.equal(await page.evaluate(async()=>(await api('state')).rows.length),0);
 console.log('PASS folder GZip and SQL comparison follows completion stamp, even with misleading file system order')
},{demo:false,seed:populate,entry:'--transition',width:1080,height:740});
