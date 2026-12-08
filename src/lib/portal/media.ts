import {z} from "zod";
import {authClient,transaction,type Actor,PortalError} from "./server";
export async function mediaList(actor:Actor,input:unknown){
  const {venue,kind}=z.object({venue:z.uuid(),kind:z.enum(["photo","registration"])}).parse(input);
  const doc=kind==="registration";
  return transaction(actor,async db=>{
    await db.query("select bookey_ops.media_scope($1,$2,false)",[venue,doc]);
    const store=authClient(true).storage.from(doc?"bookey-registration":"bookey-venue-media");
    const files=await store.list(venue,{limit:100});
    if(files.error)throw new PortalError(503,"Storage unavailable");
    const paths=files.data.filter(f=>f.id).map(f=>venue+"/"+f.name);
    if(!paths.length)return [];
    const signed=await store.createSignedUrls(paths,60);
    if(signed.error)throw new PortalError(503,"Storage unavailable");
    return signed.data.filter(f=>f.signedUrl).map(f=>f.signedUrl);
  });
}
