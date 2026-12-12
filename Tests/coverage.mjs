import {deskTest,temp,nonce,upload} from './fixture.mjs';
import assert from 'node:assert/strict';
const fixture="CREATE TABLE sindo1(mcode varchar(20),daeju varchar(30),other_private_label text);\n"+
 "INSERT INTO sindo1 VALUES ('T01','피시험가구','DO-NOT-MAP');\n"+
 "INSERT INTO sindo1(mcode,daeju,juso) VALUES ('T02','연습 가구','가상동');\n"+
 "INSERT INTO suib(nalja,num,keum,suji) VALUES ('20241231',4,23000,2),('20250101',5,41000,1);\n"+
 "CREATE TABLE modum(hnum int,mdtit text);\n"+
 "INSERT INTO personal_unselected(other_private_label) VALUES ('DO-NOT-MAP');\n"+
 "INSERT INTO personal_unselected(other_private_label) VALUES ('"+'x'.repeat(4000)+"');\n";
const folder=temp('coverage-'),password=nonce();
let backup,view;
await deskTest(async d=>{
 const open=scope=>d.api('bridge/file',upload(fixture,'data.sql',{scope}));
 const people=await open('people'),p=people.coverage;
 assert.equal(p.tables.length,15);
 const info=(c,k)=>c.tables.find(t=>t.table===k);
 assert.equal(p.otherStatements,2);
 assert.equal(info(p,'sindo1').otherColumns,1);
 assert.equal(info(p,'sindo1').rows,2);assert(info(p,'sindo1').mixed);
 assert.equal(info(p,'sindo2').state,'unseen');
 assert.equal(info(p,'modum').state,'empty');
 assert.equal(info(p,'suib').state,'excluded');
 assert.equal(info(p,'sindo1').columns.join(','),'daeju,juso,mcode');
 const subset=await open('year-2024');assert.equal(info(subset.coverage,'suib').rows,1);
 const everything=await open('all');view=everything.coverage;
 assert.equal(info(view,'suib').rows,2);
 for(const word of ['other_private_label','DO-NOT-MAP','personal_unselected'])assert(!JSON.stringify(everything).includes(word));
 await d.api('bridge/apply',{ticket:everything.ticket});const state=await d.state();
 assert.deepEqual(state.bridge.coverage,view);
 assert(!JSON.stringify(state).includes('DO-NOT-MAP'));
 assert.equal((await d.api('office-check',{})).source.sourceIssues,1);
 backup=await d.api('backup',{password},200,true)
},{folder});
await deskTest(async d=>assert.deepEqual((await d.state()).bridge.coverage,view),{folder});
await deskTest(async d=>{
 await d.api('restore',upload(backup,'copy.kdb',{password,confirm:'yes'}));
 assert.deepEqual((await d.state()).bridge.coverage,view)
});
console.log('PASS all 15 projections distinguish selected, skipped, missing, empty and inconsistent sets, excluding names and values of unrelated fields before and after backup.');
