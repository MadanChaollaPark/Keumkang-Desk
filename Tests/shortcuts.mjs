import {deskTest,temp} from './fixture.mjs';
import {launch} from './run.mjs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const folder=temp('shortcut-'),root=path.join(folder,'shortcut-test'),desktop=path.join(root,'Desktop');
const hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const mode=(api,name='counter',code=200)=>api('shortcut',{mode:name,confirm:true},code);
const read=f=>{
 assert(path.dirname(f)===desktop&&f.endsWith('.lnk')&&fs.existsSync(f));
 const result=execFileSync('pwsh',['-NoLogo','-NoProfile','-NonInteractive','-Command',`
 $ErrorActionPreference='Stop'
 $item=(New-Object -ComObject WScript.Shell).CreateShortcut($env:HAEJU_FIXTURE_LINK)
 @{exe=$item.TargetPath;args=$item.Arguments;dir=$item.WorkingDirectory}|ConvertTo-Json -Compress
 `],{env:{...process.env,HAEJU_FIXTURE_LINK:f},windowsHide:true,encoding:'utf8',timeout:15000});
 return JSON.parse(result)
};
let binary,id;
const actual=path.resolve(process.env.EXE||'bin/Release/net10.0-windows/win-x64/Haeju.exe');
const packaged=!fs.existsSync(path.join(path.dirname(actual),'Haeju.dll'));
await deskTest(async({api,state,save})=>{
 await save({kind:'member',name:'바로가기 연습'});const s=await state();
 await api('shortcut',{mode:'counter'},400);await mode(api,'..\\other',400);
 assert(!fs.existsSync(root));
 const own=await mode(api);assert.equal(own.label,'해주 간편 창구');
 const target=path.join(desktop,own.label+'.lnk'),link=read(target);
 binary=link.exe;
 assert.equal(link.args,'--counter');assert.equal(path.dirname(binary),link.dir);
 assert.equal(hash(binary),hash(actual));
 if(packaged){
  assert(binary.startsWith(path.join(root,'apps')+path.sep));assert.notEqual(binary,actual);
  assert.deepEqual(fs.readdirSync(link.dir),['Haeju.exe'])
 }
 await mode(api);
 const home=read(path.join(desktop,(await mode(api,'home')).label+'.lnk'));
 assert.equal(home.args,'');assert.equal(home.exe,binary);
 fs.writeFileSync(target,'unrelated');
 await mode(api,'counter',409);
 assert.equal(fs.readFileSync(target,'utf8'),'unrelated');
 assert.deepEqual(await state(),s);
 id=(await api('books',{op:'new',name:'시범 장부'})).id;
 console.log('PASS fixed link targets, invalid mode, repeat creation, collision refusal, unchanged records, published copy = '+packaged)
},{folder});
await deskTest(async({api,state})=>{
 const ref=await mode(api);
 const info=read(path.join(desktop,ref.label+'.lnk'));
 assert.equal(info.args,'--counter --book '+id);assert.equal(info.exe,binary);
 assert.equal((await state()).rows.length,0);
},{folder,book:id,exe:binary});
await deskTest(async({state})=>assert.equal((await state()).rows[0].name,'바로가기 연습'),{folder,exe:binary});
await deskTest(async({api})=>{await mode(api,'counter',403)},{demo:true});
await launch(async(page,errors,base)=>{
 await page.locator('[data-fn=shortcut]').first().click();
 assert.equal(await page.locator('#field-mode').inputValue(),'counter');
 await page.locator('#layer [type=submit]').click();
 await page.locator('#window-title').filter({hasText:'만들었습니다'}).waitFor();
 assert(fs.existsSync(path.join(base,'shortcut-test','Desktop','해주 간편 창구.lnk')));
 console.log('PASS launch copied app in isolated profile, named book argument, practice protection and counter shortcut button')
},{entry:'--counter',demo:false});
