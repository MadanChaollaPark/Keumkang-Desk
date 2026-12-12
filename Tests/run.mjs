import {testPort} from './loopback.mjs';
import {chromium} from 'playwright-core';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const defaultExe='./bin/Release/net10.0-windows/win-x64/Haeju.exe';
export async function launch(action,{demo=true,width=1440,height=960,seed=null,lan=false,port=0,offline=false,entry='',book='',exe=process.env.EXE||defaultExe}={}){
 fs.mkdirSync('artifacts',{recursive:true});const root=fs.mkdtempSync(path.resolve('artifacts/run-')), endpoint=path.join(root,'endpoint.txt');
 if(lan)port=await testPort(port);
 if(seed)await seed(root);
 const proc=spawn(path.resolve(exe),['--headless','--data',root,...(demo?['--demo']:[]),...(lan?['--test-loopback','--test-port',String(port)]:[]),...(entry?[entry]:[]),...(book?['--book',book]:[]),'--endpoint',endpoint],{windowsHide:true,stdio:'ignore'});
 let url,browser;
 try{
  for(let n=0;n<400&&!fs.existsSync(endpoint);n++){
   await wait(100);
   if(proc.exitCode!=null)throw Error(fs.existsSync(endpoint+'.error')?fs.readFileSync(endpoint+'.error','utf8'):'failed to start');
  }
  url=new URL(fs.readFileSync(endpoint,'utf8'));fs.unlinkSync(endpoint);
  browser=await chromium.launch({executablePath:process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--disable-background-networking','--no-first-run','--disable-extensions']});
  const context=await browser.newContext({viewport:{width,height},locale:'ko-KR',timezoneId:'Asia/Seoul',acceptDownloads:true});
  const page=await context.newPage();page.setDefaultTimeout(4000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(e.type()==='error')errors.push(e.text().replace(/#[0-9a-f]{64}/g,'#redacted'))});
  await context.route('**/*',route=>{const u=new URL(route.request().url()); if(u.origin===url.origin)return route.continue();errors.push('unexpected external request');return route.abort()});
  await page.goto(url.href);
  try{
   if(offline)await page.locator('.offlineDesk').waitFor({timeout:16000});
   else await page.locator(entry==='--setup'?'.setupGuide':entry==='--connect'?'.setupClient':entry==='--transition'?'.bridgeFlow':(entry==='--restore'||entry==='--rescue')?'#utility':entry==='--counter'?'.counterPage':'.hero').waitFor();
   await page.evaluate(()=>document.fonts.ready);
   await action(page,errors,root,url);
   if(errors.length)throw Error(JSON.stringify(errors));
  }catch(e){console.log('Browser errors',errors);console.log('tail', (await page.locator('body').innerText()).slice(-420));await page.screenshot({path:'artifacts/failed.png'});throw e}
 }finally{
  if(browser)await browser.close();
  if(url)await fetch(url.origin+'/api/test-stop',{method:'POST',headers:{Authorization:'Bearer '+url.hash.slice(1)}}).catch(()=>{});
  for(let i=0;i<35&&proc.exitCode==null;i++)await wait(100);
  if(proc.exitCode==null)proc.kill();
 }
}
