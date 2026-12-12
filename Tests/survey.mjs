import {launch} from './run.mjs';
import {launchDesk,temp} from './fixture.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync,execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';

const mock=(folder,server,extra='')=>{
 fs.writeFileSync(path.join(folder,'fixture.ini'),`[server]\nSERVER=${server}\nPORT=3306\nDB=example_office\nUID=sample_user\nPWD=never-expose-in-survey\n${extra}`);
};
const base=temp('survey-'),exe=path.resolve(process.env.EXE||'bin/Release/net10.0-windows/win-x64/Haeju.exe');
function read(number,server,style=''){
 const folder=fs.mkdtempSync(path.join(base,'desk-')),target=path.join(folder,'sample.hcheck');
 if(server)mock(folder,server,style==='duplicate'?'SERVER=server.invalid\n':style==='alt'?'[DB]\nMAINCOM=main\n':style);
 if(style==='alt')fs.writeFileSync(path.join(folder,'fixture-alt.ini'),'different');
 if(number===1){
  fs.mkdirSync(path.join(folder,'backup'));
  fs.writeFileSync(path.join(folder,'backup','backup_2026년12월12일.sql'),'not SQL, fake person data');
 }
 const before=fs.readdirSync(folder);
 const run=(out,n)=>spawnSync(exe,['--survey','--headless','--data',folder,'--desk',String(n),'--report',out],{windowsHide:true,timeout:20000});
 const execution=run(target,number);
 assert.equal(execution.status,0);assert.equal(execution.stdout.length+execution.stderr.length,0);
 const contents=fs.readFileSync(target,'utf8'),report=JSON.parse(contents);
 assert.equal(report.desk,number);assert.equal(report.version,2);
 assert(['x64','x86','arm64'].includes(report.data.windows));assert(['x64','x86'].includes(report.data.app));assert.match(report.data.release,/^\d+\.\d+\.\d+$/);
 assert.doesNotMatch(contents,/sample_user|never-expose|example_office|invalid|backup_|fake person|127\.|\.ini|\\\\|[가-힣]/);
 if(number===1){
  assert.equal(report.data.copies,1);assert(report.data.latest);
  assert.notEqual(run(target,2).status,0);
  assert.equal(fs.readFileSync(target,'utf8'),contents);
  assert.notEqual(run(path.join(folder,'bad.txt'),3).status,0);
  assert.notEqual(run(path.join(folder,'bad.hcheck'),21).status,0)
 }
 assert.deepEqual(fs.readdirSync(folder).sort(),[...before,'sample.hcheck'].sort());
 return report
}
const sample=read(1,'group-a.example.invalid.','[DB]\nMAINCOM=main\n');
const same=read(2,'GROUP-A.example.invalid','MAINCOM=main\n[db]\nmaincom=client\n');
const other=read(3,'group-b.example.invalid','[DB]\nMAINCOM="aws"\n');
assert.equal(sample.data.code,same.data.code);assert.notEqual(sample.data.code,other.data.code);
const reports=[sample,same,other,read(4,'localhost'),read(5,'127.0.0.1'),read(6,'::1'),read(7,'::ffff:127.0.0.1'),read(8,''),read(9,'example.invalid','duplicate'),read(10,'example.invalid','alt')];
assert.deepEqual(reports.slice(3).map(x=>x.data.source),['local','local','local','local','none','uncertain','uncertain']);
assert(reports.slice(3).every(x=>!x.data.code));
for(let i=11;i<=20;i++)reports.push({...same,desk:i});
assert.deepEqual(reports.slice(0,4).map(x=>x.data.externalBackup),[true,false,true,undefined]);
assert.equal(reports[9].data.externalBackup,undefined);
assert.equal(read(14,'example.invalid','[DB]\nMAINCOM=main\nMAINCOM=aws\n').data.externalBackup,undefined);
assert.equal(read(15,'example.invalid','[other]\nMAINCOM=main\n').data.externalBackup,undefined);
const {windows,app,release,externalBackup,...legacy}=sample.data;
reports[10]={...sample,desk:11,version:1,data:legacy};
reports[11]={...sample,desk:12,data:{...sample.data,windows:'x86',app:'x86'}};
reports[12]={...sample,desk:13,data:{...sample.data,windows:'arm64',release:'2.0.0'}};
console.log('PASS offline checks skip local or unclear settings, group matching configurations, omit secrets and backup contents, refuse overwrites, create no book');

const fakeReport=r=>({name:'desk.hcheck',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(r))});
await launch(async (p,errors,root,url)=>{
 const open=async()=>{await p.click('[data-fn=survey]');await p.locator('#surveyInput').waitFor()};
 const files=async items=>p.locator('#surveyInput').setInputFiles(items.map(fakeReport));
 const count=async()=>p.locator('#surveyReview tbody tr').count();
 await open();assert((await p.locator('#layer').innerText()).includes(sample.data.code));
 const initial=await p.evaluate(()=>({version:S.version,size:db.size}));
 const network=[];
 p.on('request',r=>{if(/hcheck|example_office|server\.invalid|copies":|seen":/.test(r.postData()||''))network.push('report in outgoing request')});
 await p.selectOption('#field-surveyDesk','01');
 const downloading=p.waitForEvent('download');await p.click('#surveySave');
 const saved=await downloading;assert.equal(saved.suggestedFilename(),'Haeju-01.hcheck');
 const result=JSON.parse(fs.readFileSync(await saved.path(),'utf8'));assert.equal(result.data.code,sample.data.code);
 assert.equal(result.desk,1);
 await p.screenshot({path:'artifacts/survey-save.png'});
 await files([result,result]);await p.locator('.alert:not([hidden])').waitFor();
 assert.match(await p.locator('.alert').innerText(),/두 개/);
 for(const bad of [{...result,data:{...result.data,externalBackup:'true'}},{...result,data:{...result.data,source:'uncertain',code:undefined,externalBackup:true}},{...result,desk:0},{...result,version:3},{...result,data:{...result.data,seen:'2026-02-29 12:30:00'}},{...result,data:{...result.data,windows:'x86',app:'x64'}},{...result,data:{...result.data,app:'internal-office'}},{...result,data:{...result.data,code:'<img src=x>'}},{...result,extra:'unknown'}]){
  await files([bad]);await p.waitForFunction(()=>document.querySelector('.alert:not([hidden])')?.textContent.includes('올바른'));
  assert(await p.locator('#surveyPrint').isDisabled());assert.equal(await count(),0)
 }
 await files([...reports].reverse());
 await p.waitForFunction(()=>document.querySelectorAll('#surveyReview tbody tr').length===20);
 assert.equal(await p.locator('.surveyGroups>div').count(),2);assert.match(await p.locator('#surveyReview h3').innerText(),/20.*2종.*7대/);
 assert.match(await p.locator('.surveyExport').innerText(),/외부백업 후보 PC\s+01 · 03 · 12 · 13/);
 const codes=await p.locator('#surveyReview tbody tr td:nth-child(2)').allTextContents();
 assert.deepEqual(codes.slice(0,5),['A','A','B','별도 대조','별도 대조']);
 const advice=await p.locator('.surveyArch').allTextContents();assert.equal(advice.length,4);
 for(const fragment of ['11번 PC','12번 PC','13번 PC','x86','ARM64','같은 버전'])assert(advice.join('').includes(fragment));
 assert.equal(await p.locator('#surveyReview tbody tr').nth(11).locator('td').nth(5).innerText(),'x86');
 await p.screenshot({path:'artifacts/survey-groups.png'});
 await p.evaluate(()=>window.print=()=>{});await p.click('#surveyPrint');
 assert.equal(await p.locator('#paper tbody tr').count(),20);
 await p.emulateMedia({media:'print'});
 assert(await p.locator('#paper table').evaluate(table=>{
  table.style.width='657px';
  const fit=[...table.querySelectorAll('th,td')].every(td=>td.scrollWidth<=td.clientWidth+1);
  table.style.removeProperty('width');return fit
 }));
 assert(await p.locator('#paper').isVisible());assert(!await p.locator('#layer').isVisible());
 const visible=await p.locator('#paper').innerText();
 assert.match(visible,/외부백업 후보 PC\s+01 · 03 · 12 · 13/);
 const pdf='artifacts/print-survey.pdf';await p.pdf({path:pdf,preferCSSPageSize:true});
 if(process.env.PRINT_CHECK==='1'){
  const inf=execFileSync('pdfinfo',[pdf],{encoding:'utf8',windowsHide:true});
  assert.match(inf,/Pages:\s+1/);assert.match(inf,/\(A4\)/);
  const text=process.env.PDF_TEXT_CHECK==='1'?execFileSync('pdftotext',['-layout','-enc','UTF-8',pdf,'-'],{encoding:'utf8',windowsHide:true}):visible;
  assert(text.includes('x86')&&text.includes('arm64')&&text.includes(sample.data.code)&&text.includes('20'));
  assert(!text.includes('저장하고 주 PC에'));
 }
 await p.emulateMedia({media:null});
 await p.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
 await files([other]);await p.waitForFunction(()=>document.querySelector('#surveyReview h3')?.textContent.includes('점검 1 / 20'));
 assert.equal(await count(),20);
 await p.click('#layer [data-fn=close]');assert.equal(await p.locator('#surveyReview').count(),0);
 assert.deepEqual(await p.evaluate(()=>({version:S.version,size:db.size})),initial);assert.deepEqual(network,[]);
 await p.setViewportSize({width:375,height:760});await open();await files(reports);
 await p.locator('.surveyGroups').waitFor();
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector('.modal').scrollWidth<=document.querySelector('.modal').clientWidth+1));
 console.log('PASS save and compare 20 local desk checks, reject duplicates and invalid input, no upload or data write, reselect, print and narrow layout')
},{demo:false,entry:'--transition',width:1280,height:840,seed:f=>mock(f,'group-a.example.invalid')});

const root=temp('survey-local-');mock(root,'localhost');const host=await launchDesk({folder:root,lan:true});
try{
 await host.api('network',{op:'start',address:'127.0.0.1'});
 assert.equal(JSON.parse((await host.api('network',{op:'invite',name:'TEST'})).ticket).sourceCode,undefined);
 console.log('PASS local source settings alone cannot establish a shared book')
}finally{await host.stop()}
