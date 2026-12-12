import {deskTest,launchDesk,upload,nonce} from './fixture.mjs';
import {spirit,prayer,hidden,firstPrayer,prayerHeaders,memberSpirit,spiritHeaders,csv} from './register-fixture.mjs';
import {list,sql} from './list-fixture.mjs';
import {row,workbook} from './sheet-fixture.mjs';
import assert from 'node:assert/strict';
const has=(o,s)=>JSON.stringify(o).includes(s);
const privateFields=o=>{for(const v of [...hidden,'1012379421'])assert(!has(o,v))};
const lookup=(d,id,query,code=200)=>d.api('list-find',{id,query},code);
const read=(d,f,code=200,extra={})=>d.api('import',upload(f,Buffer.isBuffer(f)?'test.xlsx':'test.csv',{onlyList:'yes',...extra}),code);
const open=(d,p,f,share=false,status=200)=>read(d,f,status,{confirm:'yes',version:p.version,fingerprint:p.fingerprint,reference:'yes',shareList:share?'yes':'no',replace:p.replace||''});
await deskTest(async d=>{
 const inspect=(f,code=200)=>read(d,f,code);
 const inspectData=async(f,kind)=>{
  const p=await inspect(f);assert.equal(p.directory.kind,kind);privateFields(p);
  assert.equal(p.directory.people,2);assert.equal(p.directory.unclear,1);assert.equal(p.directory.families,2);
  assert(!p.replace);assert(!p.directory.shared);return p
 };
 const pupils=await inspect(list),p=await inspectData(prayer,'prayer'),s=await inspectData(spirit,'spirit');
 for(const bad of [
  csv([prayerHeaders.slice(0,-1),firstPrayer.slice(0,-1)]),
  csv([spiritHeaders,[...memberSpirit,'extra']]),
  csv([[...spiritHeaders,''],[...memberSpirit,'금지']]),
  csv([spiritHeaders,memberSpirit.with(9,'=9000')]),
  csv([prayerHeaders,firstPrayer.with(1,'')]),
  csv([prayerHeaders,firstPrayer.with(2,'')]),
  csv([spiritHeaders,memberSpirit.with(4,'')]),
  workbook(row(1,spiritHeaders)+row(2,memberSpirit.with(9,5))),
  workbook(row(1,prayerHeaders)+row(2,firstPrayer.with(9,{raw:'<f>1+2</f><v>3</v>'})))
 ])await inspect(bad,400);
 await open(d,p,spirit,true,400);
 const a=(await open(d,s,spirit)).directory,b=(await open(d,p,prayer,true)).directory,c=(await open(d,pupils,list,true)).directory;
 const state=await d.state();assert.equal(state.directory.id,c.id);assert.equal(state.directory.other.length,2);
 assert.equal(state.version,0);assert(!has(state,'연습영가'));privateFields(state);
 const one=await lookup(d,b.id,'001210');assert.equal(one.rows.length,1);assert(!one.rows[0].check);
 assert.equal(one.rows[0].values[5],'1970-01-01');assert.equal(one.rows[0].values[9],'20000');privateFields(one);
 assert.equal((await lookup(d,b.id,'연습대표')).rows.length,1);
 assert.equal((await lookup(d,b.id,'연습')).rows.length,0);
 assert((await lookup(d,b.id,'SE000043')).rows[0].check);assert.equal((await lookup(d,b.id,hidden[1])).rows.length,0);
 assert.equal((await lookup(d,a.id,'연습영가')).rows.length,2);
 assert.equal((await lookup(d,a.id,'연습복위')).rows.length,1);
 assert.equal((await lookup(d,a.id,'SE000042')).rows[0].values[2],'연습복위');
 await d.api('network',{op:'start',address:'127.0.0.1'});
 const peer=await launchDesk({lan:true,port:(await d.api('status')).network.port});
 try{
  const {ticket}=await d.api('network',{op:'invite',name:'임시창구',counterOnly:true,maskContacts:true});
  await peer.api('network',{op:'connect',data:ticket});
  const view=await peer.state();assert.equal(view.directory.other.length,1);assert(!has(view,a.id));
  assert(!has(view,'연습대표'));privateFields(view);
  privateFields(await lookup(peer,b.id,'SE000042'));await lookup(peer,a.id,'연습복위',409);
  await peer.api('list-close',{id:b.id},403);
  await d.api('list-close',{id:c.id});assert.equal((await peer.state()).directory.id,b.id);
  const many=csv([spiritHeaders,...Array.from({length:53},(_,i)=>memberSpirit.with(9,'H'+i))]);
  const replace=await inspect(many);assert.equal(replace.replace,a.id);
  const newer=(await open(d,replace,many,true)).directory;await open(d,replace,many,true,409);
  await lookup(d,a.id,'연습복위',409);
  const found=await lookup(peer,newer.id,'연습복위');assert(found.more);assert.equal(found.rows.length,50);privateFields(found);
  const blank=await d.state();assert.equal(blank.rows.length,0);assert.equal(blank.version,0);
  const password=nonce();await d.save({kind:'member',name:'보관용'});
  const copy=await d.api('backup',{password},200,true);
  await deskTest(async other=>{
   await other.api('restore',upload(copy,'copy.kdb',{confirm:'yes',password}));
   assert(!(await other.state()).directory);await lookup(other,b.id,'001210',409)
  });
  const planned=await d.api('bridge/file',upload(sql,'verified.sql'));
  await d.api('bridge/apply',{ticket:planned.ticket,checkedDate:true});
  assert(!(await d.state()).directory);assert(!(await peer.state()).directory);
  for(const id of [newer.id,b.id])await lookup(peer,id,'SE000042',409);
 }finally{await peer.stop()}
 console.log('PASS three simultaneous reports, selective sharing, exact lookup, unbalanced amounts, masking, retained leading zeroes, 50 cap, replacement, backup exclusion and SQL cleanup');
},{lan:true});
