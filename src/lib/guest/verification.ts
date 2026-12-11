import {readJson} from "../booking/body";
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { z } from "zod";
import { bookingQuery } from "../booking/gateway";
import { BookingError, clientIp, identity } from "../booking/security";

import {pilotEmailBindings, previewEmailProvider, type GuestEmailProvider} from "./preview-email";

class MockMailbox implements GuestEmailProvider {
  constructor(private readonly directory:string) {}
  accepts(email:string) { return email.endsWith(".invalid"); }
  async deliver(id:string, email:string, code:string) {
    if (!this.accepts(email)) throw new BookingError(400,"synthetic_email_required");
    await writeFile(join(this.directory,id), code, {mode:0o600, flag:"wx"});
  }
}
export function provider():GuestEmailProvider {
  const mode = process.env.BOOKEY_EMAIL_PROVIDER;
  if (mode === "resend-preview") {
    const delivery = previewEmailProvider(process.env);
    if (!delivery) throw new BookingError(503,"verification_unavailable");
    return delivery;
  }
  if ((mode && mode !== "mock") || pilotEmailBindings.some(name => Boolean(process.env[name]))) {
    throw new BookingError(503,"verification_unavailable");
  }
  const db = new URL(process.env.BOOKEY_BOOKING_DATABASE_URL || "about:blank");
  const dir = process.env.BOOKEY_MOCK_MAILBOX;
  if (!dir || dirname(dir)!==tmpdir() || !/^bookey-mail-[a-zA-Z0-9]+$/.test(basename(dir)) || process.env.TURNSTILE_SECRET_KEY || process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || process.env.VERCEL || !["127.0.0.1","localhost","[::1]"].includes(db.hostname)
    || !/^\/bookey_s01_[a-f0-9]+$/.test(db.pathname)) throw new BookingError(503,"verification_unavailable");
  return new MockMailbox(dir);
}
export function session(request:Request) {
  return /(?:^|;\s*)bookey_guest=([a-f0-9]{64})(?:;|$)/.exec(request.headers.get("cookie") ?? "")?.[1];
}
const contact=z.strictObject({email:z.email().max(254),phone:z.string().regex(/^\+94\d{9}$/)});
export async function issue(request:Request) {
  const delivery=provider();
  const retry=await bookingQuery<number>("limit",["ip",identity("otp-ip",clientIp(request.headers))]);
  if(retry) throw new BookingError(429,"rate_limit",retry);
  const {email,phone}=contact.parse(await readJson(request));
  const normalized=email.toLowerCase();
  if(!delivery.accepts(normalized)) {
    if(delivery instanceof MockMailbox) throw new BookingError(400,"synthetic_email_required");
    throw new BookingError(503,"verification_unavailable");
  }
  const sid=session(request) ?? randomBytes(32).toString("hex");
  const id=randomUUID(), code=String(randomInt(1000000)).padStart(6,"0");
  const ok=await bookingQuery<boolean>("issueCode",[id,identity("session",sid),identity("email",normalized),identity("phone",phone),identity(id,code)]);
  if(!ok) throw new BookingError(429,"resend_later",60);
  try { await delivery.deliver(id,normalized,code); }
  catch { throw new BookingError(503,"verification_unavailable",60); }
  const secure=new URL(request.url).protocol==="https:" ? "; Secure" : "";
  return Response.json({proof:id},{headers:{"Cache-Control":"no-store","Set-Cookie":"bookey_guest="+sid+"; Path=/api; HttpOnly; SameSite=Strict; Max-Age=86400"+secure}});
}
