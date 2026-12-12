import {expect,it} from "vitest";
import {auditCsv} from "@/lib/portal/audit-csv";

it("quotes spreadsheet cells and exports only the named projection",()=>{
 const row={actor:'\t+SUM(A1)',action:'="test",\r\nnext',target:'@cmd',operation:'-1',
  recorded_at:'now',source:'legacy',ref:'1',revision:null,reason:'private',body:'private'};
 const csv=auditCsv({business:"demo",from:"",through:"",truncated:false,rows:[row]});
 expect(csv.split("\r\n")).toHaveLength(3);
 expect(csv).toContain(`"' +SUM(A1)","'=""test"",  next","'@cmd","'-1",""`);
 expect(csv).not.toContain("private");
});
