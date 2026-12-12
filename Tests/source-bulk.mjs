// Run with Tests/Verify-Transition.ps1. Uses synthetic fixtures on loopback only.
// Check equivalence across TLS, a compressed SQL export and the opposite Windows build.
import {withMaria} from './maria-fixture.mjs';
import {deskTest,launchDesk,upload,nonce} from './fixture.mjs';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const homes=Number(process.env.HAEJU_HOMES),seats=Number(process.env.HAEJU_SEATS);
assert(Number.isSafeInteger(homes)&&homes>=2&&homes<=8000);
assert(Number.isInteger(seats)&&seats>=2&&seats<=20);
assert(fs.existsSync(process.env.HAEJU_ALT_DESK));
const begin=Date.now(),log=(event,extra={})=>console.log(JSON.stringify({event,seconds:(Date.now()-begin)/1000,homes,seats,...extra}));
const household=i=>'D'+String(i).padStart(6,'0'), cnt=6+homes*4;
const name=i=>'가상가구'+i;
const hosts={lan:true};
let checked,archive;
await withMaria(async({query,client,pin,dump})=>{
  assert.equal(client.server,'127.0.0.1');
  const target={...client,pin};
  // Only this synthetic fixture owner inserts data into the ephemeral MariaDB.
  query('ALTER TABLE sindo2 CONVERT TO CHARACTER SET euckr; ALTER TABLE suib ADD COLUMN suji int NOT NULL DEFAULT 1, ADD COLUMN del_gb tinyint NOT NULL DEFAULT 1;'+
   " INSERT INTO sindo1(mcode,daeju,juso,zcode) SELECT CONCAT('D',LPAD(seq,6,'0')),CONCAT('가상가구',seq),CONCAT('TEST-ONLY-ADDRESS',seq),'56789' FROM seq_1_to_"+homes+";"+
   " INSERT INTO sindo2(mcode,rcode,irum,birum,famiry,yy,mm,dd,pm,handphone,bigo) SELECT CONCAT('D',LPAD(seq,6,'0')),'01',CONCAT('가상가구',seq),'연습','본인','1980','02','11','양',CONCAT('010-0000-',LPAD(seq,4,'0')),'FAKE-PRIVATE-NOTE' FROM seq_1_to_"+homes+";"+
   " INSERT INTO sindo2(mcode,rcode,irum,famiry) SELECT CONCAT('D',LPAD(seq,6,'0')),'02',CONCAT('두번째',seq),'자녀' FROM seq_1_to_"+homes+";"+
   " INSERT INTO youngga(mcode,rcode,num,yirum,ygwoan,ibil) SELECT CONCAT('D',LPAD(seq,6,'0')),'01',seq,CONCAT('추모',seq),'부','20050101' FROM seq_1_to_"+homes+";"+
   " INSERT INTO suib(mcode,rcode,num,irum,nalja,keum,si_gb,ghm) SELECT CONCAT('D',LPAD(seq,6,'0')),'01',seq+100,CONCAT('가상가구',seq),'2026-12-01',seq*1000,'2','연등 후원' FROM seq_1_to_"+homes+";");
  const original=query("SELECT SUM(keum) FROM suib",true);
  assert.equal(original,String(6000+500*homes*(homes+1)));
  const sql=dump(false);
  log('fixture',{bytes:sql.length,expectedIncome:original});
  await deskTest(async m=>{
    const check=await m.api('bridge/check',target);
    assert(check.ready&&check.consistent);
    assert.equal((await m.state()).version,0);
    const live=await m.api('bridge/preview',target);
    assert.equal(live.total,cnt);
    assert.equal(live.proof.income,original);
    assert.equal(live.held,0);
    assert.equal((await m.state()).version,0);
    log('preview',{rows:live.total,available:check.tables.length});
    await m.api('bridge/apply',{ticket:live.ticket});
    const s=await m.state();
    assert.equal(s.rows.length,cnt);
    assert.equal(s.rows.filter(x=>x.kind==='member').length,2+2*homes);
    const people=new Map(s.rows.filter(x=>x.kind==='member').map(r=>[r.external,r]));
    const head=i=>people.get('sindo:'+household(i)+'/01'), child=i=>people.get('sindo:'+household(i)+'/02');
    for(let i=1;i<=homes;i++){
      assert.equal(head(i).name,name(i));assert.equal(child(i).link,head(i).id);
      assert.equal(head(i).phone,'010-0000-'+String(i).padStart(4,'0'));
    }
    assert(!s.rows.some(x=>x.kind==='ledger'));
    const file=await m.api('bridge/file',upload(gzipSync(sql),'backup_2026년12월13일.sql.gz'));
    assert.equal(file.same,cnt);assert.equal(file.held+file.updated+file.absent+file.added,0);
    assert.equal(file.proof.income,original);
    await m.api('bridge/apply',{ticket:file.ticket,checkedDate:true});
    log('file-agrees',{matching:file.same,converted:homes*2});
    await m.api('network',{op:'start',address:'127.0.0.1'});
    const desks=[m];
    try{
      for(let i=1;i<seats;i++){
        const {ticket}=await m.api('network',{op:'invite',counterOnly:true,maskContacts:true,name:'검증창구'+i});
        const d=await launchDesk({...hosts,exe:(i%2)?process.env.HAEJU_ALT_DESK:process.env.EXE});
        desks.push(d);await d.api('network',{op:'connect',data:ticket});
      }
      const mt=Date.now();
      const users=await Promise.all(desks.map(async(d,i)=>{
        const who=head(1+Math.floor(i*(homes-1)/(seats-1)));
        let since=-1,found,pages=0,seen=0,more=true;
        do{
          const v=await d.api('state?limit=2000&since='+since+'&instance='+(since<0?'':s.instance));
          if(i){
            const text=JSON.stringify(v);
            assert(!text.includes('010-0000-')&&!text.includes('FAKE-PRIVATE-NOTE')&&!text.includes('TEST-ONLY-ADDRESS'));
          }
          for(const row of v.rows)if(row.id===who.id)found=row;
          pages++;seen+=v.rows.length;more=v.more;assert(v.version>since);since=v.version;
        }while(more&&pages<60);
        assert(!more);assert.equal(seen,cnt);assert(found);
        assert.equal(found.name,who.name);
        if(i)assert.equal(found.phone,'•••• '+who.phone.slice(-4));
        return {id:found.id,rev:found.rev,pages};
      }));
      const readMs=Date.now()-mt;
      log('desks-ready',{readMs,each:cnt,pages:users[0].pages});
      // A user completes review of a scheduled change while every desk writes.
      query("UPDATE sindo2 SET birum='갱신' WHERE rcode='02' AND mcode='"+household(homes)+"'");
      const preview=await m.api('bridge/preview',target);
      assert.equal(preview.updated,1);assert.equal(preview.same,cnt-1);
      const posted=await Promise.all(desks.map(async(d,i)=>{
        const {id,rev}=users[i];
        const cmd={nonce:nonce(),mode:'join',name:'검증결제'+i,id,rev,day:s.today,amount:25000,paid:100*(i+1),category:'기도',method:'현금'};
        const result=await d.command('counter',cmd);
        const receipt=await d.command('lookupCounter',{nonce:cmd.nonce});assert.equal(receipt.received,cmd.paid);
        assert((await d.command('counter',cmd)).repeated);
        return result.id;
      }));
      assert.equal(new Set(posted).size,seats);
      await m.api('bridge/apply',{ticket:preview.ticket},409);
      const retried=await m.api('bridge/apply',{ticket:preview.ticket,recheck:true});
      assert.equal(retried.result.rechecked,true);
      const after=await m.state(),expected=100*seats*(seats+1)/2;
      assert.equal(after.rows.length,cnt+seats*2);
      assert.equal(after.rows.find(r=>r.id===child(homes).id).dharma,'갱신');
      assert.equal(after.rows.filter(r=>r.kind==='ledger').reduce((n,r)=>n+r.amount,0),expected);
      assert.equal(after.rows.filter(r=>r.kind==='ledger').length,seats);
      await Promise.all(desks.map(async d=>{
        const delta=await d.api('state?limit=250&since='+s.version+'&instance='+s.instance);
        assert(!delta.reset&&!delta.more);
        assert.equal(delta.version,after.version);
        assert.equal(delta.rows.filter(r=>r.kind==='ledger').length,seats);
        assert.equal(delta.rows.find(r=>r.id===child(homes).id).dharma,'갱신');
      }));
      assert.equal(query('SELECT SUM(keum) FROM suib',true),original);
      log('mixed-writes',{posted:seats,updated:preview.updated,expected});
      const password=nonce();
      archive={password,data:await m.api('backup',{password},200,true)};
      checked=new Map(after.rows.map(r=>[r.id,r]));
    }finally{await Promise.allSettled(desks.slice(1).map(d=>d.stop()));await m.api('network',{op:'stop'})}
  },hosts)
},{tls:true});
await deskTest(async d=>{
 await d.api('restore',upload(archive.data,'test.kdb',{password:archive.password,confirm:'yes'}));
 const s=await d.state();assert.equal(s.rows.length,checked.size);
 for(const row of s.rows)assert.deepEqual(row,checked.get(row.id));
 log('PASS',{rows:s.rows.length,archiveBytes:archive.data.length});
},{exe:process.env.HAEJU_ALT_DESK});
