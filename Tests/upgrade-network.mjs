// Use only temporary loopback data and the previously shipped executable.
import {temp,launchDesk,nonce} from './fixture.mjs';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
const currentVersion=fs.readFileSync(new URL('../KeumkangDesk.csproj',import.meta.url),'utf8').match(/<Version>([0-9.]+)<\/Version>/)?.[1];
assert(currentVersion);
import {createServer} from 'node:net';
assert(process.argv[2]);
const old=path.resolve(process.argv[2]);
const server=createServer();
await new Promise((ok,reject)=>server.on('error',reject).listen(0,'127.0.0.1',ok));
const port=server.address().port;await new Promise(ok=>server.close(ok));assert(port>=49152);
const base={lan:true,port},primary={...base,folder:temp('version-host-')};
const before={...base,folder:temp('client-first-')},later={...base,folder:temp('primary-first-')};
const running=new Set();
async function open(opts,prior=false,offline=false){
 const app=await launchDesk({...opts,exe:prior?old:process.env.EXE,offline});
 running.add(app);return app
}
async function stop(d){await d.stop();running.delete(d)}
const unchanged=async main=>assert.equal((await main.state()).rows.length,1);
try{
 const main=await open(primary,true);
 await main.save({kind:'member',name:'인계 연습'});
 await main.api('network',{op:'start',address:'127.0.0.1'});
 const handoff=spawnSync(process.env.EXE,['--headless','--data',primary.folder,'--endpoint',path.join(primary.folder,nonce()+'.txt')],{timeout:9000,windowsHide:true,stdio:'ignore'});
 assert.equal(handoff.status,2,'old session must not receive a misleading open signal');
 const pair=async (opts,name)=>{
  const d=await open(opts,true),inv=await main.api('network',{op:'invite',name});
  await d.api('network',{op:'connect',data:inv.ticket});await unchanged(d);return d
 };
 const early=await pair(before,'먼저 갱신');
 const late=await pair(later,'나중 갱신');
 const oldTicket=await main.api('network',{op:'invite',name:'등록 연습'});
 await stop(early);
 const current=await open(before,false,426);
 const write={kind:'ledger',flow:'in',name:'모의 전송',amount:900,day:(await main.state()).today};
 await current.save(write,{},426);
 await unchanged(main);
 const spare=await open({...base,folder:temp('unregistered-')});
 await spare.api('network',{op:'connect',data:oldTicket.ticket},426);
 const pretend=JSON.stringify({...JSON.parse(oldTicket.ticket),release:(await current.api('status')).release});
 await spare.api('network',{op:'connect',data:pretend},426);
 assert.equal((await main.api('status')).network.peers.length,2);
 await stop(main);
 const updated=await open(primary);
 assert((await updated.api('status')).network.hosting);
 await unchanged(current);
 await late.api('state',undefined,426);
 await late.save(write,{},426);
 await unchanged(updated);
 const status=await updated.api('status');
 assert.equal(status.release,currentVersion);assert.match(status.architecture,/^x(64|86)$/);
 const peers=status.network.peers;
 assert(peers.find(x=>x.name==='나중 갱신').versionMismatch);
 assert.equal(peers.find(x=>x.name==='먼저 갱신').release,status.release);
 await stop(late);
 const final=await open(later);await unchanged(final);await final.save(write);
 const matched=await updated.api('status');
 assert(matched.network.peers.every(p=>p.recent&&!p.versionMismatch&&p.release===status.release));
 assert.equal((await current.state()).rows.length,2);
 const ticket=await updated.api('network',{op:'invite',name:'등록 연습'});
 await spare.api('network',{op:'connect',data:ticket.ticket});
 assert.equal((await spare.state()).version,2);
 console.log('PASS both orders of upgrading a paired office, active version check, incompatible tickets refused before enrolment, old and new writers segregated, preserved registration and exact version reporting')
}finally{await Promise.all([...running].map(d=>d.stop()))}
