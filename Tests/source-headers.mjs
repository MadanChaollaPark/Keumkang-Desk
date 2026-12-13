// A zero-row schema check must respect column grants and changes of scope.
// All reads and privilege changes are confined to a fresh loopback fixture.
import {withMaria} from './maria-fixture.mjs';
import {deskTest,temp} from './fixture.mjs';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';

await withMaria(async({seed,query})=>{
 const folder=temp('limited-header-'),file=path.join(folder,'fixture.ini');
 seed(folder);fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('[local]','[DB]'));
 const account="'kg_reader'@'127.0.0.1'";
 query(`REVOKE SELECT ON kg_test.* FROM ${account};
 GRANT SELECT ON kg_test.sindo1 TO ${account};
 GRANT SELECT (mcode,irum,rcode,famiry) ON kg_test.sindo2 TO ${account};`);
 const forbidden=value=>assert(!/정진|0101|UNSELECTED-FIELD|kg_reader|localhost|127\.0\.0\.1/.test(JSON.stringify(value)));
 await deskTest(async({api,state})=>{
  const {offer}=await api('bridge/check',{installed:true});
  const {live,check}=await api('bridge/live-open',{ticket:offer.ticket,confirmRisk:true});
  assert(check.ready,check.message);
  assert.deepEqual([...check.tables].sort(),['sindo1','sindo2']);
  const find=(mode,extra)=>api('bridge/live-find',{id:live.id,mode,...extra});
  const first=await find('name',{term:'연습하늘'});forbidden(first);
  const hit=first.groups[0].rows[0];assert.equal(hit.mcode,'001');assert(!hit.handphone);
  const before=await find('family',{pick:hit.pick});
  assert.equal(before.groups.length,2);forbidden(before);
  const preview=await api('bridge/live-preview',{id:live.id});
  assert(!JSON.stringify(preview).includes('정진'));
  await api('bridge/cancel',{ticket:preview.ticket});
  query(`GRANT SELECT (birum) ON kg_test.sindo2 TO ${account};`);
  const change=await find('name',{term:'정진'});
  assert.equal(change.groups[0].rows[0].birum,'정진');
  query(`REVOKE SELECT (birum) ON kg_test.sindo2 FROM ${account};`);
  const again=await find('name',{term:'정진'});
  assert.equal(again.groups[0].rows.length,0);forbidden(again);
  assert.equal((await state()).rows.length,0);
  console.log('PASS zero-row column checks, partial reader and new or withdrawn grants rechecked per transaction');
 },{folder});
},{disableTls:true});
