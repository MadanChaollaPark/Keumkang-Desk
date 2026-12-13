// Disposable MariaDB only. No installed configuration, keys or office records.
import {withMaria} from './maria-fixture.mjs';
import {temp,nonce} from './fixture.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

function check(root,legacy=true){
 const file=path.join(root,nonce()+'.json');
 const child=spawnSync(path.resolve(process.env.EXE),['--headless','--data',root,'--check-source','--report',file,...(legacy?['--allow-installed-legacy']:[])],
  {timeout:45000,windowsHide:true,stdio:'ignore'});
 const info=JSON.parse(fs.readFileSync(file,'utf8'));
 assert.equal(child.status,info.ready?0:3);
 return info;
}
await withMaria(async({seed,query,client})=>{
 const root=temp('installed-report-'),file=path.join(root,'fixture.ini');
 seed(root);
 assert.match(check(root).message,/단일 DB/);
 const installed=fs.readFileSync(file,'utf8').replace('[local]','[DB]');
 fs.writeFileSync(file,installed);
 assert.match(check(root,false).message,/TLS.*제공하지/);
 const info=check(root);
 assert(info.ready,info.message);assert.equal(info.connection,'legacy');assert.match(info.message,/암호화되지/);
 assert.equal(info.tables.length,6);assert(info.consistent);
 for(const x of [client.server,client.user,client.password,client.database,'연습구름','연습하늘','연습동'])assert(!JSON.stringify(info).includes(x));
 const alt=path.join(root,'fixture-alt.ini');fs.writeFileSync(alt,installed);
 assert.match(check(root).message,/단일 DB/);fs.unlinkSync(alt);
 for(const change of [installed.replace('127.0.0.1','localhost'),installed.replace('[DB]','[other]'),installed.replace('127.0.0.1','127.1'),installed+'[other]\nSERVER=127.0.0.1\n']){
  fs.writeFileSync(file,change);assert.equal(check(root).ready,false);
 }
 fs.writeFileSync(file,installed);
 query('ALTER TABLE sindo1 ENGINE=MyISAM;');
 const mixed=check(root);assert(mixed.ready&&!mixed.consistent);
 query('ALTER TABLE suib CHANGE keum old_keum INT;');
 const drift=check(root);assert(!drift.ready);assert.deepEqual(drift.incompatible,['suib']);
 console.log('PASS installed legacy metadata only on request, exact DB section, redirected and ambiguous settings refused, MyISAM and drift detected');
},{disableTls:true});
await withMaria(async({seed})=>{
 const root=temp('installed-secure-'),file=path.join(root,'fixture.ini');seed(root);
 fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('[local]','[DB]'));
 const info=check(root);assert(!info.ready&&!info.connection);assert.match(info.message,/발급 경로/);
 console.log('PASS untrusted TLS certificate never falls through to the older protocol');
},{tls:true});
