import {launch} from './run.mjs';
import {upload} from './fixture.mjs';
import assert from 'node:assert/strict';
await launch(async(page,errors,root,url)=>{
 page.setDefaultTimeout(12000);
 const headers={Authorization:'Bearer '+url.hash.slice(1)};
 const state=await (await fetch(url.origin+'/api/state',{headers})).json();
 headers['X-Desk-Instance']=state.instance;
 const seed=Array.from({length:4501},(_,i)=>`INSERT INTO sindo2(mcode,rcode,irum) VALUES ('${10000+i}','01','실습${10000+i}');`).join('\n');
 const p=await (await fetch(url.origin+'/api/bridge/file',{method:'POST',headers,body:upload(seed,'test.sql')})).json();assert.equal(p.total,4501);
 headers['Content-Type']='application/json';
 assert((await fetch(url.origin+'/api/bridge/apply',{method:'POST',headers,body:JSON.stringify({ticket:p.ticket})})).ok);
 const refresh=()=>page.locator('#bar [data-fn=refresh]').click();
 const fake=async route=>{
  const q=new URL(route.request().url()).searchParams;
  if(q.get('since')!=='2000')return route.continue();
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({reset:true,version:1000,instance:'other',rows:[]})})
 };
 await page.route('**/api/state?*',fake);
 await refresh();await page.locator('#message').filter({hasText:'다른 장부'}).waitFor();
 assert.equal(await page.evaluate(()=>db.size),0);
 await page.unroute('**/api/state?*',fake);
 const positions=[];
 page.on('request',r=>{const u=new URL(r.url());if(u.pathname==='/api/state')positions.push(u.searchParams.get('since'))});
 await refresh();await page.waitForFunction(()=>db.size===4501);
 assert.deepEqual(positions.slice(0,3),['0','2000','4000']);
 await page.locator('#lookup').fill('실습14500');await page.locator('#hits .matches, #hits [data-fn=detail]').first().click();
 assert.match(await page.locator('#layer .summary').innerText(),/실습14500/);
 console.log('PASS browser held partial data back on an interrupted three-page load, retried and searched the final name');
},{demo:false});
