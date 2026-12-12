// One loopback port per test process. A primary and all of its test desks
// share the module instance, even when a test uses both UI and API fixtures.
import {createServer} from 'node:net';
let assigned;
async function available(){
 const listener=createServer();
 await new Promise((ok,fail)=>listener.once('error',fail).listen({host:'127.0.0.1',port:0,exclusive:true},ok));
 const {port}=listener.address();
 await new Promise((ok,fail)=>listener.close(err=>err?fail(err):ok()));
 if(port<49152||port>65535)throw Error('Windows returned a port outside the supported private test range.');
 return port
}
export function testPort(value){
 if(value)return value;
 return assigned??=available()
}
