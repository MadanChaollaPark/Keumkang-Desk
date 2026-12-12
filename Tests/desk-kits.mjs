import {deskTest,nonce,temp} from './fixture.mjs';
import {launch} from './run.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const hash=v=>createHash('sha256').update(v).digest('hex');
const exe=path.resolve(process.env.EXE||'bin/Release/net10.0-windows/win-x64/Haeju.exe');
const join='Haeju-Join.kdesk',kit={op:'folders',name:'접수',start:2,count:2,minutes:60,counterOnly:true,maskContacts:true,confirm:true};
const seed=file=>root=>{fs.mkdirSync(root+'/kit-input');fs.copyFileSync(file,root+'/kit-input/'+join)};
const controls=page=>{
 page.setDefaultTimeout(18000);
 const click=s=>page.locator(s).first().click();
 return {click,action:k=>click('[data-fn='+k+']'),submit:()=>click('#layer [type=submit]')}
};
const folder=dir=>path.join(dir,'kit-input',join);
await launch(async(page,errors,root)=>{
 const {click,action,submit}=controls(page);
 const status=()=>page.evaluate(()=>api('status'));
 const out=root+'/kit-output';
 await click('#nav [data-go=network]');await action('startShare');
 await page.check('#layer input[type=checkbox]');await submit();await action('batchInvite');
 assert.equal(await page.inputValue('#field-access'),'masked');
 await page.selectOption('#field-package','kit');
 await page.fill('#field-count','2');
 await page.check('#layer input[type=checkbox]');
 await submit();await page.waitForFunction(()=>document.getElementById('batchRange').textContent.includes('취소했습니다'));
 assert.equal((await status()).network.waiting,0);
 fs.mkdirSync(out);await submit();
 await page.locator('#kitResult').waitFor();
 const [name]=fs.readdirSync(out),base=out+'/'+name;
 assert.match(await page.locator('#kitResult').innerText(),/127\.0\.0\.1/);
 assert.deepEqual(fs.readdirSync(base),['Haeju-02','Haeju-03']);
 const appHash=hash(fs.readFileSync(exe));
 const files=[2,3].map(n=>{
  const dir=base+'/Haeju-0'+n;
  assert.deepEqual(fs.readdirSync(dir).sort(),['00-Start.txt',join,'Haeju.exe'].sort());
  assert.equal(hash(fs.readFileSync(dir+'/Haeju.exe')),appHash);
  const file=dir+'/'+join,t=JSON.parse(fs.readFileSync(file,'utf8')),guide=fs.readFileSync(dir+'/00-Start.txt','utf8');
  assert.equal(t.name,'접수 0'+n);assert(t.maskContacts&&t.counterOnly&&t.until);
  assert(guide.includes(t.name)&&guide.includes(t.until)&&!guide.includes(t.secret)&&guide.includes(appHash.toUpperCase()));
  return file
 });
 assert.equal((await status()).network.waiting,2);
 const ticket=JSON.parse(fs.readFileSync(files[0],'utf8'));
 assert(!JSON.stringify(await status()).includes(ticket.secret));
 await launch(async(client,e,dir)=>{
  const {action,submit}=controls(client);
  const preview=client.locator('#preparedDesk');
  await preview.waitFor();assert.match(await preview.innerText(),/접수 02/);
  assert.match(await preview.innerText(),/연락처 가림/);
  assert(!JSON.stringify(await client.evaluate(()=>S.status)).includes(ticket.secret));
  await submit();assert.equal((await status()).network.peers.length,0);
  await client.click('#layer footer [data-fn=close]');
  await client.locator('.waitingCard').waitFor();
  assert.equal(await client.locator('.operator').innerText(),'연결 대기');
  assert.equal(await client.locator('[data-go=counter],#counterFind,#lookup,#nav [data-go]').count(),0);
  await client.screenshot({path:'artifacts/waiting-kit.png'});
  await action('preparedDesk');
  await client.screenshot({path:'artifacts/desk-kit.png'});
  await client.check('#preparedDesk [name=approved]');await action('checkInvitation');
  await client.locator('#invitationProbe').filter({hasText:await page.evaluate(()=>bookNumber())}).waitFor();
  assert.equal((await status()).network.waiting,2);
  await submit();
  await client.locator('#counterFind').waitFor();
  assert((await client.evaluate(()=>S.status.network.maskContacts)));
  assert(fs.existsSync(dir+'/shortcut-test/Desktop/해주 간편 창구.lnk'));
  const peer=(await status()).network.peers[0];assert.equal(peer.name,ticket.name);
  assert(peer.maskContacts&&peer.counterOnly);
  await client.evaluate(n=>api('save',{op:'save',nonce:n,row:{kind:'member',name:'창구연습'}}),nonce());
  assert.equal((await page.evaluate(()=>api('state'))).rows[0].name,'창구연습');
 },{demo:false,width:1100,height:740,lan:true,seed:seed(files[0])});
 const second=temp('desk-kit-');seed(files[0])(second);
 await deskTest(async({api,save})=>{
  const data=()=>fs.readFileSync(folder(second),'utf8');
  const seat=async()=>(await api('status')).seat;
  const token=(await seat()).id;
  await api('desk-folders',kit,403);
  await api('network',{op:'seat',id:token},409);
  await api('network',{op:'seat',id:token,confirm:true},400);
  fs.writeFileSync(folder(second),'{');
  assert((await seat()).invalid);
  fs.writeFileSync(folder(second),JSON.stringify({...ticket,address:'wrong'}));
  assert((await seat()).invalid);
  fs.copyFileSync(files[1],folder(second));
  assert.equal((await seat()).id,hash(data()).toUpperCase());
  await api('network',{op:'seat',id:token,confirm:true},409);
  const valid=(await seat()).id;
  await save({kind:'member',name:'잘못된 창구'},{},409);
  await api('counter-watch',{op:'begin',nonce:nonce()},409);
  await api('work',{op:'counter',mode:'gift',guest:'대기중',nonce:nonce(),amount:1000,method:'현금',name:'연습',day:(await api('state')).today,category:'시주'},409);
  await api('network',{op:'start',address:'127.0.0.1'},409);
  await api('shortcut',{mode:'home',confirm:true},409);
  await api('network',{op:'use-local'},409);
  assert.equal((await api('state')).version,0);assert.equal((await seat()).id,valid);
  await api('network',{op:'use-local',confirm:true});
  await save({kind:'member',name:'기존 장부'});
  assert(!(await seat()));
  await api('network',{op:'seat',id:valid,confirm:true},409);
 },{folder:second,lan:true});
 assert.equal((await status()).network.waiting,1);
 await launch(async client=>{
  const {submit}=controls(client);
  await client.check('#preparedDesk [name=approved]');await client.uncheck('#preparedDesk [name=shortcut]');
  await submit();await client.waitForFunction(()=>S.status.network.client);
  assert.equal((await status()).network.peers.length,2);
 },{demo:false,entry:'--connect',lan:true,seed:seed(files[1])});
 assert.equal((await status()).network.waiting,0);
 console.log('PASS primary folder cancellation, exact contents, hashes, invitation privacy, browser preview, explicit pairing and desktop link, role, write, rejection on reuse, tamper, wrong book and --connect')
},{demo:false,width:1280,height:800,lan:true});
await deskTest(async({api,folder:root})=>{
 await api('network',{op:'start',address:'127.0.0.1'});
 fs.mkdirSync(root+'/kit-output');
 await api('desk-folders',{...kit,confirm:false},403);
 await api('desk-folders',{...kit,minutes:0},400);
 await api('desk-folders',{...kit,name:'../never'},400);
 assert.deepEqual(fs.readdirSync(root+'/kit-output'),[]);
 const t=JSON.parse((await api('network',{op:'invite',name:'접수 02'})).ticket);
 const result=await api('desk-folders',kit);
 assert.equal(result.count,2);assert.equal(result.first,t.name);
 await deskTest(async d=>{
  await d.api('network',{op:'connect',data:JSON.stringify(t)},400);
  await d.api('network',{op:'connect',data:fs.readFileSync(root+'/kit-output/'+result.folder+'/Haeju-02/'+join,'utf8')});
  await d.api('desk-folders',kit,403)
 },{lan:true});
 await api('desk-folders',kit,409);
 assert.equal(fs.readdirSync(root+'/kit-output').length,1)
},{lan:true});
console.log('PASS host-only creation, confirmation, validation, replacement of unused ticket and collision refusal');
