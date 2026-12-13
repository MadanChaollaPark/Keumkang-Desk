// Render the committed HTML locally. Block network requests and check the footer clearance.
import {chromium} from 'playwright-core';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const files={start:'Haeju-Guide',card:'Haeju-Desk-Card',english:'Haeju-Setup',live:'Haeju-Live'};
const keys=process.argv.length>2?process.argv.slice(2):Object.keys(files);
const version=fs.readFileSync('KeumkangDesk.csproj','utf8').match(/<Version>(\d+\.\d+)\.\d+<\/Version>/)?.[1];
assert(version);
const guide=fs.readFileSync('Guide/start.html','utf8');
const card=fs.readFileSync('Guide/card.html','utf8');
const deskText=s=>s.match(/<section class="page card">([\s\S]*?)<footer>/)?.[1].trim();
assert(deskText(card));assert.equal(deskText(guide),deskText(card),'guide and desk card text differ');
for(const label of ['금강 실시간 조회','외부백업','이 설정으로 연결만 점검','엑셀 임시 조회','연결 전 점검','연락처 가림','업무 전 점검','창구별 현금 대조','두 장부 입금 대조','폴더에 저장 · 검증','이 창구 저장 대조']){
 assert(guide.includes(label),'missing guide topic '+label);
 assert(fs.readFileSync('Guide/FirstRun.md','utf8').includes(label),'missing first run topic '+label)
}
const chrome=process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser=await chromium.launch({executablePath:chrome,headless:true,args:['--disable-background-networking','--disable-extensions','--no-first-run']});
let fail=false;
try{
 fs.mkdirSync('artifacts',{recursive:true});
 const page=await browser.newPage({locale:'ko-KR',timezoneId:'Asia/Seoul'});
 await page.route(/^https?:/,route=>{fail=true;return route.abort()});
 await page.emulateMedia({media:'print'});
 for(const key of keys){
  assert(Object.hasOwn(files,key));
  await page.goto(pathToFileURL(path.resolve('Guide',key+'.html')).href);
  await page.evaluate(()=>document.fonts.ready);
  const layout=await page.evaluate(()=>{
   const pages=Array.from(document.querySelectorAll('.page'));
   return {gaps:pages.map(p=>{
    const f=p.querySelector('footer'),last=f.previousElementSibling;
    return Math.floor(f.getBoundingClientRect().top-last.getBoundingClientRect().bottom)
   }),broken:[...document.images].filter(x=>x.naturalWidth===0).map(x=>x.getAttribute('src')),
   overflow:pages.flatMap((p,i)=>[...p.querySelectorAll('td,th,p,li,h1,h2,h3,.deskRow')].filter(el=>el.scrollWidth>el.clientWidth+3).map(el=>[i+1,el.tagName,el.textContent.slice(0,18)]))}
  });
  const footers=await page.locator('.page footer').allTextContents();
  assert.equal(footers.length,{start:12,card:1,english:2,live:2}[key]);
  assert(footers.every(text=>text.includes('HAEJU　'+version+'　')),'stale printed version');
  const output=path.resolve('artifacts',files[key]+'.pdf');
  await page.pdf({path:output,format:'A4',preferCSSPageSize:true,printBackground:true,tagged:true});
  const info=execFileSync('pdfinfo',[output],{encoding:'utf8',windowsHide:true});
  const count=Number(info.match(/Pages:\s+(\d+)/)[1]);
  console.log(key,count,JSON.stringify(layout));
  if(!count||count!==layout.gaps.length||!info.includes('A4')||layout.gaps.some(n=>n<9)||layout.broken.length||layout.overflow.length)fail=true;
 }
}finally{await browser.close()}
assert(!fail,'unexpected page count, missing resource, overflow or footer collision');
