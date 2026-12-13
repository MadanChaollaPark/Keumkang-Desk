// Check the architecture choices without starting the real office or reading
// any local settings. Execute copies with START replaced by ECHO only.
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {temp} from './fixture.mjs';

const kit=path.resolve(process.argv[2]);
const target=temp('가상 창구 & 복사! (1) ');
const names={
 'Open-Kumgang.cmd':' --transition',
 'Open-Haeju.cmd':'',
 'Connect-Desk.cmd':' --connect',
 'Check-PC.cmd':' --survey',
 'Practice.cmd':' --demo --counter'
};
let tests=0;
for(const [name,options] of Object.entries(names)){
 const raw=fs.readFileSync(path.join(kit,name),'ascii');
 const parts=raw.split('\r\n');
 assert.deepEqual(parts,['@echo off','setlocal DisableDelayedExpansion','set "APP=x86"',
  'if /I "%PROCESSOR_ARCHITECTURE%"=="AMD64" set "APP=x64"',
  'if /I "%PROCESSOR_ARCHITEW6432%"=="AMD64" set "APP=x64"',
  'start "" "%~dp0%APP%\\Haeju.exe"'+options,'']);
 const probe=raw.replace('start "" ','echo ');
 fs.writeFileSync(path.join(target,name),probe,{encoding:'ascii',flag:'wx'});
 // Windows rewrites WOW64 environment variables at process creation.
 // Exercise both actual shells and set the 32-bit-only case after launch.
 const simulated='32-'+name;
 fs.writeFileSync(path.join(target,simulated),'@echo off\r\nset "PROCESSOR_ARCHITECTURE=x86"\r\nset "PROCESSOR_ARCHITEW6432="\r\n'+probe,
  {encoding:'ascii',flag:'wx'});
 for(const [dir,script,arch] of [['System32',name,'x64'],['SysWOW64',name,'x64'],['System32',simulated,'x86']]){
  const out=spawnSync(path.join(process.env.SystemRoot,dir,'cmd.exe'),['/d','/u','/q','/c',script],{
   windowsHide:true,encoding:'utf16le',cwd:target,timeout:15000
  });
  assert.equal(out.status,0);
  const expected=path.join(target,arch,'Haeju.exe');
  assert.equal(out.stdout.trim(),'"'+expected+'"'+options);
  assert(fs.statSync(path.join(kit,arch,'Haeju.exe')).size>10e6);
  tests++;
 }
}
console.log('PASS',tests,'Office launcher cases including 32-bit CMD on x64 Windows, Korean folders and shell punctuation. No application or profile opened');
