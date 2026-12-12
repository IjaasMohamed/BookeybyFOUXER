import {qrcodegen} from "@/lib/vendor/qrcodegen";
export function TicketQr({payload,label="Booking check-in QR code"}:{payload:string;label?:string}) {
  const qr=qrcodegen.QrCode.encodeText(payload,qrcodegen.QrCode.Ecc.MEDIUM);
  const cells:string[]=[];
  for(let y=0;y<qr.size;y++)for(let x=0;x<qr.size;x++)if(qr.getModule(x,y))cells.push(`M${x+4},${y+4}h1v1h-1z`);
  return <svg data-testid="ticket-qr" role="img" aria-label={label} width="232" height="232"
    viewBox={`0 0 ${qr.size+8} ${qr.size+8}`} shapeRendering="crispEdges">
    <rect width="100%" height="100%" fill="white"/><path d={cells.join("")} fill="black"/>
  </svg>;
}
