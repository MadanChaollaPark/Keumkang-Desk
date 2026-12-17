import {deskTest,temp} from './fixture.mjs';
import {launch} from './run.mjs';
import {gzipSync} from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const folder=temp('picker-');
const data="INSERT INTO sindo1(mcode,daeju) VALUES ('011','연습보살');";
function populate(root){
 const selected=path.join(root,'selected'),dir=path.join(selected,'외장 보관','주 PC');
 fs.mkdirSync(dir,{recursive:true});
 fs.writeFileSync(path.join(dir,'backup_2026년12월12일.sql.gz'),gzipSync(data));
 fs.writeFileSync(path.join(dir,'backup_잘못된.sql.txt'),data);
 fs.writeFileSync(path.join(dir,'이름변경.sql'),data);
 fs.writeFileSync(path.join(dir,'backup_빈파일.sql'),'');
 const other=path.join(root,'elsewhere');
 fs.mkdirSync(other);fs.writeFileSync(path.join(other,'backup_private.sql'),data);
 fs.symlinkSync(other,path.join(selected,'별도'),'junction');
 fs.writeFileSync(path.join(root,'fixture.ini'),'[local]\nSERVER=localhost\nPORT=3306\nDB=synthetic\nUID=only\nPWD=fixture-only\n');
 return dir;
}
await deskTest(async({api,state})=>{
 assert.equal((await api('bridge/folder',{directory:'C:\\'})).cancelled,true);
 const dir=populate(folder);
 const scan=await api('bridge/folder',{path:'..\\elsewhere'});
 assert.equal(scan.count,1);assert.equal(scan.partial,false);
 assert.match(scan.files[0].location,/외장 보관.*주 PC.*backup_2026년12월12일.sql.gz/);
 assert(!JSON.stringify(scan).includes('picker-'));
 const {id}=scan.files[0];
 const manual=await api('bridge/location',{id,fromFolder:true});
 assert.equal(manual.path,path.join(dir,'backup_2026년12월12일.sql.gz'));
 assert.match(manual.source,/직접 선택/);
 await api('bridge/pick',{id,fromFolder:true},400);
 await api('bridge/pick',{confirm:true,id},409);
 await api('bridge/pick',{confirm:true,id:'..\\elsewhere\\backup_private.sql',fromFolder:true},409);
 const preview=await api('bridge/pick',{confirm:true,id,fromFolder:true});
 assert.equal(preview.total,1);assert.equal(preview.example[0].name,'연습보살');
 fs.renameSync(dir,dir+'-moved');
 await api('bridge/pick',{confirm:true,id,fromFolder:true},409);
 assert.equal((await state()).rows.length,0);
 const base=path.join(folder,'selected');
 const deep=path.join(base,'too-deep',...Array(11).fill('next'));
 fs.mkdirSync(deep,{recursive:true});fs.writeFileSync(path.join(deep,'backup_missing.sql'),data);
 for(let n=0;n<35;n++)fs.writeFileSync(path.join(base,'backup_'+n+'.SQL'),data);
 const more=await api('bridge/folder',{});
 assert.equal(more.partial,true);assert.equal(more.count,36);assert.equal(more.files.length,30);
 console.log('PASS explicit folder, no path parameters, no junction traversal, partial results, 30 latest, disconnected drive and Korean GZip');
},{folder});
await deskTest(async({api})=>{await api('bridge/folder',{},403)},{demo:true});
// Simulate an installation pointing at a different local folder. The headless
// discovery root is confined to this synthetic desk, even for absolute paths.
function configuredFolder(root){
 const installed=path.join(root,'installed'),other=path.join(root,'외부 & 보관');
 fs.mkdirSync(installed);fs.mkdirSync(other);
 const ini=path.join(installed,'path.ini');
 fs.writeFileSync(ini,'[settings]\r\nBACKUP_PATH="'+other+'"\r\n');
 for(const name of ['backup_one.sql','backup_two.sql'])fs.writeFileSync(path.join(other,name),data);
 return {ini,other}
}
await deskTest(async({folder,api,state})=>{
 const {ini,other}=configuredFolder(folder);
 const discover=()=>api('bridge/backups?configured=1');
 assert.deepEqual(await api('bridge/backups'),[]);
 const files=await discover();assert.equal(files.length,2);
 assert(!JSON.stringify(files).includes('외부 & 보관'));
 const {id}=files[0],choice={id,configured:true};
 await api('bridge/location',{id,path:other},409);
 const info=await api('bridge/location',choice);
 assert.equal(path.dirname(info.path),other);assert.match(info.source,/path\.ini/);
 await api('bridge/pick',choice,400);await api('bridge/pick',{id,confirm:true},409);
 const preview=await api('bridge/pick',{...choice,confirm:true});
 assert.equal(preview.total,1);assert(!JSON.stringify(preview).includes('외부 & 보관'));
 assert.deepEqual(await api('bridge/backups'),[]);
 const redirected=path.join(folder,'redirected');
 fs.symlinkSync(other,redirected,'junction');
 fs.writeFileSync(ini,'BACKUP_PATH='+redirected);
 assert.deepEqual(await discover(),[]);
 await api('bridge/pick',{...choice,confirm:true},409);
 assert.equal((await state()).rows.length,0);
 console.log('PASS opt-in path.ini, local paths only on request, stale selection and junction refused')
});
await launch(async(page,errors,root)=>{
 await page.click('.bridgeFlow [data-fn=knownBackup]');
 await page.click('#layer [data-fn=configuredBackup]');
 const select=page.locator('#field-candidate'),allow=page.locator('#utility [name=allow]');
 const paths=page.locator('#backupPaths');
 await paths.filter({hasText:'path.ini'}).waitFor();
 const first=await paths.textContent();assert(first.includes(path.join(root,'외부 & 보관')));
 await allow.check();await select.selectOption({index:1});
 assert(!await allow.isChecked());await allow.check();assert.notEqual(await paths.textContent(),first);
 await page.click('#layer [data-fn=knownBackup]');
 await page.locator('#layer [data-fn=configuredBackup]').waitFor();
 assert.equal(await select.count(),0);
 await page.click('#layer [data-fn=configuredBackup]');await page.click('#compareList');
 for(const box of await page.locator('[name=candidate]').all())await box.check();
 await allow.check();await page.click('#utility [type=submit]');
 await page.locator('#compareResults').waitFor();
 const cards=await page.locator('.copyCard h3').allTextContents();
 assert.equal(cards.length,2);assert(cards.every(title=>title.includes('path.ini')&&title.includes(root)));
 assert(cards.some(title=>title.includes('backup_one.sql'))&&cards.some(title=>title.includes('backup_two.sql')));
 await page.check('[name=chosen][value="2"]');await page.check('[name=verified]');
 await page.click('#utility [type=submit]');await page.locator('#utility [data-bridge-ticket]').waitFor({state:'attached'});
 assert.match(await page.innerText('#layer'),/연습보살/);
 console.log('PASS manual search, full path, reset on change, return to defaults and separate preview')
},{demo:false,seed:configuredFolder,entry:'--transition'});
await launch(async page=>{
 const click=s=>page.locator(s).first().click();
 await click('.bridgeFlow [data-fn=externalFolder]');
 await page.locator('select[name=candidate]').waitFor();
 assert.match(await page.locator('select[name=candidate]').innerText(),/주 PC/);
 await page.locator('#backupPaths').filter({hasText:'직접 선택한 폴더'}).waitFor();
 assert.match(await page.innerText('#backupPaths'),/selected.*주 PC.*backup_2026년12월12일.sql.gz/);
 await page.screenshot({path:'artifacts/external.png'});
 await page.locator('input[name=installed]').check();
 await page.locator('#utility [type=checkbox][required]').check();
 await click('#layer [type=submit]');
 await page.locator('#layer input[name=verified]').waitFor();
 assert.match(await page.locator('#layer').innerText(),/연습보살/);
 await page.locator('#layer input[name=verified]').check();await click('#layer [type=submit]');
 await page.locator('.bridgeStatus').waitFor();
 await click('[data-fn=compareSource]');
 await page.waitForFunction(()=>document.querySelector('.sourceCode')?.textContent.includes('-'));
 const code=await page.locator('.sourceCode').textContent();
 assert((await page.locator('.bridgeLabel').textContent()).includes(code));
 console.log('PASS transition folder button, preview, explicit source association and book code');
},{demo:false,seed:populate,entry:'--transition'});
