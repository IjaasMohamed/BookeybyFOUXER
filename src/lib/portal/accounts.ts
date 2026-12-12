import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { type Actor, authClient, PortalError, transaction } from "./server";

const text = z.string().trim().min(1).max(150);
const fields = z.object({name:text,kind:text,district:text,city:text,contact:text,phone:z.string().regex(/^\+94\d{9}$/),
  email:z.email().max(254),commission:z.coerce.number().min(0).max(100).multipleOf(.01),billing:text,demo:z.boolean()});
const issueInput = z.discriminatedUnion("action",[
  z.object({action:z.literal("register"),business:z.uuid(),operation:z.uuid(),fields}),
  z.object({action:z.literal("issue"),business:z.uuid(),operation:z.uuid()}),
]);
export async function issue(actor:Actor, input:unknown) {
  const request = issueInput.parse(input);
  const {business,operation} = request;
  await transaction(actor, async db=>{
    if (request.action==="register") await db.query("select bookey_ops.reserve_account($1,$2,$3)",[business,request.fields,operation]);
    await db.query("select bookey_ops.prepare_issue($1,$2,$3)",[business,operation,request.action==="issue"]);
  });
  return transaction(actor, async db=>{
    const target = (await db.query("select bookey_ops.issue_target($1,$2) as account",[business,operation])).rows[0].account;
    const credentials=await provision(target,business,"business_owner");
    await db.query("select bookey_ops.finish_issue($1,$2)",[business,operation]);
    return credentials;
  });
}
export async function changePassword(actor:Actor, input:unknown) {
  const {email,password,next} = z.object({email:z.email(),password:z.string().max(256),next:z.string().min(14).max(128)}).parse(input);
  if (password===next) throw new PortalError(400,"Choose a different password");
  return transaction(actor,async db=>{
    const {rows} = await db.query("select bookey_ops.change_target() as epoch");
    const proof = await authClient().auth.signInWithPassword({email,password});
    if (proof.error || proof.data.user?.id!==actor.id || proof.data.user.app_metadata.bookey_epoch!==actor.epoch)
      throw new PortalError(403,"Current credentials required");
    // Auth invalidates existing sessions on password rotation. Check the current
    // session and stage the epoch under the account lock first. Provider failure
    // rolls back both the staged change and its audit record.
    await db.query("select bookey_ops.finish_change($1)",[rows[0].epoch]);
    const admin=authClient(true).auth.admin;
    const epoch=rows[0].epoch;
    const result=await admin.updateUserById(actor.id,{password:next,app_metadata:{
      ...proof.data.user.app_metadata,bookey_changed_from:actor.epoch,bookey_epoch:epoch
    }}).catch(()=>null);
    if(result?.data.user?.app_metadata.bookey_epoch!==epoch){
      // Read back only a provider-owned marker, never the password. A later
      // authenticated sign-in can also reconcile a lost database commit.
      const confirmed=await admin.getUserById(actor.id).catch(()=>null);
      if(confirmed?.data.user?.app_metadata.bookey_epoch!==epoch)
        throw new PortalError(503,"Change unconfirmed. Sign out and sign in with your new password. If unchanged, retry with your temporary password.");
    }
  });
}

export class InvitationConflict extends Error {}
type Target={user:string;email:string;epoch:string;exists:boolean};
export async function provision(target:Target,business:string,role:"business_owner"|"business_staff"){
    const password = randomBytes(24).toString("base64url");
    const admin = authClient(true).auth.admin;
    if(target.exists){
      const existing=await admin.getUserById(target.user);
      const user=existing.data.user;
      if(existing.error || !user || user.email?.toLowerCase()!==target.email ||
          user.app_metadata.role!==role || user.app_metadata.business_id!==business){
        throw new PortalError(409,"Auth identity needs administrator review");
      }
    }
    const attributes = {password,app_metadata:{role,business_id:business,bookey_epoch:target.epoch}};
    const result = target.exists ? await admin.updateUserById(target.user,attributes) :
      await admin.createUser({...attributes,id:target.user,email:target.email,email_confirm:true});
    if(role==="business_staff"&&!target.exists&&
       (result.error?.code==="email_exists"||result.error?.code==="user_already_exists"))throw new InvitationConflict();
    if (result.error || result.data.user?.id!==target.user) throw new PortalError(503,"Credential issuance pending. Retry the same request.");
    return {email:target.email,password};
}
