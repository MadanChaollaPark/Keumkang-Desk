import assert from 'node:assert/strict';
import {deskTest} from './fixture.mjs';
const first=Number(process.argv[2]||1900),last=Number(process.argv[3]||2050);
assert(first>=918&&first<=last&&last<=2051);
const shifted=(start,n)=>new Date(Date.parse(start+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
await deskTest(async({api,state})=>{
 const started=Date.now();
 let n=0,leaps=0,prior=null,longMonths=0,unavailable=0;
 const active=new Set();
 const jobs=[];
 async function check(c){
  const day=await api('calendar',{day:c.lunar,calendar:c.leap?'윤달':'음력'});
  assert.equal(day.solar,c.solar,JSON.stringify(c));assert.equal(day.lunar,c.lunar);assert.equal(day.leap,c.leap);
  assert.equal(day.steps.length,7);
  const all=[day.third,...day.steps,day.hundred];
  for(const [i,delta] of [2,6,13,20,27,34,41,48,99].entries())
   assert.equal(all[i].day,shifted(c.solar,delta),c.solar+' offset '+delta);
  n++;if(c.leap)leaps++
 }
 for(let year=first;year<=last;year++){
  for(let month=1;month<=12;month++){
   const name=String(year).padStart(4,'0')+'-'+String(month).padStart(2,'0');
   const {days}=await api('calendar?month='+name);
   const current=days.filter(c=>c.solar.startsWith(name));
   assert.equal(current.length,new Date(Date.UTC(year,month,0)).getUTCDate());
   for(const c of current){
    if(!c.lunar){
     assert(c.solar<'1301-02-18'||c.solar>'2051-02-10','missing '+c.solar);
     const response=await api('calendar',{day:c.solar,calendar:'양력'});
     assert(!response.lunar);unavailable++;prior=null;continue
    }
    if(prior){
     assert.equal(c.solar,shifted(prior.solar,1));
     if(c.lunar.endsWith('-01')){
      if(prior.lunar.endsWith('-30'))longMonths++;
      if(c.solar>='1301-02-18')assert(['29','30'].includes(prior.lunar.slice(-2)),JSON.stringify([prior,c]))
     }else assert.equal(+c.lunar.slice(-2),+prior.lunar.slice(-2)+1)
    }
    const key=c.lunar+':'+c.leap;
    assert(!active.has(key),'duplicate '+key);active.add(key);prior=c;jobs.push(c);
    if(jobs.length===10)await Promise.all(jobs.splice(0).map(check))
   }
  }
 }
 await Promise.all(jobs.map(check));
 assert.equal((await state()).version,0);
 assert.equal(n+unavailable,(Date.UTC(last+1,0,1)-Date.UTC(first,0,1))/86400000);
 console.log('PASS',first,last,unavailable,'days outside conversion,',n,'days round trip including',leaps,'intercalary dates,',longMonths,'long months,',9*n,'inclusive memorial offsets in',Date.now()-started,'ms')
})
