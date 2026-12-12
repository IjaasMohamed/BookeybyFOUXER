export type AuditRow={
 source:string;ref:string;actor:string;recorded_at:string;action:string;
 target:string;operation:string|null;revision:number|null;
};
export type AuditPage={business:string;from:string;through:string;truncated:boolean;rows:AuditRow[]};

function cell(value:string|number|null){
 const text=String(value??"").replace(/[\r\n\t]/g," ");
 const safe=/^\s*[=+@-]/u.test(text)?"'"+text:text;
 return '"'+safe.replaceAll('"','""')+'"';
}

export function auditCsv(page:AuditPage){
 const columns=["business","time","source","record","actor","action","target","correlation","revision"];
 return [columns,...page.rows.map(row=>[page.business,row.recorded_at,row.source,row.ref,
  row.actor,row.action,row.target,row.operation,row.revision])]
  .map(row=>row.map(cell).join(",")).join("\r\n")+"\r\n";
}
