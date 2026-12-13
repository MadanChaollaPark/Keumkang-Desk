// Run with Tests/Verify-Transition.ps1. Uses synthetic fixtures on loopback only.
// Generate twenty offline reports from isolated fixtures, then group them in the browser.
import {launch} from './run.mjs';
import {temp} from './fixture.mjs';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const out=temp('검증용 임시 사무실 & 지점-');
const fixture=(folder,i)=>fs.writeFileSync(path.join(folder,'fixture.ini'),
 '[local]\nSERVER='+ (i===20?'localhost':(i===19?'':'group-'+(i<14?'a':'b')+'.example.invalid'))+'\nPORT=3306\nDB=training\nUID=synthetic_user\nPWD=fictional_test_only\n[DB]\nMAINCOM='+(i===9?'main':(i===15?'aws':'client'))+'\n');
const paths=[],started=Date.now();
for(let i=1;i<=20;i++){
 const folder=temp('검증용 가상 창구-'),name='Haeju-'+String(i).padStart(2,'0')+'.hcheck';
 if(i!==19)fixture(folder,i);
 if(i===15||i===9){
  fs.mkdirSync(path.join(folder,'backup'));
  fs.writeFileSync(path.join(folder,'backup','backup_2026년12월11일.sql'),'fictional marker');
 }
 const target=path.join(out,name);
 const cmd=(desk=i)=>spawnSync(i===1?process.env.EXE:process.env.HAEJU_ALT_DESK,['--survey','--headless','--data',folder,'--desk',String(desk),'--report',target],{windowsHide:true,timeout:18000});
 const first=cmd();assert.equal(first.status,0);
 const raw=fs.readFileSync(target,'utf8'),data=JSON.parse(raw);
 assert.equal(data.desk,i);assert.equal(data.version,2);
 assert.equal(data.data.app,i===1?'x64':'x86');assert.equal(data.data.release,process.env.HAEJU_VERIFY_RELEASE||'2.1.1');
 if(i===9||i===15){assert.equal(data.data.copies,1);assert.equal(data.data.externalBackup,true)}
 assert(!/fictional|\.invalid|training|synthetic|MAINCOM|backup_|marker|\.ini|\\|localhost/i.test(raw));
 if(i===2||i===9){assert.notEqual(cmd(3).status,0);assert.equal(fs.readFileSync(target,'utf8'),raw)}
 paths.push(target);
}
assert.equal(fs.readdirSync(out).length,20);
await launch(async (page,errors)=>{
 const initial=await page.evaluate(()=>({version:S.version,size:db.size}));
 let outgoing=0;
 page.on('request',r=>{
  if(/hcheck|example\.invalid|training|copies":|seen":|externalBackup":/.test(r.postData()||''))outgoing++
 });
 await page.click('[data-fn=survey]');await page.locator('#surveyInput').waitFor();
 await page.locator('#surveyInput').setInputFiles(paths.reverse());
 await page.waitForFunction(()=>document.querySelectorAll('#surveyReview tbody tr').length===20);
 assert.equal(await page.locator('.surveyGroups>div').count(),2);
 assert.match(await page.locator('#surveyReview h3').innerText(),/20.*2종.*2대/);
 const groups=await page.locator('#surveyReview tbody tr td:nth-child(2)').allTextContents();
 assert.deepEqual(groups,[...Array(13).fill('A'),...Array(5).fill('B'),'별도 대조','별도 대조']);
 assert.match(await page.locator('.surveyExport').innerText(),/외부백업 후보 PC\s+09 · 15/);
 await page.evaluate(()=>window.print=()=>{});
 await page.click('#surveyPrint');
 assert.equal(await page.locator('#paper tbody tr').count(),20);
 assert.deepEqual(await page.evaluate(()=>({version:S.version,size:db.size})),initial);
 assert.equal(outgoing,0);
 assert.equal(errors.length,0)
},{demo:false,entry:'--transition',width:1280,height:830,seed:f=>fixture(f,1)});
console.log(JSON.stringify({event:'PASS',seconds:(Date.now()-started)/1000,created:20,groups:[13,5],externalCandidates:[9,15],separate:2,overwritePrevented:2,printedRows:20,uploadRequests:0,recordChanges:0}));
