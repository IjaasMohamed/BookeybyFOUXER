import "server-only";
import {z} from "zod";
import {authClient,transaction,type Actor} from "./server";
export async function lifecycle(actor:Actor,input:Record<string,unknown>) {
  const business=z.uuid().parse(input.business);
  if(input.action==="lifecycle"){
    const target=z.enum(["active","past_due","suspended","revoked"]).parse(input.target);
    const reason=z.string().trim().min(1).max(500).parse(input.reason);
    await transaction(actor,db=>db.query("select bookey_ops.lifecycle($1,$2,$3)",[business,target,reason]));
  }
  const users=await transaction(actor,async db=>(await db.query("select uid from bookey_ops.unsynced($1)",[business])).rows);
  let failed=0;
  for(const {uid} of users){
    const ok=await transaction(actor,async db=>{
      const duration=(await db.query("select bookey_ops.sync_target($1) as duration",[uid])).rows[0].duration;
      if(!duration)return true;
      let success=false;
      try {success=!(await authClient(true).auth.admin.updateUserById(uid,{ban_duration:duration})).error;} catch { /* retry remains available */ }
      await db.query("select bookey_ops.sync_result($1,$2)",[uid,success]);return success;
    });
    if(!ok)failed++;
  }
  return {failed};
}
