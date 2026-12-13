import {launch} from './run.mjs';
import {withMaria} from './maria-fixture.mjs';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';
await withMaria(async({seed,query,client})=>{
 function installed(folder){
  seed(folder);
  const file=path.join(folder,'fixture.ini');
  fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('[local]','[DB]'));
 }
 await launch(async(page,errors,root,url)=>{
  page.setDefaultTimeout(13500);
  const click=s=>page.locator(s).first().click(),action=k=>click('[data-fn="'+k+'"]');
  const send=()=>click('#layer [type=submit]'),risk=page.locator('[name=risk]'),verify=page.locator('[name=verified]');
  const has=async text=>page.locator('#layer').getByText(text).first().waitFor();
  const api=async route=>(await fetch(url.origin+'/api/'+route,{headers:{Authorization:'Bearer '+url.hash.slice(1)}})).json();
  const snap=async key=>{
   const ok=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.modalBody,.modal footer')].every(e=>e.scrollWidth<=e.clientWidth+1));
   assert(ok,'no horizontal clipping on '+key);
   if(process.env.LIVE_SNAPSHOTS)await page.screenshot({path:path.join(process.env.LIVE_SNAPSHOTS,'live-'+key+'.png')})
  };
  await action('checkInstalled');await has(/TLS.*제공하지/);await click('[data-live-offer]');
  assert(!await risk.isChecked());await action('close');
  await action('bridgeConnect');await click('#checkSourceForm');await click('[data-live-offer]');
  await has(/전송 중/);await action('close');
  await action('bridgeConnect');await send();await has(/전송 중/);await action('close');
  await snap('start');await action('liveStart');
  await has(/전송 중/);assert(!await risk.isChecked());await snap('warning');await send();
  assert(!(await api('status')).bridgeOptions.live);
  await risk.check();await send();await has(/인식한 표.*6개/);
  assert((await api('status')).bridgeOptions.live.legacy);
  assert.equal((await api('state')).rows.length,0);
  await snap('ready');
  for(const x of [client.server,client.user,client.password,client.database,'연습구름','연습동'])assert(!(await page.locator('body').innerText()).includes(x));
  await click('#layer [data-fn=livePreview]');await verify.waitFor();
  assert.equal(await page.locator('[name=remember],#field-minutes').count(),0);
  await has(/암호화 안 됨/);await verify.check();await send();await page.locator('#layer .modal').waitFor({state:'hidden'});
  assert.equal((await api('state')).rows.length,6);
  query("UPDATE sindo2 SET birum='새법명' WHERE rcode='01'");
  await action('livePreview');await verify.waitFor();await snap('preview');
  assert(!(await api('state')).rows.some(x=>x.dharma==='새법명'));
  await verify.check();await send();await page.locator('#layer .modal').waitFor({state:'hidden'});
  assert((await api('state')).rows.some(x=>x.dharma==='새법명'));
  assert(!fs.existsSync(path.join(root,'source.dpapi')));
  await action('liveEnd');await page.locator('.livePanel').waitFor({state:'hidden'});
  assert(!(await api('status')).bridgeOptions.live);assert.equal((await api('state')).rows.length,6);
  console.log('PASS consent via quick check, connection form and live action, metadata, explicit preview, refresh and stop');
 },{demo:false,entry:'--transition',width:1050,height:720,seed:installed});
},{disableTls:true});
