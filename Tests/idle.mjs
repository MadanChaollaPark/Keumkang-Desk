// Five real minutes without operator activity. Background refresh must never extend the timeout.
import {deskTest} from './fixture.mjs';
import {setTimeout as wait} from 'node:timers/promises';
import assert from 'node:assert/strict';
await deskTest(async({api})=>{
 await api('screen',{op:'set',minutes:5});
 const when=Date.now();
 console.log(new Date().toISOString(),'Started five-minute inactivity test');
 for(let i=1;i<=9;i++){
  await wait(Math.max(0,when+i*30000-Date.now()));
  await api('state');
  const value=await api('screen',{op:'status'});
  assert(value.left<=302-30*i&&value.left>=290-30*i);
  console.log(new Date().toISOString(),'Seconds left',value.left)
 }
 await wait(Math.max(0,when+302000-Date.now()));
 await api('state',undefined,401);
 await api('screen',{op:'active'},401);
 console.log(new Date().toISOString(),'PASS five-minute idle logout despite background status checks and automatic refresh');
});
