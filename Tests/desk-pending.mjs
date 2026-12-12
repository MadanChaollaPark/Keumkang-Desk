import {temp,launchDesk,nonce} from './fixture.mjs';
import {createServer} from 'node:net';
import assert from 'node:assert/strict';

const socket=createServer();await new Promise(ok=>socket.listen(0,'127.0.0.1',ok));
const port=socket.address().port;await new Promise(ok=>socket.close(ok));assert(port>=49152);
const opts={lan:true,port},folder=temp('last-status-');
const host=await launchDesk(opts);
const peer=async()=>{const net=(await host.api('status')).network;assert.equal(net.peers.length,1);return net.peers[0]};
let c;
try{
 await host.api('network',{op:'start',address:'127.0.0.1'});
 c=await launchDesk({...opts,folder});
 const {ticket}=await host.api('network',{op:'invite',name:'창구 01',counterOnly:true});
 await c.api('network',{op:'connect',data:ticket});
 const s=await c.state();assert.equal((await peer()).pendingSave,false);
 const key=nonce(),marker={nonce:key,op:'begin'};
 await c.api('counter-watch',marker);
 const form={op:'counter',nonce:key,day:s.today,mode:'gift',guest:'모의 시주자',category:'시주',method:'현금',name:'모의',amount:51777};
 await c.api('work',form);
 let info=await peer();assert(info.pendingSave);
 for(const v of [key,'시주자','51777',s.instance])assert(!JSON.stringify(info).includes(v));
 await c.interrupt();
 assert((await peer()).pendingSave);
 c=await launchDesk({...opts,folder});assert((await peer()).pendingSave);
 const proof=await c.command('lookupCounter',{nonce:key});
 assert(proof.found&&proof.received===51777);
 await c.api('counter-watch',{...marker,op:'confirmed'});
 await c.state();assert.equal((await peer()).pendingSave,false);
 assert.equal((await host.state()).version,1);
 console.log('PASS the primary sees a pending acknowledgement at the last contact after a desk interruption. A read-only check clears the signal with no sensitive marker in device status.');
}finally{if(c)await c.stop();await host.stop()}
