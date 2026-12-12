import assert from 'node:assert/strict';
import {deskTest,upload} from './fixture.mjs';
const source=`INSERT INTO sindo1(mcode,daeju,nalja,juso,zcode,phone1,gubun,mdsw1) VALUES
 ('A1','가상대주','20200104','가상동 77','00001','000-1234',1,1);
INSERT INTO sindo2(mcode,rcode,irum,birum,handphone,yy,mm,dd,pm,stime,bigo) VALUES
 ('A1','01','가상대주','언제나','010-0000-0001',1984,7,12,'음','12시','확인 메모');
INSERT INTO youngga(mcode,rcode,num,yirum,bon,bgwoan,ibil,birum) VALUES
 ('A1','01',2,'연습영가','가상본','조부','19990308','가상대주');`;
const missing=`INSERT INTO sindo1(mcode,daeju) VALUES ('A1','가상대주');
INSERT INTO sindo2(mcode,rcode,irum) VALUES ('A1','01','가상대주');
INSERT INTO youngga(mcode,rcode,num,yirum) VALUES ('A1','01',2,'연습영가');`;
await deskTest(async({api,state,save})=>{
 const pre=s=>api('bridge/file',upload(s,'copy.sql',{scope:'people'}));
 const apply=({ticket},accept=[])=>api('bridge/apply',{ticket,accept});
 await apply(await pre(source));
 const read=async kind=>(await state()).rows.find(r=>r.kind===kind);
 const original=await read('member'),spirit=await read('spirit');
 assert.equal(original.address,'가상동 77');assert.equal(spirit.link,original.id);
 const blank=await pre(source.replace('010-0000-0001',''));
 assert.equal(blank.held,1);assert.deepEqual(blank.issues[0].emptyFields,['휴대전화']);
 const reduced=await pre(missing);
 assert.equal(reduced.held,2);assert.equal(reduced.updated,0);
 const person=reduced.issues.find(x=>x.kind==='member'),ancestor=reduced.issues.find(x=>x.kind==='spirit');
 for(const label of ['등록일','법명','일반전화','우편번호','주소','휴대전화','생년월일','양력·음력 구분','태어난 시','메모','신도 구분','금강 모듬'])assert(person.emptyFields.includes(label),label);
 for(const label of ['사망일','본관','관계','메모'])assert(ancestor.emptyFields.includes(label),label);
 await apply(reduced);assert.deepEqual(await read('member'),original);assert.deepEqual(await read('spirit'),spirit);
 const changed=await pre(source.replace('가상동 77','가상동 78'));assert.equal(changed.held,0);assert.equal(changed.updated,1);
 await apply(changed);assert.equal((await read('member')).address,'가상동 78');
 await save({...await read('member'),allowText:true,allowPost:true,groups:'직접 추가'});
 const next=await pre(missing);
 assert.match(next.issues.find(r=>r.key===person.key).reason,/동의/);
 await apply(next,[person.key]);
 const edited=await read('member');assert(!edited.phone&&!edited.address&&!edited.allowText&&!edited.allowPost);
 assert.equal(edited.groups,'직접 추가');assert.deepEqual(await read('spirit'),spirit);
 const rename=await pre(missing.replace('연습영가','같은 번호 다른 분'));
 assert.equal(rename.held,1);assert.match(rename.issues[0].reason,/이름/);
 assert(rename.issues[0].emptyFields.includes('관계'));
 await apply(rename);assert.deepEqual(await read('spirit'),spirit);
 const mixed=await pre(source.replace('가상대주\');',"다른 복위자');"));
 assert(mixed.issues.some(x=>x.emptyFields?.includes('복위자 연결')));
 console.log('PASS shortened and blank Kumgang exports, preserved contacts and anniversaries, explicit one-person removal resets destination consent, changed and missing spirit identities held for review.')
});
