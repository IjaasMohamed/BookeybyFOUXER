import "server-only";
import PDFDocument from "pdfkit";
import {join} from "node:path";
import {company} from "@/config/company";
import type {Report} from "./report";

function lines(r:Report){
 return [[company.brandName,"Analytics"],["Scope",r.scope],["Updated",r.stamp],["Selected",r.period],["Previous",r.previous],
  ...(r.insight?[["Observation",r.insight]]:[]),...(r.proposal?[["Suggestion",r.proposal]]:[]),
  ...r.notes.map(note=>["Definition",note]),...r.sections.flatMap(s=>[[s.title],s.head,...s.rows])];
}
export function csvField(value:string){
 const safe=/^[\s\p{Cf}\p{Cc}]*[=+\-@＝＋－＠]/u.test(value)?"'"+value:value;
 return '"'+safe.replaceAll('"','""')+'"';
}
export function csv(r:Report){
 return "\uFEFF"+lines(r).map(row=>row.map(csvField).join(",")).join("\r\n")+"\r\n";
}

// Keep the same logical rows as CSV, with an embedded font for each script.
export async function pdf(r:Report){
 const doc=new PDFDocument({size:"A4",layout:"landscape",margin:34,autoFirstPage:false});
 const parts:Buffer[]=[];
 const done=new Promise<Buffer>((resolve,reject)=>{
  doc.on("data",b=>parts.push(b));doc.on("end",()=>resolve(Buffer.concat(parts)));doc.on("error",reject);
 });
 const root=join(process.cwd(),"node_modules","@fontsource");
 doc.registerFont("body",join(root,"dm-sans/files/dm-sans-latin-400-normal.woff"));
 doc.registerFont("si",join(root,"noto-sans-sinhala/files/noto-sans-sinhala-sinhala-400-normal.woff"));
 doc.registerFont("ta",join(root,"noto-sans-tamil/files/noto-sans-tamil-tamil-400-normal.woff"));
 let page=0,y=0;
 function next(){
  doc.addPage();page++;
  doc.font("body").fillColor("#0B2545").fontSize(12).text(company.brandName+"   /   "+r.period+"   /   Asia/Colombo",34,22);
  doc.text("Page "+page,715,22);y=53;
 }
 next();
 for(const row of lines(r)){
  const heading=row.length===1;
  const text=row.join("    |    ").replace(/[\r\n\t]/g," ");
  doc.fillColor(heading?"#0B2545":"#213A53").fontSize(heading?12:9);
  let x=34;
  for(const run of text.match(/[\u0D80-\u0DFF]+|[\u0B80-\u0BFF]+|[^\u0D80-\u0DFF\u0B80-\u0BFF]+/gu)??[]){
   const font=/[\u0D80-\u0DFF]/u.test(run)?"si":/[\u0B80-\u0BFF]/u.test(run)?"ta":"body";
   for(const word of run.match(/\S+\s*|\s+/gu)??[]){
    doc.font(font);
    const width=doc.widthOfString(word);
    if(x+width>805){x=34;y+=16;}
    if(y>540){next();doc.font(font).fontSize(heading?12:9);}
    if(width>768){
     for(const char of word){
      const w=doc.widthOfString(char);
      if(x+w>805){x=34;y+=16;}
      if(y>540){next();doc.font(font).fontSize(9);}
      doc.text(char,x,y,{lineBreak:false});x+=w;
     }
     continue;
    }
    doc.text(word,x,y,{lineBreak:false});
    x+=width;
   }
  }
  y+=heading?22:16;
 }
 doc.end();
 return new Uint8Array(await done);
}
