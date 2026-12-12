// Temporary executable profile and test-only requests to the local desk.
import {testPort} from './loopback.mjs';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
export const nonce=()=>crypto.randomUUID().replaceAll('-','');
export function temp(prefix='spec-'){
 const parent=path.resolve(process.env.DESK_TEST_ROOT||'artifacts');
 fs.mkdirSync(parent,{recursive:true});return fs.mkdtempSync(path.join(parent,prefix))
}
export function upload(data,name,extra={}){
 const parts=new FormData();parts.append('file',new Blob([data]),name);
 for(const [k,v] of Object.entries(extra))parts.append(k,v);
 return parts;
}
export async function launchDesk({folder=temp(),demo=false,lan=false,port=0,book='',rescue=false,offline=false,exe=process.env.EXE||'bin/Release/net10.0-windows/win-x64/Haeju.exe'}={}){
 if(lan)port=await testPort(port);
 const ep=path.join(folder,nonce()+'.txt');
 const p=spawn(path.resolve(exe),['--headless','--data',folder,'--endpoint',ep,...(book?['--book',book]:[]),...(demo?['--demo']:[]),...(rescue?['--rescue']:[]),...(lan?['--test-loopback','--test-port',String(port)]:[])],{windowsHide:true,stdio:'ignore'});
 try{
  for(let i=0;i<450&&!fs.existsSync(ep);i++){
   assert.equal(p.exitCode,null,'desk failed to start');await wait(100);
  }
  let value='';
  for(let i=0;i<40;i++){
   try{value=fs.readFileSync(ep,'utf8');if(value)break}
   catch(e){if(e.code!=='EBUSY')throw e}
   await wait(50)
  }
  const url=new URL(value);fs.unlinkSync(ep);
  assert.equal(url.hostname,'127.0.0.1');const token=url.hash.slice(1);
  let instance='';
  async function api(route,body,status=200,raw=false){
   const headers={Authorization:'Bearer '+token,'X-Desk-Instance':instance};
   if(body&&!(body instanceof FormData)){headers['Content-Type']='application/json';body=JSON.stringify(body)}
   const res=await fetch(url.origin+'/api/'+route,{headers,method:body?'POST':'GET',body,signal:AbortSignal.timeout(75000)});
   if(res.status!==status)throw Error(`${route} expected ${status} got ${res.status} ${(await res.text()).slice(0,160)}`);
   if(raw)return new Uint8Array(await res.arrayBuffer());
   const data=await res.json();if(data.instance)instance=data.instance;return data
  }
  async function stop(){
   if(p.exitCode!==null)return;
   try{await api('test-stop',{});for(let i=0;i<120&&p.exitCode===null;i++)await wait(100);assert.equal(p.exitCode,0)}
   finally{if(p.exitCode===null)p.kill()}
  }
  // Only the isolated test process started above can be interrupted by this function.
  async function interrupt(){
   assert(p.pid&&p.exitCode===null);assert(p.kill());
   for(let i=0;i<90&&p.exitCode===null&&p.signalCode===null;i++)await wait(100);
   assert(p.exitCode!==null||p.signalCode!==null)
  }
  const save=(row,options={},code=200)=>api('save',{op:'save',nonce:nonce(),row,...options},code);
  const state=()=>api('state');
  const command=(op,options={},code=200)=>api('work',{op,nonce:nonce(),...options},code);
  if(offline)await api('state',undefined,typeof offline==='number'?offline:503);else await state();
  return {folder,api,state,save,command,stop,interrupt,url};
 }catch(e){if(p.exitCode===null)p.kill();throw e}
}
export async function deskTest(fn,options={}){
 const d=await launchDesk(options);
 try{return await fn(d)}finally{await d.stop()}
}
