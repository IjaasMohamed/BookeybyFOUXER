export function jpegDimensions(bytes){
 if(bytes.length<4||bytes.readUInt16BE(0)!==0xffd8)throw Error('Expected a JPEG screenshot');
 let offset=2;
 while(offset+4<bytes.length){
  if(bytes[offset++]!==0xff)break;
  while(bytes[offset]===0xff)offset++;
  const marker=bytes[offset++];
  if(marker===0xda||marker===0xd9)break;
  const length=bytes.readUInt16BE(offset);
  if(length<2||offset+length>bytes.length)break;
  if([0xc0,0xc1,0xc2].includes(marker)&&length>=7){
   return {width:bytes.readUInt16BE(offset+5),height:bytes.readUInt16BE(offset+3)};
  }
  offset+=length;
 }
 throw Error('Screenshot has no valid JPEG dimensions');
}
