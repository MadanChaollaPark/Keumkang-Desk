import {deskTest,upload} from './fixture.mjs';
import {workbook,row} from './sheet-fixture.mjs';
import assert from 'node:assert/strict';
const cp949=Buffer.from('wMy4pyzI3rTrwPzIrSy/7MbtufjIowrH0bHbv6y9wCwwMTAtMDAwMC0wMjM0LDAwMTAw','base64');
const le=s=>Buffer.from('\ufeff'+s,'utf16le'),be=s=>le(s).swap16();
const tab='신도번호\t이름\t생일\t음양\t주소\t비고\t휴대전화\t우편번호\r\n00001\t조용한연습\t2000.2.30\t음\t"주소, ""집"""\t"윗줄\r\n아랫줄\t안쪽"\t010-0000-1111\t00101';
const comma='"이름","사용안함\t열","생년월일","휴대전화"\r"시험","비공개열값",20001001,1012345678\r';
await deskTest(async d=>{
 const preview=(s,file='명부.csv',code=200,args={})=>d.api('import',upload(s,file,args),code);
 const apply=async(s,file,p)=>preview(s,file,200,{confirm:'yes',version:p.version,fingerprint:p.fingerprint});
 for(const [bytes,label,ext] of [[le(tab),'UTF-16 LE','txt'],[be(tab),'UTF-16 BE','tsv'],['\ufeff'+tab,'UTF-8','csv'],[tab,'UTF-8','tsv']]){
  const p=await preview(bytes,'가족.'+ext);assert(p.format.includes(label));
  assert.equal(p.total,1);assert.equal(p.example[0].day,'2000-02-30');
 }
 const p=await preview(comma);assert.equal(p.total,1);assert.equal(p.example[0].day,'2000-10-01');
 assert(p.warnings.some(x=>x.includes('2번째')));assert(p.warnings.some(x=>x.includes('미확인')));
 assert(p.warnings.some(x=>x.includes('앞자리')));assert(!JSON.stringify(p).includes('비공개열값'));
 const excel=workbook(row(1,['연습 명부'])+row(3,['이름','생일'])+row(12,['입력오류','2000-02-30']));
 const invalid=await preview(excel,'날짜.xlsx',400);assert.match(JSON.stringify(invalid),/12행/);
 const bad=[
  Buffer.concat([Buffer.from([0xef,0xbb,0xbf]),cp949]),le(tab).subarray(0,-1),be(tab).subarray(0,-1),
  '이름\n가"나"','이름\n"가"나','이름\n"미완성','이름,신도번호\n한글,1.2300E+10','이름,연락처\n한글,1.2345e10',
  '이름,전화번호\n예시,010,001','이름,코드\n이름','이름,성명\n같은,열','이름,신도번호\n예시,"번호\n분리"',
  '이름,생년월일\n잘못,2000-01-01모름','이름,생일\n잘못,2023-02-29','이름,생일,달력\n잘못,2020-01-31,음',
  '이름,생일,달력\n잘못,2026-01-02,윤달','이름,생일,달력\n잘못,2000-02-30,양',
  '이름,'+'다른열,'.repeat(249)+'끝\n이름','이름\n'+String.fromCharCode(0)+'가','이름\n'+('나'.repeat(121))
 ];
 for(const [i,data] of bad.entries()){
  try{await preview(data,'sample.csv',400)}catch(e){throw Error('case '+i+' '+e.message)}
 }
 assert.equal((await d.state()).rows.length,0);
 const q=await preview(cp949);assert(q.format.includes('CP949'));await apply(cp949,'명부.csv',q);
 const u=await preview(le(tab),'명부.txt');await apply(le(tab),'명부.txt',u);
 const records=(await d.state()).rows,first=records.find(x=>x.name==='한글연습'),second=records.find(x=>x.external==='csv:00001');
 assert.equal(first.phone,'010-0000-0234');assert.equal(first.zip,'00100');
 assert.equal(second.note,'윗줄\r\n아랫줄\t안쪽');assert.equal(second.address,'주소, "집"');assert.equal(second.calendar,'음력');
 assert.equal(second.day,'2000-02-30');assert.equal(second.zip,'00101');assert.equal(second.phone,'010-0000-1111');
 console.log('PASS CP949, UTF-8, UTF-16 LE and BE, multiline TSV, quoted delimiters, zeroes, lunar date, unknown columns, actual Excel row and '+bad.length+' rejected sources');
});
