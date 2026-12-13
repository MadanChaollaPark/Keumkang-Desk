import {withMaria} from './maria-fixture.mjs';
import {launch} from './run.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

await withMaria(async({seed,query,client})=>{
 query("UPDATE sindo2 SET birum='<b>가상</b>' WHERE rcode='02';");
 const setup=dir=>{
  seed(dir);const f=path.join(dir,'fixture.ini');fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace('[local]','[DB]'));
 };
 await launch(async(page,errors,root,url)=>{
  page.setDefaultTimeout(13500);
  const click=s=>page.locator(s).first().click(),term=page.locator('#field-liveTerm');
  const result=page.locator('#liveOutput'),hit=page.locator('.liveHits button').first();
  const snapshot=async name=>{
   const clips=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('#layer .modalBody,#liveFind,.liveFind,#liveOutput,.liveBar,.liveHits')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className||e.id));
   assert.deepEqual(clips,[]);
   if(process.env.LIVE_SNAPSHOTS)await page.screenshot({path:path.join(process.env.LIVE_SNAPSHOTS,'find-'+name+'.png')})
  };
  const lookup=async(mode,value)=>{
   await page.selectOption('#field-liveMode',mode);await term.fill(value);await term.press('Enter');
  };
  await click('[data-fn=liveStart]');await page.locator('[name=risk]').check();await click('#utility [type=submit]');
  await lookup('name','연습구름');await hit.waitFor();
  assert.equal(await page.locator('.liveHits button').count(),1);
  assert.match(await hit.innerText(),/0101/);
  await snapshot('match');await hit.click();await result.getByText('4,000원').waitFor();
  assert.equal(await result.locator('td b').count(),0);
  assert.match(await result.innerText(),/<b>가상<\/b>/);
  await snapshot('family');
  query("UPDATE haengsa SET misu=2350 WHERE mcode='001';");
  await click('#liveReload');await result.getByText('2,350원').waitFor();
  assert(!/4,000원/.test(await result.innerText()));
  await click('#layer [data-fn=layout][data-arg=classic]');await snapshot('classic');
  await lookup('phone','0102');await hit.waitFor();assert.match(await hit.innerText(),/연습하늘/);
  await lookup('number','001');await hit.waitFor();assert.equal(await page.locator('.liveHits button').count(),2);
  await page.setViewportSize({width:390,height:795});
  await lookup('spirit','연습영가');await hit.waitFor();await snapshot('narrow');
  await hit.click();await result.getByText('2,350원').waitFor();await snapshot('narrow-card');
  await click('#layer [data-fn=layout][data-arg=modern]');await snapshot('narrow-modern');
  await lookup('name','없는이름');await result.getByText(/일치하는 금강 자료가 없습니다/).waitFor();
  assert(!/연습영가/.test(await result.innerText()));
  let go,arrived;
  const delay=new Promise(res=>go=res),started=new Promise(res=>arrived=res);
  await page.route('**/api/bridge/live-find',async route=>{arrived();await delay;await route.continue()},{times:1});
  await lookup('name','연습구름');await started;await term.fill('다른검색');go();
  await page.waitForFunction(()=>!document.querySelector('#liveFind [type=submit]').disabled);
  assert.equal(await result.innerText(),'');
  await lookup('name','연습구름');await hit.waitFor();
  for(const value of [client.user,client.password,client.database,client.server,'010-0000-0101','연습동'])assert(!(await result.innerText()).includes(value));
  const inStorage=await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage,location.search]));
  assert(!/연습구름|연습영가|kg_test/.test(inStorage));
  await page.keyboard.press('Escape');await page.locator('#liveFind').waitFor({state:'hidden'});
  assert(!/연습구름|가상/.test(await page.locator('body').innerText()));
  const original=await (await fetch(url.origin+'/api/state',{headers:{Authorization:'Bearer '+url.hash.slice(1)}})).json();
  assert.equal(original.rows.length,0);assert(!original.bridge);
  console.log('PASS private live search and fresh household card, escaped original text, no automatic import, no stale results, classic and modern, narrow display');
 },{entry:'--transition',demo:false,width:1280,height:820,seed:setup});
},{disableTls:true});
