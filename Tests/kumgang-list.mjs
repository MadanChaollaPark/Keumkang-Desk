import assert from 'node:assert/strict';
import {launchDesk,deskTest,upload,temp} from './fixture.mjs';
import {list,headers,adults,operator,address,sql} from './list-fixture.mjs';
const has=(value,key)=>JSON.stringify(value).includes(key);
const root=temp('list-primary-');
const read=(d,file=list,extra={},code=200)=>d.api('import',upload(file,Buffer.isBuffer(file)?'목록.xlsx':'명부.csv',extra),code);
const activate=(d,p,file=list,opts={},code=200)=>read(d,file,{confirm:'yes',fingerprint:p.fingerprint,version:p.version,replace:p.replace||'',reference:'yes',...opts},code);
const lookup=(d,id,query,code=200)=>d.api('list-find',{id,query},code);
await deskTest(async d=>{
 const before=await d.state();
 const p=await read(d);
 assert.equal(p.directory.title,'금강 신도 리스트');assert.equal(p.directory.people,5);
 assert.equal(p.directory.families,3);assert.equal(p.directory.unclear,1);
 assert(!has(p,operator));assert.deepEqual(await d.state(),before);
 await activate(d,p,list,{reference:'no'},400);
 await activate(d,p,adults,{},400);
 await activate(d,p,list,{version:1},409);
 await read(d,'이름,휴대전화\n예시,01022222222',{onlyList:'yes'},400);
 for(const bad of ['잘못,0001,운영자,사무실,무시',',001,.,서울,무시',',,없는번호,서울,무시',',12,가명,서울',',=1,가명,서울,무시'])
  await read(d,headers.join(',')+'\n'+bad,{},400);
 await read(d,'축원번호,이름,주소,법명\n00001,예시,가상,ㄱ',{},400);
 const check=await read(d,headers.join(',')+'\n,001,.대주,서울,무시\n,001,.대주,서울,무시\n,002,.가,서울,무시\n,002,을,제주,무시');
 assert.equal(check.directory.unclear,2);
 const r=await activate(d,p);const id=r.directory.id;
 assert.equal((await d.state()).version,0);assert.equal((await d.state()).rows.length,0);
 assert(!has(await d.state(),address));assert(!has(await d.state(),'연습가족'));
 const f=await lookup(d,id,'se000042');assert.equal(f.families.length,1);
 assert.equal(f.families[0].number,'SE000042');assert.equal(f.families[0].members[0].name,'연습대표');
 assert(f.families[0].members[1].marked&&f.families[0].members[0].head);
 assert(!has(f,operator));assert(has(f,address));
 assert.equal((await lookup(d,id,'연습가족')).families.length,2);assert.equal((await lookup(d,id,'연습')).families.length,0);
 await lookup(d,id,' ',400);await lookup(d,'stale','연습가족',409);
 await d.api('list-close',{id:'old'},409);
 await activate(d,p,list,{},409);
 const alt=await read(d,adults);
 assert(alt.directory.headsOnly);assert.equal(alt.directory.people,1);assert(!has(alt,operator));assert.equal(alt.replace,id);
 const id2=(await activate(d,alt,adults)).directory.id;
 assert.notEqual(id,id2);await lookup(d,id,'연습대표',409);await lookup(d,id2,'연습대표');
 await d.api('list-close',{id:id2});await lookup(d,id2,'연습대표',409);
 const many=headers.join(',')+'\n'+Array.from({length:40},(_,i)=>`,${1000+i},.연습,주소,무시`).join('\n');
 const active=await activate(d,await read(d,many),many);const broad=await lookup(d,active.directory.id,'연습');
 assert(broad.more);assert.equal(broad.families.length,25);assert.equal((await d.api('history')).length,0)
},{folder:root,lan:true});
await deskTest(async host=>{
 assert(!(await host.state()).directory);
 await host.api('network',{op:'start',address:'127.0.0.1'});
 const members=[];
 try{
  for(const [name,role] of [['가림',{counterOnly:true,maskContacts:true}],['조회',{viewOnly:true}],['등록',{counterOnly:true}]]){
    const invite=await host.api('network',{op:'invite',name,...role});
    const peer=await launchDesk({lan:true});members.push(peer);await peer.api('network',{op:'connect',data:invite.ticket});await peer.state()
  }
  const local=(await activate(host,await read(host))).directory;
  for(const c of members){
   assert(!(await c.state()).directory);
   await lookup(c,local.id,'연습가족',409);
   await c.api('list-close',{id:local.id},403);await read(c,list,{},403);
  }
  const pub=(await activate(host,await read(host),list,{shareList:'yes'})).directory;
  for(const [i,c] of members.entries()){
   const s=await c.api('state?limit=25');
   assert.equal(s.directory.id,pub.id);assert(!has(s,address));assert(!has(s,'연습가족'));
   const hits=await lookup(c,pub.id,'연습대표');
   assert.equal(hits.families.length,1);assert.equal(hits.masked,i===0);
   assert.equal(has(hits,address),i!==0);assert(!has(hits,operator));
  }
  const d=members[0];
  const data={kind:'member',name:'연습가족',phone:'010-0000-1134'};
  const saved=await d.save(data);await members[2].save(data,{},409);
  const preview=await host.api('bridge/file',upload(sql,'data.sql'));
  assert.equal(preview.linkable,1);assert((await host.state()).directory);
  const linked=await host.api('bridge/match',{ticket:preview.ticket,keys:[preview.issues[0].key]});
  await host.api('bridge/apply',{ticket:linked.ticket,confirmMatches:true,recheck:true});
  const done=await host.state();assert(!done.directory);assert.equal(done.rows.length,2);
  assert.equal(done.rows.find(x=>x.name==='연습가족').id,saved.id);
  assert(done.rows.find(x=>x.name==='연습가족').link);
  for(const c of members)await lookup(c,pub.id,'연습가족',409);
  await read(host,list,{},409)
 }finally{for(const c of members)await c.stop()}
},{folder:root,lan:true});
console.log('PASS two Kumgang lists, household groups, worker excluded, no journal writes, capped search, stale and restart handling, three LAN permissions, duplicate rejection and later SQL reconciliation');
