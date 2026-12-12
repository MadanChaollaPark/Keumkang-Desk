// Exercises the same keyboard lookup and current-list matching code with synthetic Korean names.
// Optional args: number of members, 5000..100000 (default 50000).
import {launch} from './run.mjs';
import {upload} from './fixture.mjs';
import assert from 'node:assert/strict';
const size=Number(process.argv[2]||50000);assert(Number.isInteger(size)&&size>=5000&&size<=100000);
await launch(async(page,errors,root,url)=>{
 page.setDefaultTimeout(50000);
 const headers={Authorization:'Bearer '+url.hash.slice(1)};
 const state=await (await fetch(url.origin+'/api/state',{headers})).json();
 headers['X-Desk-Instance']=state.instance;
 const text=Array.from({length:size},(_,i)=>`('${500000+Math.floor(i/2)}','${i%2?2:1}','${i%2?'가족':'예시'}${String(i).padStart(5,'0')}','${i%2?'아들':'본인'}','000-000-${String(i).padStart(5,'0')}','${i%31}회')`);
 const sql=`INSERT INTO sindo2(mcode,rcode,irum,famiry,handphone,bigo) VALUES ${text.join(',')};`;
 const p=await (await fetch(url.origin+'/api/bridge/file',{method:'POST',headers,body:upload(sql,'generated.sql')})).json();assert.equal(p.total,size);
 headers['Content-Type']='application/json';assert((await fetch(url.origin+'/api/bridge/apply',{method:'POST',headers,body:JSON.stringify({ticket:p.ticket})})).ok);
 const t=performance.now();await page.click('#bar [data-fn=refresh]');await page.waitForFunction(n=>db.size===n,size);
 await page.locator('#nav [data-go=member]').click();await page.locator('#filterTerm').waitFor();
 const firstDisplay=Math.round(performance.now()-t);
 const stats=await page.evaluate(end=>{
  const names=['가족','가족0','가족04','예시019','01234','000-000-00851','예시00006','001741','없는 이름','가족01239'];
  const time=fn=>{const t=performance.now();fn();return Math.round(performance.now()-t)};
  const query=q=>{const f=document.querySelector('#lookup');f.value=q;globalResults(f)};
  const initial=time(()=>query('예시01234')),global=names.map(q=>time(()=>query(q)));
  const filter=names.map(q=>time(()=>{S.pageIndex=0;S.search=q;listBody()}));
  const summary=times=>({max:Math.max(...times),mean:Math.round(times.reduce((a,b)=>a+b)/times.length)});
  return {initial,global:summary(global),filter:summary(filter),total:db.size,hit:matchPeople('member','000-000-00851',5)[0]?.name,last:matchPeople('member',end,5)[0]?.phone}
 },'000-000-'+String(size-1).padStart(5,'0'));
 console.log(JSON.stringify({...stats,firstDisplay,unit:'milliseconds'}));
 assert.equal(stats.total,size);assert.equal(stats.hit,'가족00851');assert.equal(stats.last,'000-000-'+String(size-1).padStart(5,'0'));
 console.log('PASS large registry Korean name and phone search including first and last families');
},{demo:false,width:1330,height:860});
