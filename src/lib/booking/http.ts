import { z } from "zod";
import { bookingQuery } from "./gateway";
import { BookingError, clientIp, customerId, identity, manageToken, tokenHash, verifyChallenge } from "./security";

const slot = { resource: z.uuid(), start: z.iso.datetime({ offset: true }), slots: z.int().min(1).max(48) };
const phone = z.string().regex(/^\+94[0-9]{9}$/);
const command = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("hold"), ...slot, phone, challenge: z.string().min(1).max(2048).optional() }),
  z.strictObject({ action: z.literal("confirm"), id: z.uuid() }),
  z.strictObject({ action: z.literal("cancel"), id: z.uuid() }),
  z.strictObject({ action: z.literal("move"), id: z.uuid(), ...slot }),
]);
type Receipt = { state: string };

function json(status: number, body: object, retryAfter?: number) {
  const headers = new Headers({ "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" });
  if (retryAfter) headers.set("Retry-After", String(retryAfter));
  return Response.json(body, { status, headers });
}

function failure(error: unknown) {
  if (error instanceof BookingError) return json(error.status, { error: error.message }, error.retryAfter);
  const code = (error as { code?: string } | null)?.code;
  if (code === "23P01") return json(409, { error: "slot_conflict" });
  if (code === "BK429") return json(429, { error: "hold_limit" }, 600);
  const known = ["invalid_interval", "invalid_state", "invalid_identity", "invalid_action", "key_reused", "invalid_transition",
    "unavailable", "unknown_booking", "inactive", "policy_window", "not_bookable", "outside_hours", "missing_price",
    "payment_required", "different_venue"];
  if (code && /^BK(400|403|404|409|422)$/.test(code) && error instanceof Error && known.includes(error.message))
    return json(Number(code.slice(2)), { error: error.message });
  return json(503, { error: "temporarily_unavailable" }, 1);
}

async function rate(bucket: "phone" | "ip", value: string) {
  const subject = identity(bucket, value);
  const retry = await bookingQuery<number>("limit", [bucket, subject]);
  if (retry > 0) throw new BookingError(429, "rate_limit", retry);
  return subject;
}

async function readBody(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
    throw new BookingError(415, "json_required");
  const reader = request.body?.getReader();
  if (!reader) throw new BookingError(400, "invalid_request");
  let bytes = 0;
  const chunks: Uint8Array[] = [];
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 8192) { await reader.cancel(); throw new BookingError(413, "body_too_large"); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  try { return command.parse(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
  catch { throw new BookingError(400, "invalid_request"); }
}

export async function book(request: Request) {
  try {
    const ip = await rate("ip", clientIp(request.headers));
    const key = z.uuidv4().safeParse(request.headers.get("Idempotency-Key"));
    if (!key.success) throw new BookingError(400, "idempotency_key_required");
    const input = await readBody(request);
    if (input.action === "hold") {
      const number = await rate("phone", input.phone);
      await verifyChallenge(input.challenge, key.data);
      const customer = await customerId(request.headers.get("Authorization"));
      const token = manageToken(key.data, input.phone);
      const row = await bookingQuery<Receipt>("hold", [key.data, tokenHash(token), number, ip, customer, input.resource, input.start, input.slots]);
      return row.state === "expired" ? json(410, { error: "expired", booking: row }) : json(201, { booking: row, manageToken: token });
    }
    const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get("Authorization") ?? "")?.[1];
    if (!token) throw new BookingError(401, "manage_credential_required");
    const target = input.action === "move" ? [input.resource, input.start, input.slots] : [null, null, null];
    const row = await bookingQuery<Receipt>("manage", [input.id, tokenHash(token), key.data, input.action, ...target]);
    return row.state === "expired" ? json(410, { error: "expired", booking: row }) : json(200, { booking: row });
  } catch (error) { return failure(error); }
}

export async function availability(request: Request) {
  try {
    await rate("ip", clientIp(request.headers));
    const params = new URL(request.url).searchParams;
    if (params.size !== 2) throw new BookingError(400, "invalid_query");
    const values = z.strictObject({ resource: z.uuid(), date: z.iso.date() }).safeParse(Object.fromEntries(params));
    if (!values.success) throw new BookingError(400, "invalid_query");
    const slots = await bookingQuery<unknown[]>("availability", [values.data.resource, values.data.date]);
    return json(200, { slots });
  } catch (error) { return failure(error); }
}
