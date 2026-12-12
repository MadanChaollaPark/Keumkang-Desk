import {crc32} from 'node:zlib';
export function zip(inputs){
 const blocks=[],central=[];let at=0;
 for(const [key,value] of inputs){
  const name=Buffer.from(key),body=Buffer.from(value),header=Buffer.alloc(30),entry=Buffer.alloc(46);
  header.writeUInt32LE(0x04034b50);header.writeUInt16LE(20,4);header.writeUInt32LE(crc32(body),14);
  header.writeUInt32LE(body.length,18);header.writeUInt32LE(body.length,22);header.writeUInt16LE(name.length,26);
  entry.writeUInt32LE(0x02014b50);entry.writeUInt16LE(20,4);header.copy(entry,6,4);entry.writeUInt32LE(at,42);
  blocks.push(header,name,body);central.push(entry,name);at+=header.length+name.length+body.length
 }
 const directory=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);
 end.writeUInt16LE(inputs.length,8);end.writeUInt16LE(inputs.length,10);
 end.writeUInt32LE(directory.length,12);end.writeUInt32LE(at,16);
 return Buffer.concat([...blocks,directory,end])
}
