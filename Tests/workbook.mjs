import {deskTest,upload} from './fixture.mjs';
import {workbook,sheet,row,t} from './sheet-fixture.mjs';
import assert from 'node:assert/strict';
const h=row(1,['이름','생년월일','주소','휴대전화','신도번호']);
const x=(value,opts={})=>workbook(h+row(2,['연습',value,'서울, "시험"','010-0000-2222','00003']),opts);
const other=sheet(h+row(2,['다른 시트','2025-01-04']));
const shared=[t('생년월일'),' <r><t>연</t></r><r><t>습생</t></r><rPh sb="0" eb="3"><t>발음기호</t></rPh>'];
const sample=workbook(row(1,['2026년 시험 명부'])+row(3,['이름',{raw:'t="s"><v>0</v>'},'주소','handphone','신도번호'])+
 row(4,[{raw:'t="s"><v>1</v>'},1,'서울, "시험"','010-0000-2222','00003'])+row(8,['손님',0]),{
 first:'sheet8',others:[['sheet1',other]],shared,book:'date1904="true"',target:'/xl/worksheets/sheet8.xml'
});
await deskTest(async({api,state})=>{
 const check=(file,code=200,name='test.xlsx',args={})=>api('import',upload(file,name,args),code);
 const p=await check(sample);
 assert.equal(p.total,2,'must read the first tab, not sheet1.xml');
 assert.equal(p.example[0].name,'연습생');assert.equal(p.example[0].day,'1904-01-02');
 assert.equal(p.example[1].day,'1904-01-01');
 const cases=[[1,'1900-01-01'],[59,'1900-02-28'],[61,'1900-03-01'],[25569,'1970-01-01'],[20001231,'2000-12-31'],[{raw:'t="d"><v>1974-01-05T00:00:00</v>'},'1974-01-05']];
 for(const [val,wanted] of cases)assert.equal((await check(x(val))).example[0].day,wanted);
 const damaged=x(25569);const where=damaged.indexOf('25569');assert(where>0);damaged[where]=0x33;
 const bad=[
   x(60),x(0),x(3.5),x(8000000),damaged,Buffer.from('not a workbook'),
   x(61,{book:'date1904="?"'}),x(61,{mode:'TargetMode="External"'}),x(61,{target:'worksheets/missing.xml'}),
   x(61,{state:'state="hidden"'}),x(61,{extra:[['xl/worksheets/sheet1.xml',other]]}),
   x({raw:'<f>1+2</f><v>3</v>'}),x({raw:'t="e"><v>#N/A</v>'}),x({raw:'t="s"><v>1</v>'}),
   workbook(h+row(2,['가나다','2000-01-01','주소',1012345678])),
   workbook(row(1,['NAME','HANDPHONE'])+row(2,['시험',1012345678])),
   workbook(h+row(2,['연습','2000-04-04','주소',null,123])),
   workbook(h+row(2,['가','2020-03-02']).replace('B2','A2')),
   workbook(h+row(2,['가','2020-03-02']).replace('B2','B3')),
   workbook(row(1,['이름','이름'])+row(2,['첫번째','두번째'])),
   workbook(row(1,['이름','name'])+row(2,['첫번째','두번째']))
 ];
 for(const [i,file] of bad.entries()){
   try{await check(file,400)}catch(err){throw Error('case '+i+' '+err.message)}
 }
 await check(sample,400,'old.xls');
 assert.equal((await state()).rows.length,0);
 await check(sample,200,'test.xlsx',{confirm:'yes',version:p.version,fingerprint:p.fingerprint});
 const rows=(await state()).rows;assert.equal(rows.length,2);const a=rows.find(r=>r.name==='연습생');
 assert.equal(a.phone,'010-0000-2222');assert.equal(a.address,'서울, "시험"');assert.equal(a.external,'csv:00003');
 await check(sample,400);
 console.log('PASS XLSX tab order, rich text, Korean, dates across both epochs and '+bad.length+' rejected workbook variants')
})
