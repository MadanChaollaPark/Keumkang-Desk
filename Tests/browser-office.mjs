// One isolated application profile, browser context and visible workflow per desk.
// Run locally with node Tests/browser-office.mjs 20. Test traffic is loopback only.
import {launchDesk,upload,temp} from './fixture.mjs';
import {chromium} from 'playwright-core';
import {createServer} from 'node:net';
import {inflateRawSync} from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';

const count=Number(process.argv[2]||4),started=Date.now(),alternate=process.argv[3];
assert(Number.isInteger(count)&&count>=2&&count<=20);
// Optional background registry. No contact suffixes overlap the counter drill.
const extraMembers=Number(process.env.HAEJU_SAMPLE_MEMBERS||0);
assert(Number.isInteger(extraMembers)&&extraMembers>=0&&extraMembers<=20000);
const begin=async()=>{
 const s=createServer();await new Promise(ok=>s.listen(0,'127.0.0.1',ok));
 const port=s.address().port;await new Promise(ok=>s.close(ok));assert(port>=49152);return port
};
const port=await begin(),root=temp('browser-office-');
function tickets(buffer){
 const zip=Buffer.from(buffer),files=new Map();
 for(let i=0;zip.readUInt32LE(i)===0x04034b50;){
  const method=zip.readUInt16LE(i+8),size=zip.readUInt32LE(i+18),n=zip.readUInt16LE(i+26),extra=zip.readUInt16LE(i+28);
  const name=zip.toString('utf8',i+30,i+30+n);
  const start=i+30+n+extra,payload=zip.subarray(start,start+size);
  if(name.endsWith('.kdesk'))files.set(name,method===8?inflateRawSync(payload):payload);
  i=start+size
 }
 return files
}
const seats=Array.from({length:count},(_,i)=>({n:i+1,code:String(i+1).padStart(2,'0'),errors:[]}));
async function together(fn){
 const out=await Promise.allSettled(seats.map(async desk=>fn(desk)));
 const errors=out.flatMap((r,i)=>r.status==='rejected'?['seat '+(i+1)+' '+String(r.reason?.message||'failed').replace(/[a-zA-Z0-9]{32,}/g,'[hidden]').slice(0,320)]:[]);
 if(errors.length)throw Error(errors.slice(0,4).join('\n'));
 return out.map(x=>x.value)
}
const log=(stage,detail={})=>console.log(JSON.stringify({stage,desks:count,seconds:+((Date.now()-started)/1000).toFixed(1),freeMiB:Math.floor(os.freemem()/1048576),...detail}));
async function enter(s){
 const folder=path.join(root,'desk-'+s.code);
 fs.mkdirSync(folder,{recursive:true});
 s.desk=await launchDesk({folder,lan:true,port,...(s.n%2===0&&alternate?{exe:alternate}:{})});
 if(s.n%2===0)await s.desk.api('layout',{layout:'classic'});
 if(s.n%3===0)await s.desk.api('reading',{large:true});
}
const click=(page,selector)=>page.locator(selector).first().click();
const submit=p=>click(p,'#layer button[type=submit]');
async function find(s,other=s.code){
 const p=s.page;
 await p.locator('#counterFind').fill('88'+other);
 await click(p,'#counterMatches [data-fn=counterChoose]');
 assert.match(await p.locator('.counterName').innerText(),new RegExp('연습신도'+other))
}
async function open(s,files){
 const page=await browser.newPage({locale:'ko-KR',timezoneId:'Asia/Seoul',viewport:{width:s.n%4?1280:1024,height:795}});
 page.setDefaultTimeout(22000);s.page=page;
 const url=new URL(s.desk.url);url.searchParams.set('open',s.n===1?'counter':'join');
 page.on('pageerror',e=>s.errors.push(e.name));
 await page.route('**/*',route=>{
  if(new URL(route.request().url()).origin===url.origin)return route.continue();
  s.errors.push('external request');return route.abort()
 });
 await page.goto(url.href);
 if(s.n>1){
  const name='Haeju-'+s.code+'.kdesk',buffer=files.get(name);assert(buffer);
  await page.locator('#layer [name=file]').setInputFiles({name,mimeType:'application/json',buffer});
  await page.check('#layer [type=checkbox]');await submit(page);
 }
 await page.locator('#counterFind').waitFor();
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 if(s.n!==1)assert.match(await page.locator('.counterTop').innerText(),/수정과 취소/);
 if(s.n%2===0)assert.equal(await page.evaluate(()=>S.layout),'classic');
 if(s.n%3===0)assert.equal(await page.evaluate(()=>S.large),true)
}
async function fill(s,event){
 const p=s.page;await find(s);
 await click(p,'[data-fn=counterJoin]');await p.selectOption('#field-quickEvent',event.id);
 await click(p,'[data-quick="30000"]');await submit(p);await p.check('[name=confirmed]');
 assert.match(await p.locator('.counterCheck').innerText(),/20,000원/)
}
async function finish(s){
 const p=s.page;await p.locator('.counterComplete').waitFor();
 await click(p,'.counterComplete [data-fn=counterReset]');await p.locator('#counterFind').waitFor()
}
let browser;
try{
 await enter(seats[0]);const main=seats[0].desk;
 const day=(await main.state()).today;
 const values=seats.map(s=>`('A${s.code}','01','연습신도${s.code}','010-0000-88${s.code}','.')`);
 for(let i=0;i<extraMembers;i++){
  const code=String(i).padStart(5,'0');
  values.push("('B"+code+"','01','추가연습"+code+"','','.')")
 }
 if(extraMembers)log('Generated member registry',{total:values.length});
 const stage=await main.api('bridge/file',upload('INSERT INTO sindo2(mcode,rcode,irum,handphone,ox) VALUES '+values.join(',')+';','backup_연습.sql'));
 assert.equal(stage.proof.people,count+extraMembers);await main.api('bridge/apply',{ticket:stage.ticket});
 const event=await main.save({kind:'event',name:'접수 연습',category:'연등',day,numberFrom:1,numberTo:count+10,amount:50000});
 await main.api('network',{op:'start',address:'127.0.0.1'});
 const files=tickets(await main.api('network',{op:'batch',name:'접수',start:2,count:count-1,counterOnly:true},200,true));
 assert.equal(files.size,count-1);
 browser=await chromium.launch({executablePath:process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--disable-background-networking','--no-first-run','--disable-extensions']});
 for(let i=0;i<count;i+=3){
  await Promise.all(seats.slice(i,i+3).map(async s=>{
   if(s.n>1)await enter(s);await open(s,files)
  }));
  if(os.freemem()<1024*1024*960)throw Error('low local memory during app and tab startup');
 }
 const net=(await main.api('status')).network;
 assert.equal(net.peers.length,count-1);assert.equal(net.waiting,0);
 assert(net.peers.every(x=>x.counterOnly));
 log('Separate apps and browser profiles. Counter invitations accepted through the UI',{alternate:alternate?Math.floor(count/2):0});
 await together(s=>fill(s,event));
 const sent=Date.now();
 await together(async s=>{
  await submit(s.page);await s.page.locator('.counterComplete').waitFor();
  assert.match(await s.page.locator('.counterComplete').innerText(),/20,000원/);
  return Date.now()-sent
 });
 const first=await main.state(),entries=first.rows.filter(r=>r.kind==='request');
 assert.equal(entries.length,count);assert.equal(new Set(entries.map(r=>r.place)).size,count);
 assert.equal(new Set(entries.map(r=>r.link)).size,count);
 assert.equal(first.rows.filter(r=>r.kind==='ledger').reduce((n,x)=>n+x.amount,0),count*30000);
 assert.equal(new Set(entries.map(r=>r.author)).size,count);
 log('Parallel partial payments, distinct assigned places and station authors',{maxMs:Date.now()-sent,paid:count*30000});
 await together(finish);
 await together(async s=>{
  const p=s.page;await find(s);await click(p,'[data-fn=counterPay]');
  await click(p,'[data-quick=all]');await submit(p);await p.check('[name=confirmed]')
 });
 const second=Date.now();
 await together(async s=>{await submit(s.page);await finish(s)});
 const paid=await main.state();
 assert.equal(paid.rows.filter(r=>r.kind==='ledger').length,count*2);
 for(const r of entries)assert.equal(paid.rows.filter(x=>x.requestId===r.id).reduce((n,x)=>n+x.amount,0),50000);
 log('Parallel second payments, each registration paid exactly once in full',{maxMs:Date.now()-second,paid:count*50000});
 // Show the same unpaid balance at every workstation before sending any payment.
 const original=paid.rows.find(r=>r.kind==='member'&&r.name==='연습신도01');
 const extra=await main.save({kind:'request',link:original.id,name:'한 건 대조',category:'기도',day,amount:12000});
 await together(async s=>{
  const p=s.page;await click(p,'[data-fn=refresh]');
  await p.waitForFunction(v=>S.version>=v,paid.version+1);
  await find(s,'01');await click(p,'[data-fn=counterPay]');
  await click(p,'[data-quick=all]');await submit(p);await p.check('[name=confirmed]');
  assert.match(await p.locator('.counterCheck').innerText(),/12,000원/)
 });
 const results=await together(async s=>{
  const p=s.page;await submit(p);
  await p.locator('.counterComplete,#layer .alert:not([hidden])').first().waitFor();
  const success=await p.locator('.counterComplete').isVisible();
  if(!success)assert.match(await p.locator('#layer .alert').innerText(),/미납|달라졌|대조/);
  return success
 });
 assert.equal(results.filter(Boolean).length,1);
 const final=await main.state();const postings=final.rows.filter(r=>r.kind==='ledger');
 assert.equal(postings.filter(x=>x.requestId===extra.id).length,1);
 const total=postings.reduce((sum,x)=>sum+x.amount,0);
 assert.equal(total,count*50000+12000);
 await together(async s=>{
  assert.deepEqual(s.errors,[]);
  const status=await s.desk.api('status');
  assert(!status.counterWatch?.pending);
  const visible=await s.desk.state();
  assert.equal(visible.version,final.version);
  assert.equal(visible.rows.filter(r=>r.kind==='ledger').reduce((n,x)=>n+x.amount,0),total)
 });
 log('PASS one winner for one shared balance. Every desk sees the same final total',{postings:postings.length,paid:total,competing:count,blocked:count-1});
 const office=await browser.newPage({locale:'ko-KR',timezoneId:'Asia/Seoul',viewport:{width:1300,height:810}});
 await office.route('**/*',r=>new URL(r.request().url()).origin===main.url.origin?r.continue():r.abort());
 await office.goto(main.url.href);
 await office.click('#nav [data-go=ledger]');await office.click('[data-fn=finance]');await office.click('[data-fn=handover]');
 await office.locator('.cashLine').first().waitFor();
 assert.equal(await office.locator('.cashLine').count(),count);
 for(let i=0;i<count;i++){
  const row=office.locator('.cashLine').nth(i),name=await row.locator('b').first().textContent();
  const posted=postings.filter(p=>p.author===name&&p.method==='현금');
  assert(posted.length>=2);
  await row.locator('[data-amount=actual]').fill(String(posted.reduce((a,p)=>a+p.amount,0)));
  assert.equal(await row.locator('#cashDiff'+i).innerText(),'일치');
 }
 assert((await office.innerText('#cashSummary')).includes('일치 '+count+'곳'));
 await office.evaluate(()=>window.print=()=>{});await office.click('#cashPrint');
 await office.locator('#paper .cashReport').waitFor({state:'attached'});
 assert(!(await office.locator('#paper').textContent()).includes('연습신도'));
 await office.pdf({path:'artifacts/office-cash.pdf',format:'A4',printBackground:true});
 assert.equal((await main.state()).version,final.version);
 log('PASS printed cash worksheet for every desk without changing the book',{desksChecked:count});
}finally{
 if(browser)await browser.close();
 await Promise.allSettled(seats.slice(1).map(s=>s.desk?.stop()));
 if(seats[0].desk)await seats[0].desk.stop()
}
