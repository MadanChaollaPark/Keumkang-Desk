import {deskTest,launchDesk,upload,temp,nonce} from './fixture.mjs';
import {launch} from './run.mjs';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
const folder=temp('books-'),label='두 번째 장부',password='Separate-Test-Only';
let id;
await deskTest(async({api,state,save})=>{
 assert.deepEqual((await api('status')).book,{id:'main',name:'기본 장부'});
 const make=name=>api('books',{op:'new',name,target:'restore'});
 for(const name of ['','../external','삼동:서울'])await api('books',{op:'new',name},400);
 const first=await make(label);id=first.id;
 assert.match(id,/^[a-f0-9]{32}$/);assert(!first.opened);
 await api('books',{op:'new',name:' '+label+' '},409);
 for(const unsafe of ['..','../books/'+id,nonce()])await api('books',{op:'open',id:unsafe},400);
 await save({kind:'office',name:'가상 법당'});
 const backup=await api('backup',{password},200,true);
 await save({kind:'ledger',name:'기본',day:'2026-05-01',amount:31000,flow:'in'});
 const before=await state();
 const other=await launchDesk({folder,book:id});
 try{
  assert.equal((await other.state()).rows.length,0);
  assert.deepEqual((await other.api('status')).book,{name:label,id});
  const check=await other.api('restore',upload(backup,'demo.kdb',{password}));assert(check.empty);
  await other.api('restore',upload(backup,'demo.kdb',{password,confirm:'yes',fingerprint:check.fingerprint}));
  await other.state();await other.save({kind:'ledger',name:'분리',day:'2026-05-01',amount:8200,flow:'in'});
  await other.api('recovery',{op:'manual'});assert.equal((await other.api('copies')).length,1);
  assert.deepEqual(await state(),before);assert.equal((await api('copies')).length,0);
  assert.equal((await other.api('books',{op:'open',id:'main'})).name,'기본 장부');
 }finally{await other.stop()}
},{folder});
await deskTest(async({api,state})=>{
 const list=await api('books');assert.equal(list.current,id);assert.equal(list.books.length,2);
 assert.equal((await state()).rows.find(x=>x.kind==='ledger').amount,8200);
 console.log('PASS simultaneous independent ledgers, blank restore, copies, invalid names and paths, duplicate prevention, reopen');
},{folder,book:id});
await launch(async page=>{
 await page.click('#page [data-fn=books]');await page.click('#layer [data-fn=newBook]');
 await page.fill('#field-name',label);await page.selectOption('#field-target','bridge');
 await page.click('#utility [type=submit]');await page.locator('#utility').waitFor({state:'detached'});
 await page.click('#page [data-fn=books]');await page.locator('.bookRows').filter({hasText:label}).waitFor();
 await page.click('#layer [data-fn=switchBook]');await page.locator('.bookRows').waitFor({state:'detached'});
},{demo:false,entry:'--transition'});
await launch(async page=>{
 assert.match(await page.title(),/두 번째 장부/);
 assert.match(await page.locator('.separateBook').innerText(),/두 번째 장부/);
 await page.locator('#utility [name=password]').waitFor();
 await page.screenshot({path:'artifacts/separate.png'});
 console.log('PASS named ledger banner, transition and restore launch, list and create in browser');
},{demo:false,entry:'--restore',book:id,seed:root=>{
 const p=path.join(root,'books',id);fs.mkdirSync(p,{recursive:true});fs.writeFileSync(path.join(p,'label.txt'),label);
}});
