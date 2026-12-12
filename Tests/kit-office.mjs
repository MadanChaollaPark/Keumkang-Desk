// Exercise the exact, individually copied self-contained executables. Test
// endpoints, invitation previews and per-user files stay in synthetic roots.
import {deskTest,temp} from './fixture.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
const n=Number(process.argv[2]||20);
assert(Number.isInteger(n)&&n>=2&&n<=20);
const exe=path.resolve(process.env.EXE||'dist/Haeju.exe');
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const digest=hash(exe),published=!fs.existsSync(path.join(path.dirname(exe),'Haeju.dll'));
const started=Date.now();
await deskTest(async host=>{
 const output=path.join(host.folder,'kit-output');fs.mkdirSync(output);
 const opts={op:'folders',confirm:true,counterOnly:true,maskContacts:true,name:'창구',minutes:60,start:2,count:n-1};
 await host.api('network',{op:'start',address:'127.0.0.1'});
 const result=await host.api('desk-folders',opts);
 assert.match(result.folder,/^Haeju-\d{8}-\d{6}-[0-9a-fA-F]{8}$/);
 const root=path.join(output,result.folder);
 assert.equal(fs.readdirSync(root).length,n-1);
 assert.equal(result.hash.toLowerCase(),digest);
 const data=[],unique=new Set();
 for(let i=2;i<=n;i++){
  const code=String(i).padStart(2,'0'),app=path.join(root,'Haeju-'+code),copy=path.join(app,'Haeju.exe');
  assert.deepEqual(fs.readdirSync(app).sort(),['00-Start.txt','Haeju.exe','Haeju-Join.kdesk'].sort());
  assert.equal(hash(copy),digest);
  const folder=temp('assigned-'),input=path.join(folder,'kit-input');fs.mkdirSync(input);
  const ticket=path.join(app,'Haeju-Join.kdesk');
  const t=JSON.parse(fs.readFileSync(ticket,'utf8'));
  assert.equal(t.name,'창구 '+code);
  assert(!unique.has(t.secret));unique.add(t.secret);
  fs.copyFileSync(ticket,path.join(input,path.basename(ticket)));
  data.push({i,code,copy,folder,lan:true,exe:published?copy:exe})
 }
 console.log('PASS '+unique.size+' assigned folders, exact bytes, three files and distinct invitations in '+((Date.now()-started)/1000).toFixed(1)+'s');
 for(let at=0;at<data.length;at+=4){
  const batch=data.slice(at,at+4);
  await Promise.all(batch.map(s=>deskTest(async d=>{
   const t=(await d.api('status')).seat;
   assert.equal(t.name,'창구 '+s.code);assert(t.maskContacts);
   await d.api('network',{op:'seat',id:t.id,confirm:true});
   const info=await d.api('status');
   assert(info.network.client&&!info.seat&&info.network.counterOnly&&info.network.maskContacts);
   await d.state();
   const {id}=await d.save({kind:'member',name:'폴더 연습 '+s.code,phone:'010-0000-00'+s.code});
   const snapshot=await d.state(),r=snapshot.rows.find(v=>v.id===id);
   assert.equal(r.phone,'•••• 00'+s.code);
   await d.command('counter',{mode:'join',day:snapshot.today,id,rev:r.rev,category:'기도',name:'창구별 테스트',method:'현금',paid:s.i*1000,amount:s.i*1000})
  },s)))
 }
 const network=(await host.api('status')).network;
 assert.equal(network.waiting,0);assert.equal(network.peers.length,n-1);
 assert(network.peers.every(p=>p.counterOnly&&p.maskContacts));
 assert.equal(new Set(network.peers.map(p=>p.name)).size,n-1);
 const received=await host.state(),rows=received.rows;
 const worksheet=await host.api('handover',{day:received.today});
 assert.equal(worksheet.desks.length,n);assert.equal(worksheet.totals.cashIn,String((n*(n+1)/2-1)*1000));
 for(const s of data)assert.equal(worksheet.desks.find(d=>d.name==='창구 '+s.code).totals.cashIn,String(s.i*1000));
 for(const kind of ['member','request','ledger'])assert.equal(rows.filter(r=>r.kind===kind).length,n-1);
 assert.equal(rows.filter(r=>r.kind==='ledger').reduce((a,r)=>a+r.amount,0),(n*(n+1)/2-1)*1000);
 await deskTest(async d=>{
  assert((await d.api('status')).network.client);
  assert.equal((await d.state()).rows.length,rows.length)
 },data.at(-1));
 console.log('PASS '+n+'-PC setup, all one-use pairs, restricted roles, verified payments and last desk restart, launched exact copies = '+published)
},{lan:true})
