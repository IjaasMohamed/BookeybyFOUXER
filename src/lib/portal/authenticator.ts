import "server-only";
import {createHash} from "node:crypto";
import {z} from "zod";
import {company} from "@/config/company";
import {authClient,PortalError,type Actor} from "./server";

const request=z.strictObject({action:z.literal("authenticator"),step:z.enum(["start","cancel","verify","remove"]),
  version:z.string().optional(),code:z.string().regex(/^\d{6}$/).optional()});

export function factorVersion(actor:Actor,id=actor.verified??actor.pending){
  return id?createHash("sha256").update(actor.id+":"+id).digest("hex"):undefined;
}

export async function factorAction(actor:Actor,access:string,token:string,input:unknown){
  const {step,code,version}=request.parse(input);
  const challenge=access==="challenge"&&step==="verify"&&!!actor.verified;
  if(!challenge&&!["admin","finance","support","business"].includes(access))
    throw new PortalError(403,"Account access required");
  const client=authClient(false,token).auth;
  const unavailable=new PortalError(503,"Authenticator service unavailable. Try again.");
  const changed=new PortalError(409,"Authenticator status changed. Check the current setup before continuing.");
  if(step==="start"){
    if(actor.required||actor.pending)throw changed;
    const {data,error}=await client.mfa.enroll({factorType:"totp",issuer:company.brandName});
    if(error||!data)throw unavailable;
    return {version:factorVersion(actor,data.id),uri:data.totp.uri,secret:data.totp.secret};
  }
  if(step==="cancel"||step==="remove"){
    const factorId=step==="cancel"?actor.pending:actor.verified;
    if(!factorId||version!==factorVersion(actor,factorId))throw changed;
    if(step==="remove"&&actor.aal!=="aal2")throw new PortalError(403,"Verification required");
    const {error}=await client.mfa.unenroll({factorId});
    if(error)throw unavailable;
    if(step==="cancel")return {cancelled:true};
    return {removed:true};
  }
  const factorId=challenge?actor.verified:actor.pending;
  if(!factorId||!code||version!==factorVersion(actor,factorId))throw changed;
  const {data,error}=await client.mfa.challengeAndVerify({factorId,code});
  if(error&&(!error.status||error.status>=500))throw unavailable;
  if(error||!data)throw new PortalError(403,"Code incorrect or expired. Enter a fresh code.");
  const assurance=await client.mfa.getAuthenticatorAssuranceLevel(data.access_token);
  if(assurance.error||assurance.data.currentLevel!=="aal2")throw unavailable;
  return {session:data.access_token};
}
