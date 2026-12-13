import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { createClient } from "@supabase/supabase-js";

export class BookingError extends Error {
  constructor(readonly status: number, code: string, readonly retryAfter?: number) { super(code); }
}

function secret() {
  const key = process.env.BOOKEY_BOOKING_SECRET;
  if (!key || Buffer.byteLength(key) < 32) throw new BookingError(503, "unavailable");
  return key;
}
export function identity(kind: string, value: string) {
  return createHmac("sha256", secret()).update(kind + ":" + value).digest("hex");
}
export function manageToken(key: string, phone: string) {
  return createHmac("sha256", secret()).update("manage:" + key + ":" + phone).digest("base64url");
}
export const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

// Only a trusted ingress can attest the network peer. Unsigned installations share one conservative bucket.
export function clientIp(headers: Headers) {
  const key = process.env.BOOKEY_INGRESS_SECRET;
  if (!key) return "shared";
  if (Buffer.byteLength(key) < 32) throw new BookingError(503, "unavailable");
  const ip = headers.get("x-bookey-ip") ?? "";
  const time = headers.get("x-bookey-time") ?? "";
  const signature = headers.get("x-bookey-signature") ?? "";
  const expected = createHmac("sha256", key).update(time + ":" + ip).digest();
  if (!isIP(ip) || !/^\d{10}$/.test(time) || Math.abs(Date.now() / 1000 - Number(time)) > 60 ||
      !/^[0-9a-f]{64}$/.test(signature) || !timingSafeEqual(Buffer.from(signature, "hex"), expected)) {
    throw new BookingError(403, "untrusted_ingress");
  }
  return isIP(ip) === 6 ? new URL("http://[" + ip + "]").hostname : ip;
}

export async function customerId(header: string | null) {
  if (header === null) return null;
  const jwt = /^Bearer ([^\s]{1,8192})$/.exec(header)?.[1];
  if (!jwt) throw new BookingError(401, "invalid_session");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new BookingError(503, "auth_unavailable");
  const auth = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const { data, error } = await auth.auth.getUser(jwt);
  if (error && ![400, 401, 403].includes(error.status ?? 0)) throw new BookingError(503, "auth_unavailable");
  if (error || !data.user) throw new BookingError(401, "invalid_session");
  try {
    // The exact token above was authenticated. The database also checks the live session and local revocation.
    const {sub,session_id,exp,aal}=JSON.parse(Buffer.from(jwt.split(".")[1],"base64url").toString());
    if(!data.user.email_confirmed_at||sub!==data.user.id||!session_id||!Number.isInteger(exp)||exp*1000<=Date.now()||
      !["aal1","aal2"].includes(aal))throw Error();
    return {sub,session_id,exp,aal};
  }catch{throw new BookingError(401,"invalid_session");}
}

export async function verifyChallenge(token?: string, requestKey?: string) {
  const key = process.env.TURNSTILE_SECRET_KEY;
  const site = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  if (!key && !site) return;
  if (!key || !site) throw new BookingError(503, "challenge_unavailable");
  if (!token) throw new BookingError(403, "challenge_required");
  const body = new URLSearchParams({ secret: key, response: token });
  if (requestKey) body.set("idempotency_key", requestKey);
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST", body, signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new BookingError(503, "challenge_unavailable");
  const result = await response.json();
  if (result.success !== true || result.action !== "bookey_hold" ||
      (process.env.TURNSTILE_HOSTNAME && result.hostname !== process.env.TURNSTILE_HOSTNAME)) {
    throw new BookingError(403, "challenge_failed");
  }
}
