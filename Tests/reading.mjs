import {launch} from './run.mjs';
import {deskTest,temp} from './fixture.mjs';
import assert from 'node:assert/strict';

const folder=temp('reading-');
await deskTest(async({api})=>{
 assert.equal((await api('status')).large,false);
 await api('reading',{large:true});await api('layout',{layout:'classic'});
},{folder});
await deskTest(async({api})=>{
 const {layout,large}=await api('status');
 assert.equal(layout,'classic');assert.equal(large,true);
 await api('reading',{large:false});assert.equal((await api('status')).layout,layout);
},{folder});
await launch(async(page,errors,root,url)=>{
 const click=s=>page.locator(s).first().click();
 const size=async sel=>page.locator(sel).first().evaluate(el=>parseInt(getComputedStyle(el).fontSize));
 const actual=async()=>page.locator('html').evaluate(el=>({layout:el.dataset.layout,large:el.classList.contains('readLarge')}));
 const start=await size('#lookup');
 await click('#page [data-fn=new][data-arg=member]');await page.fill('#field-name','연습 큰글씨');await page.fill('#field-phone','01000001111');
 await click('#layer .sizeBtn');assert((await actual()).large);assert(await size('#field-name')>=18);
 await click('#layer [data-arg=classic]');assert.equal((await actual()).layout,'classic');
 assert.equal(await page.locator('#field-name').inputValue(),'연습 큰글씨');
 assert.equal((await page.locator('#field-phone').inputValue()).replace(/\D/g,''),'01000001111');
 await page.screenshot({path:'artifacts/large-entry.png'});
 await click('#layer [type=submit]');await page.locator('#window-title').filter({hasText:'신도 상세'}).waitFor();
 await click('#layer [data-fn=close]');await click('#bar [data-arg=modern]');
 assert(await size('#lookup')>start);
 await page.goto(url.href);await page.locator('.hero').waitFor();
 assert.deepEqual(await actual(),{layout:'modern',large:true});
 const issues=[];
 async function fits(id){
  const m=await page.evaluate(()=>{
   const full=document.documentElement.scrollWidth,view=window.innerWidth;
   if(full<=view+1)return null;
   return {full,view,examples:[...document.querySelectorAll('#bar,#bar *,#page,#page>*')].filter(x=>x.getBoundingClientRect().right>view+2).slice(0,5).map(x=>x.id||x.className)};
  });if(m)issues.push({id,...m})
 }
 for(const layout of ['classic','modern']){
  await click('#bar [data-arg='+layout+']');
  for(const w of [1440,1280,1080,1024,940,820,390]){
   await page.setViewportSize({width:w,height:Math.round(w<720?844:768)});
   await fits(layout+' home');
   if(w===1280&&layout==='modern')await page.screenshot({path:'artifacts/large-home.png',fullPage:true});
  }
  await page.setViewportSize({width:1280,height:768});
 }
 await click('.hero [data-go=counter]');await page.locator('#counterFind').waitFor();
 await page.fill('#counterFind','연습');await page.locator('#counterMatches button').first().waitFor();
 assert(await size('#counterFind')>=24);await page.screenshot({path:'artifacts/large-counter.png'});
 for(const width of [1366,1024,820,390]){await page.setViewportSize({width,height:830});await fits('counter')}
 await click('#bar .sizeBtn');assert.equal(await page.locator('#counterFind').inputValue(),'연습');
 assert(!(await actual()).large);
 assert.deepEqual(issues,[]);
 console.log('PASS large text, both layouts, no input reset, persistent per desk, 390 to 1440 pixels');
},{demo:false,width:1280,height:768});
