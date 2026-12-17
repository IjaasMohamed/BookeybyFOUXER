import {readJson} from "./body";
import { session, provider } from "../guest/verification";
import { z } from "zod";
import { bookingQuery } from "./gateway";
import { BookingError, clientIp, customerId, identity, manageToken, tokenHash, verifyChallenge } from "./security";

const slot = { resource: z.uuid(), start: z.iso.datetime({ offset: true }), slots: z.int().min(1).max(48) };
const addons=z.array(z.strictObject({id:z.uuid(),quantity:z.int().min(1).max(99)})).max(16);
const phone = z.string().regex(/^\+94[0-9]{9}$/);
const command = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("hold"), ...slot, details:z.strictObject({name:z.string().trim().max(120),requests:z.string().trim().max(1000),teams:z.int().positive().max(10000).optional(),revision:z.string().regex(/^[a-f0-9]{32}$/).optional()}).optional(), durationMinutes:z.int().min(1).max(11520).optional(),players:z.int().min(1).max(10000).optional(),addons:addons.optional(), phone, proof:z.uuid().optional(), code:z.string().regex(/^\d{6}$/).optional(), challenge: z.string().min(1).max(2048).optional() }),
  z.strictObject({action:z.literal("guestFile"),id:z.uuid(),proof:z.uuid(),code:z.string().regex(/^\d{6}$/)}),
  z.strictObject({ action: z.literal("ticket"), id: z.uuid() }),
  z.strictObject({ action: z.literal("confirm"), id:z.uuid(), termsVersion:z.int().positive().optional() }),
  z.strictObject({ action: z.literal("cancel"), id: z.uuid() }),
  z.strictObject({ action: z.literal("move"), id: z.uuid(), resource:z.uuid(),start:slot.start,slots:slot.slots.optional(),quoteRevision:z.string().regex(/^[0-9a-f]{32}$/).optional() }),
  z.strictObject({ action:z.literal("moveQuote"),id:z.uuid(),resource:z.uuid(),start:slot.start }),
  z.strictObject({ action:z.literal("moveOptions"),id:z.uuid(),date:z.iso.date() }),
]);
type Receipt = { state: string };

function json(status: number, body: object, retryAfter?: number) {
  const headers = new Headers({ "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" });
  if (retryAfter) headers.set("Retry-After", String(retryAfter));
  return Response.json(body, { status, headers });
}

export function failure(error: unknown) {
  if (error instanceof BookingError) return json(error.status, { error: error.message }, error.retryAfter);
  const code = (error as { code?: string } | null)?.code;
  if (code === "BK409" && error instanceof Error && error.message==="terms_changed")return json(409,{error:"terms_changed"});
  if (code === "23P01") return json(409, { error: "slot_conflict" });
  if (code === "BK429") return json(429, { error: "hold_limit" }, 600);
  const known = ["invalid_interval", "invalid_state", "invalid_identity", "invalid_action", "key_reused", "invalid_transition",
    "unavailable", "unknown_booking", "inactive", "policy_window", "not_bookable", "outside_hours", "missing_price",
    "payment_required", "pay_at_venue_disabled", "different_venue", "venue_closed", "minimum_duration", "capacity_exceeded", "party_required", "invalid_addons", "addon_unavailable", "quote_overflow", "quote_changed", "configuration_changed", "duration_required"];
  if (code && /^BK(400|403|404|409|422)$/.test(code) && error instanceof Error && known.includes(error.message))
    return json(Number(code.slice(2)), { error: error.message });
  if (code === "BK403") return json(403, { error: "access_denied" });
  if (code==="BK409"||code==="BK422") return json(Number(code.slice(2)),{error:"unavailable"});
  return json(503, { error: "temporarily_unavailable" }, 1);
}

export async function rate(bucket: "phone" | "ip", value: string) {
  const subject = identity(bucket, value);
  const retry = await bookingQuery<number>("limit", [bucket, subject]);
  if (retry > 0) throw new BookingError(429, "rate_limit", retry);
  return subject;
}

export async function book(request: Request) {
  try {
    const key = z.uuidv4().safeParse(request.headers.get("Idempotency-Key"));
    if (!key.success) throw new BookingError(400, "idempotency_key_required");
    const parsed = command.safeParse(await readJson(request));
    if (!parsed.success) throw new BookingError(400,"invalid_request");
    const input = parsed.data;
    const guest = input.action === "hold" && !request.headers.has("Authorization");
    if (guest) {
      if (!input.proof || !session(request)) throw new BookingError(403,"verification_required");
      provider();
    }
    const ip = await rate("ip", clientIp(request.headers));
    if (input.action === "hold") {
      if((input.details?.teams??0)>(input.players??1))throw new BookingError(400,"invalid_request");
      const number = await rate("phone", input.phone);
      await verifyChallenge(input.challenge, key.data);
      const customer = await customerId(request.headers.get("Authorization"));
      let token = manageToken(key.data, input.phone);
      let row:Receipt|null;
      if(customer) {
        row=await bookingQuery<Receipt>("configuredHold",[key.data,tokenHash(token),number,ip,customer.sub,input.resource,input.start,input.slots,input.players??null,JSON.stringify(input.addons??[]),input.durationMinutes??null,customer]);
      } else {
        const sid=session(request);
        if(!input.proof || !sid) throw new BookingError(403,"verification_required");
        token=manageToken(key.data,identity("guest-manage",sid+input.proof));
        row=await bookingQuery<Receipt|null>("configuredGuestHold",[key.data,tokenHash(token),number,ip,input.resource,input.start,input.slots,
          input.proof,identity("session",sid),input.code?identity(input.proof,input.code):null,input.players??null,JSON.stringify(input.addons??[]),input.durationMinutes??null,input.details?{...input.details,phone:input.phone}:null]);
        if(!row) throw new BookingError(403,"invalid_or_expired_code");
      }
      return row.state === "expired" ? json(410, { error: "expired", booking: row }) : json(201, { booking: row, manageToken: token });
    }
    const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get("Authorization") ?? "")?.[1];
    if (!token) throw new BookingError(401, "manage_credential_required");
    if(input.action==="guestFile"){
      const sid=session(request);
      if(!sid)throw new BookingError(403,"verification_required");
      const file=await bookingQuery("guestFile",[input.id,tokenHash(token),input.proof,identity("session",sid),identity(input.proof,input.code)]);
      if(!file)throw new BookingError(403,"invalid_or_expired_code");
      return Response.json({booking:file},{headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",
       "Content-Disposition":'attachment; filename="bookey-visit.json"'}});
    }
    if(input.action === "ticket") {
      const row=await bookingQuery<Receipt>("ticket",[input.id,tokenHash(token)]);
      return row.state === "expired" ? json(410,{error:"expired",booking:row}) : json(200,{booking:row});
    }
    if(input.action==="moveQuote")return json(200,{booking:await bookingQuery("moveQuote",[input.id,tokenHash(token),input.resource,input.start])});
    if(input.action==="moveOptions")return json(200,{booking:await bookingQuery("moveOptions",[input.id,tokenHash(token),input.date])});
    const target = input.action === "move" ? [input.resource, input.start, input.slots??null] : [null, null, null];
    const row = input.action==="confirm"
      ?await bookingQuery<Receipt>("confirmTerms",[input.id,tokenHash(token),key.data,input.termsVersion??null])
      :await bookingQuery<Receipt>("configuredManage", [input.id, tokenHash(token), key.data, input.action, ...target,input.action==="move"?input.quoteRevision??null:null]);
    return row.state === "expired" ? json(410, { error: "expired", booking: row }) : json(200, { booking: row });
  } catch (error) { return failure(error); }
}

export async function availability(request: Request) {
  try {
    await rate("ip", clientIp(request.headers));
    const params = new URL(request.url).searchParams;
    if(params.size!==new Set(params.keys()).size)throw new BookingError(400,"invalid_query");
    const values=z.strictObject({resource:z.uuid(),date:z.iso.date(),configured:z.literal("1").optional(),
      duration:z.coerce.number().int().min(1).max(48).optional(),players:z.coerce.number().int().min(1).max(10000).optional(),
      addons:z.string().max(2000).optional()}).safeParse(Object.fromEntries(params));
    if (!values.success) throw new BookingError(400, "invalid_query");
    if(values.data.configured){
      let selected:unknown=[];try{selected=values.data.addons?JSON.parse(values.data.addons):[];}catch{throw new BookingError(400,"invalid_query");}
      const parsedAddons=addons.safeParse(selected);if(!parsedAddons.success)throw new BookingError(400,"invalid_query");
      const options=await bookingQuery<Record<string,unknown>>("configuredAvailability",[values.data.resource,values.data.date,values.data.duration??null,values.data.players??null,JSON.stringify(parsedAddons.data)]);
      const closures=await bookingQuery<unknown[]>("closures",[[values.data.resource],values.data.date]);
      return json(200,{...options,closures});
    }
    if(values.data.duration!==undefined||values.data.players!==undefined||values.data.addons!==undefined)throw new BookingError(400,"invalid_query");
    const slots = await bookingQuery<unknown[]>("availability", [values.data.resource, values.data.date]);
    const closures=await bookingQuery<unknown[]>("closures",[[values.data.resource],values.data.date]);
    return json(200, { slots,closures });
  } catch (error) { return failure(error); }
}


export async function publicClosures(request:Request){
 try{
  await rate("ip",clientIp(request.headers));
  const params=new URL(request.url).searchParams;
  if(params.size!==new Set(params.keys()).size)throw new BookingError(400,"invalid_query");
  const query=Object.fromEntries(params);
  const input=z.strictObject({resources:z.string().max(1850).transform(s=>s.split(",")).pipe(z.array(z.uuid()).min(1).max(50)),date:z.iso.date().optional()}).safeParse(query);
  if(!input.success)throw new BookingError(400,"invalid_query");
  return json(200,{closures:await bookingQuery("closures",[input.data.resources,input.data.date??null])});
 }catch(error){return failure(error);}
}
