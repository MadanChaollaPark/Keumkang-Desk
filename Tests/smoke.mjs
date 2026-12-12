// Synthetic data only. All test endpoints are on 127.0.0.1.
import {testPort} from './loopback.mjs';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {request} from 'node:https';
const exe=path.resolve(process.argv[2]||'bin/Release/net10.0-windows/win-x64/Haeju.exe');
const parent=path.resolve(process.env.DESK_TEST_ROOT||'artifacts');fs.mkdirSync(parent,{recursive:true});
const root=fs.mkdtempSync(path.join(parent,'check-')), active=new Set();
const nonce=()=>crypto.randomUUID().replaceAll('-','');
const port=await testPort();
async function start(name,demo=false){
 const dest=path.join(root,nonce()+'.txt');
 const proc=spawn(exe,['--headless','--test-loopback','--test-port',String(port),'--endpoint',dest,'--data',path.join(root,name),...(demo?['--demo']:[])],{windowsHide:true,stdio:'ignore'});
 active.add(proc);
 for(let i=0;!fs.existsSync(dest)&&i<450;i++){
  if(proc.exitCode!=null)throw Error('Startup '+proc.exitCode+' '+(fs.existsSync(dest+'.error')?fs.readFileSync(dest+'.error','utf8'):''));
  await wait(100);
 }
 const url=new URL(fs.readFileSync(dest,'utf8'));fs.unlinkSync(dest);let instance='';
 async function api(route,body,expected=200,raw=false){
  const headers={Authorization:'Bearer '+url.hash.slice(1),'X-Desk-Instance':instance};
  if(body && !(body instanceof FormData)){headers['Content-Type']='application/json';body=JSON.stringify(body)}
  const res=await fetch(url.origin+'/api/'+route,{headers,body,method:body?'POST':'GET',signal:AbortSignal.timeout(45000)});
  if(res.status!==expected)throw Error(route+' expected '+expected+' received '+res.status+' '+(await res.text()).slice(0,180));
  if(raw)return new Uint8Array(await res.arrayBuffer());
  const obj=await res.json(); if(obj.instance)instance=obj.instance;return obj;
 }
 async function stop(){await api('test-stop',{});for(let i=0;i<100&&proc.exitCode==null;i++)await wait(100);assert.equal(proc.exitCode,0);active.delete(proc)}
 return {api,stop,url,save:(row,opts={},code=200)=>api('save',{nonce:nonce(),op:'save',row,...opts},code)};
}
function form(data,name,more={}){let body=new FormData();body.set('file',new Blob([data]),name);for(const k in more)body.set(k,more[k]);return body}
function secure(invite,route,obj,instance=''){
 return new Promise((resolve,reject)=>{
  assert.equal(invite.address,'127.0.0.1');const body=Buffer.from(JSON.stringify(obj));
  const req=request({hostname:'127.0.0.1',port,method:'POST',path:'/haeju-'+invite.release+'/api/'+route,agent:false,rejectUnauthorized:false,
    headers:{Authorization:'Bearer '+invite.secret,'Content-Type':'application/json','Content-Length':body.length,'X-Desk-Instance':instance}},res=>{
     let text='';res.setEncoding('utf8');res.on('data',s=>text+=s);res.on('end',()=>res.statusCode===200?resolve(JSON.parse(text)):reject(Error(route+' '+res.statusCode+' '+text.slice(0,100))));
    });
  req.on('error',reject);req.setTimeout(30000,()=>req.destroy(Error('timed out')));
  req.on('socket',s=>s.once('secureConnect',()=>{
   if(s.getPeerCertificate().fingerprint256.replaceAll(':','')!==invite.thumbprint){req.destroy(Error('invalid pin'));return;}
   req.end(body)
  }));
 });
}
try{
 const A=await start('host'), api=A.api, day='2026-12-14';
 assert.equal((await fetch(A.url.origin+'/api/state')).status,401);
 assert.equal((await fetch(A.url.origin+'/api/state',{headers:{Origin:'https://example.invalid',Authorization:'Bearer '+A.url.hash.slice(1)}})).status,403);
 assert.equal((await api('state')).rows.length,0);
 await A.save({kind:'member',name:'테스트 회원'});
 const m=(await api('state')).rows[0];
 await A.save({kind:'member',name:'테스트 가족',link:m.id,relation:'자녀'});
 await A.save(m,{op:'void',reason:'관계 확인'},400);
 await A.save({...m,name:'한글 수정'});
 await A.save({...m,name:'오래된 수정'},{},409);
 const trial=await A.save({kind:'request',link:m.id,name:'기도',amount:100,day},{paid:50,day});
 assert.equal((await api('state')).rows.filter(x=>x.kind==='ledger').length,1);
 const pay={kind:'ledger',name:'잔금',flow:'in',amount:50,day,requestId:trial.id},key=nonce();
 const observed={nonce:key,expectedDue:50,requestRev:(await api('state')).rows.find(x=>x.id===trial.id).rev};
 await A.save(pay,observed);assert((await A.save(pay,observed)).repeated);
 await A.save(pay,{...observed,nonce:nonce()},409);
 await A.save({kind:'ledger',name:'negative',flow:'out',amount:-10,day},{},400);
 await A.save((await api('state')).rows.find(x=>x.kind==='ledger'),{op:'void',reason:'정정'});
 console.log('PASS authentication, origin, family links, stale edits, atomic partial payment, replay, overpayment and void');
 const sql="CREATE TABLE \x60sindo1\x60 (\n \x60mcode\x60 varchar(10),\n \x60daeju\x60 varchar(30), \x60juso\x60 varchar(60), PRIMARY KEY (\x60mcode\x60)\n);\nINSERT INTO \x60sindo1\x60 VALUES ('001','연습용','테스트 1');\nINSERT INTO sindo2 (mcode,rcode,irum,birum,famiry,handphone) VALUES ('001','01','연습용','지혜','본인','010-0000-1111'),('001','02','가족\\'예시','보살','배우자',NULL);\nINSERT INTO youngga (mcode,num,yirum) VALUES ('001',1,'위패 예시');\nINSERT INTO suib (mcode,num,nalja,ghm,keum) VALUES ('001',1,'20261213','시주금',1500);\nDROP TABLE item;";
 const plan=await api('import',form(sql,'fixture.sql'));
 assert.equal(plan.total,4);assert.equal(plan.added.member,2);
 assert(!(await api('state')).rows.some(x=>x.name==='연습용'));
 await api('import',form(sql,'fixture.sql',{confirm:'yes',fingerprint:plan.fingerprint,version:plan.version}),409);
 const reviewed=await api('bridge/file',form(sql,'fixture.sql'));
 assert.equal(reviewed.added,4);
 await api('bridge/apply',{ticket:reviewed.ticket,checkedDate:true});
 assert.equal((await api('bridge/file',form(sql,'fixture.sql'))).added,0);
 await api('import',form(sql,'fixture.sql'),409);
 await api('import',form("INSERT INTO sindo1 VALUES ('bad')",'broken.sql'),400);
 const csv='이름,불명,휴대전화,주소\r\n신규,봄,010-0000-2222,"서울, 연습동"';
 const layout=await api('import',form(csv,'sample.csv'));assert.equal(layout.total,1);
 await api('import',form(csv,'sample.csv',{confirm:'yes',fingerprint:layout.fingerprint,version:layout.version}));
 console.log('PASS data-only SQL and quoted CSV imports, preview, deduplication and broken SQL rejection');
 const password='synthetic password',backup=await api('backup',{password},200,true),B=await start('restore');
 await B.api('restore',form(backup,'test.kdb',{password:'mismatch!'}),400);
 assert((await B.api('restore',form(backup,'test.kdb',{password}))).empty);
 await B.api('restore',form(backup,'test.kdb',{password,confirm:'yes'}));
 await B.api('restore',form(backup,'test.kdb',{password,confirm:'yes'}),409);
 const expected=(await api('state')).rows;
 assert.deepEqual((await B.api('state')).rows,expected);await B.stop();
 const again=await start('restore');assert.deepEqual((await again.api('state')).rows,expected);await again.stop();
 console.log('PASS encrypted backup, password, restore, overwrite protection and restart');
 await api('network',{op:'start',address:'127.0.0.1'});
 const C=await start('client'),invite=await api('network',{op:'invite',name:'데스크1'});
 await C.api('network',{op:'connect',data:invite.ticket});
 assert.equal((await C.api('status')).admin,false);
 const state=await C.api('state');assert.deepEqual(state.rows,expected);
 await C.save({kind:'member',name:'네트워크 신도'});
 assert((await api('state')).rows.some(x=>x.name==='네트워크 신도'));
 await C.api('history',undefined,403);
 await C.save({kind:'office',name:'테스트사찰'},{},403);
 await C.stop();
 const D=await start('client');assert((await D.api('state')).rows.length>0);
 await api('network',{op:'revoke',id:(await api('status')).network.peers[0].id});
 await D.api('state',undefined,403);await D.api('network',{op:'disconnect'});
 await D.api('network',{op:'connect',data:invite.ticket},400);
 assert.equal((await D.api('state')).rows.length,0);
 await D.stop();
 const clients=[];
 for(let n=2;n<=20;n++)clients.push(JSON.parse((await api('network',{op:'invite',name:'창구'+n})).ticket));
 const peers=await Promise.all(clients.map(c=>secure(c,'enroll',{})));
 const jobs=clients.map((c,i)=>secure({...c,secret:peers[i].token},'save',{op:'save',nonce:nonce(),row:{kind:'member',name:'테스트창구'+(i+2)}},state.instance));
 jobs.push(A.save({kind:'member',name:'테스트창구1'}));
 const results=await Promise.all(jobs);
 assert.equal(new Set(results.map(r=>r.code)).size,20);
 assert.equal((await api('state')).rows.filter(x=>x.name?.startsWith('테스트창구')).length,20);
 await api('network',{op:'stop'});await A.stop();
 console.log('PASS certificate pinning, pairing, revocation, restart, access levels and 20 concurrent writers via loopback');
 const demo=await start('practice',true);assert((await demo.api('state')).rows.length>=30);await demo.stop();
 console.log('PASS isolated practice profile. All checks passed.');
}finally{for(const p of active)if(p.exitCode==null)p.kill()}
