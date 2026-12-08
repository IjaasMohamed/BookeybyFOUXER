export const mediaLimit=5*1024*1024;
export function mediaType(bytes:Uint8Array,document:boolean):string|null {
  if(!bytes.length||bytes.length>mediaLimit)return null;
  const magic=(values:number[],offset=0)=>values.every((v,i)=>bytes[offset+i]===v);
  if(document)return magic([37,80,68,70,45])?"application/pdf":null;
  if(magic([255,216,255]))return "image/jpeg";
  if(magic([137,80,78,71,13,10,26,10]))return "image/png";
  if(magic([82,73,70,70])&&magic([87,69,66,80],8))return "image/webp";
  return null;
}
