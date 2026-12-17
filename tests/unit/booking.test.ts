import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { randomUUID, createHmac } from "node:crypto";
import { POST } from "@/app/api/bookings/route";
import { GET } from "@/app/api/availability/route";
import { clientIp, customerId, identity, verifyChallenge } from "@/lib/booking/security";

const { query, getUser } = vi.hoisted(() => ({ query: vi.fn(), getUser: vi.fn() }));
vi.mock("@/lib/booking/gateway", () => ({ bookingQuery: query }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth: { getUser } }) }));

const resource = randomUUID();
const sample = { proof:randomUUID(), code:"123456", action: "hold", resource, start: "2030-01-07T04:30:00Z", slots: 1, phone: "+94700000000" };
const key = randomUUID();
const manage = "Bearer " + "a".repeat(43);
function request(body: unknown, auth?: string) {
  const headers = new Headers({ "Content-Type": "application/json", "Idempotency-Key": key });
  headers.set("Cookie","bookey_guest="+"a".repeat(64));
  if (auth) headers.set("Authorization", auth);
  return new Request("http://localhost/api/bookings", { method: "POST", headers, body: JSON.stringify(body) });
}

beforeEach(() => {
  vi.stubEnv("BOOKEY_MOCK_MAILBOX", join(tmpdir(), "bookey-mail-test"));
  vi.stubEnv("BOOKEY_BOOKING_DATABASE_URL","postgresql://127.0.0.1/bookey_s01_abcd");
  vi.stubEnv("VERCEL","");
  vi.stubEnv("BOOKEY_BOOKING_SECRET", "k".repeat(32));
  for (const name of ["BOOKEY_INGRESS_SECRET","TURNSTILE_SECRET_KEY","NEXT_PUBLIC_TURNSTILE_SITE_KEY","TURNSTILE_HOSTNAME"])
    vi.stubEnv(name, "");
  query.mockReset().mockImplementation(async (name: string) => name === "limit" ? 0 : { state: "held" });
  getUser.mockReset();
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("issues stable guest capabilities and accepts identities only from Supabase Auth", async () => {
  const a = await (await POST(request(sample))).json();
  const b = await (await POST(request(sample))).json();
  expect(Boolean(a.manageToken && a.manageToken === b.manageToken)).toBe(true);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL","https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY","synthetic");
  const user = randomUUID();
  const token="synthetic."+Buffer.from(JSON.stringify({sub:user,session_id:randomUUID(),exp:Math.floor(Date.now()/1000)+300,aal:"aal1"})).toString("base64url")+".fixture";
  getUser.mockResolvedValue({ data: { user: { id: user,email_confirmed_at:"verified" } }, error: null });
  expect((await POST(request(sample,"Bearer synthetic-test-session"))).status).toBe(401);
  expect((await POST(request(sample,"Bearer "+token))).status).toBe(201);
  expect(query.mock.calls.at(-1)?.[1][4]).toBe(user);
  expect(getUser).toHaveBeenCalledWith(token);
  expect((await POST(request({ ...sample, customer: user }))).status).toBe(400);
});

it("keeps auth errors and configuration failures separate", async () => {
  expect(await customerId(null)).toBeNull();
  await expect(customerId("invalid")).rejects.toMatchObject({ status: 401 });
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY","");
  await expect(customerId("Bearer sample")).rejects.toMatchObject({ status: 503 });
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL","https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY","synthetic");
  for (const [upstream, expected] of [[403,401],[500,503]]) {
    getUser.mockResolvedValue({ data: { user: null }, error: { status: upstream } });
    await expect(customerId("Bearer sample")).rejects.toMatchObject({ status: expected });
  }
});

it("uses an authenticated ingress or a shared IP bucket and rejects weak keys", () => {
  expect(clientIp(new Headers({ "X-Forwarded-For":"198.51.100.1" }))).toBe("shared");
  vi.stubEnv("BOOKEY_INGRESS_SECRET","short");
  expect(() => clientIp(new Headers())).toThrow("unavailable");
  const secret="x".repeat(32);
  vi.stubEnv("BOOKEY_INGRESS_SECRET",secret);
  const time=String(Math.floor(Date.now()/1000)), ip="2001:0db8::1";
  const headers=new Headers({ "x-bookey-time":time, "x-bookey-ip":ip,
    "x-bookey-signature":createHmac("sha256",secret).update(time+":"+ip).digest("hex") });
  expect(clientIp(headers)).toBe("[2001:db8::1]");
  headers.set("x-bookey-time","1234567890");
  expect(() => clientIp(headers)).toThrow("untrusted_ingress");
  vi.stubEnv("BOOKEY_MOCK_MAILBOX", join(tmpdir(), "bookey-mail-test"));
  vi.stubEnv("BOOKEY_BOOKING_DATABASE_URL","postgresql://127.0.0.1/bookey_s01_abcd");
  vi.stubEnv("VERCEL","");
  vi.stubEnv("BOOKEY_BOOKING_SECRET","");
  expect(() => identity("phone","synthetic")).toThrow("unavailable");
});

it("enforces Turnstile only with matching server verification, action and host", async () => {
  const lookup=vi.fn();
  vi.stubGlobal("fetch",lookup);
  await verifyChallenge();
  expect(lookup).not.toHaveBeenCalled();
  vi.stubEnv("TURNSTILE_SECRET_KEY","synthetic-secret");
  await expect(verifyChallenge()).rejects.toMatchObject({ status:503 });
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY","synthetic-site");
  vi.stubEnv("TURNSTILE_HOSTNAME","example.test");
  await expect(verifyChallenge()).rejects.toMatchObject({ status:403 });
  lookup.mockResolvedValueOnce(new Response(null,{status:503}));
  await expect(verifyChallenge("test")).rejects.toMatchObject({ status:503 });
  for (const fields of [{ success:false },{ success:true, action:"wrong" },{ success:true, action:"bookey_hold", hostname:"other.test" }]) {
    lookup.mockResolvedValueOnce(Response.json(fields));
    await expect(verifyChallenge("test")).rejects.toMatchObject({ status:403 });
  }
  lookup.mockResolvedValueOnce(Response.json({ success:true,action:"bookey_hold",hostname:"example.test" }));
  await verifyChallenge("test",key);
  expect(lookup.mock.calls.at(-1)?.[1].body.get("idempotency_key")).toBe(key);
  expect(lookup.mock.calls.at(-1)?.[0]).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
});

it("maps terminal states, domain errors, limits and outages without disclosing backend details", async () => {
  for(const action of ["hold","confirm","cancel","move","ticket"]) {
    query.mockImplementation(async name => name==="limit"?0:{state:"expired"});
    const data=action==="hold"?sample:action==="move"?{action,id:resource,resource,start:sample.start,slots:1}:{action,id:resource};
    expect((await POST(request(data,action==="hold"?undefined:manage))).status).toBe(410);
    if(action!=="hold") {
      query.mockImplementation(async name => name==="limit"?0:{state:"confirmed"});
      expect((await POST(request(data,manage))).status).toBe(200);
    }
  }
  for (const [code,message,status] of [["23P01","private detail",409],["BK429","hold_limit",429],
    ["BK403","policy_window",403],["BK422","pay_at_venue_disabled",422],["08000","private detail",503]]) {
    query.mockImplementation(async name => { if(name==="limit") return 0; throw Object.assign(new Error(String(message)),{code}); });
    const r=await POST(request(sample)); expect(r.status).toBe(status);expect(await r.text()).not.toContain("private detail");
  }
  query.mockResolvedValue(18);
  const r=await POST(request(sample));
  expect(r.status).toBe(429);expect(r.headers.get("retry-after")).toBe("18");
});

it("validates content, idempotency, authorization, query and size before allocation",async()=>{
  expect((await POST(request({...sample,slots:0}))).status).toBe(400);
  expect((await POST(request({...sample,extra:"x".repeat(8192)}))).status).toBe(413);
  const badKey=request(sample);badKey.headers.delete("Idempotency-Key");
  expect((await POST(badKey)).status).toBe(400);
  const badType=request(sample);badType.headers.set("Content-Type","text/plain");
  expect((await POST(badType)).status).toBe(415);
  const empty=new Request("http://localhost",{method:"POST",headers:request(sample).headers});
  expect((await POST(empty)).status).toBe(400);
  expect((await POST(request({action:"cancel",id:resource}))).status).toBe(401);
  const get=(params:string)=>GET(new Request("http://localhost/api/availability?"+params));
  expect((await get("resource="+resource)).status).toBe(400);
  expect((await get("resource="+resource+"&date=2030-02-31")).status).toBe(400);
  query.mockImplementation(async name=>name==="limit"?0:[]);
  expect(await (await get("resource="+resource+"&date=2030-01-07")).json()).toEqual({slots:[],closures:[]});
  query.mockRejectedValue(new Error("synthetic outage"));
  expect((await get("resource="+resource+"&date=2030-01-07")).status).toBe(503);
});

it("requires a bound guest session and a valid fresh proof for a no-store JSON attachment",async()=>{
  const input={action:"guestFile",id:resource,proof:sample.proof,code:sample.code};
  const missing=request(input,manage);missing.headers.delete("Cookie");
  expect((await POST(missing)).status).toBe(403);
  query.mockResolvedValueOnce(0).mockResolvedValueOnce(null);
  expect((await POST(request(input,manage))).status).toBe(403);
  const reply=await POST(request(input,manage));
  expect(reply.headers.get("cache-control")).toContain("no-store");
  expect(reply.headers.get("content-disposition")).toContain("attachment");
  const args=query.mock.calls.at(-1)!;
  expect(args[0]).toBe("guestFile");
  expect(args[1][4]).toBe(identity(sample.proof,sample.code));
});
it("binds the displayed terms revision and reports a stale agreement",async()=>{
  const input={action:"confirm",id:resource,termsVersion:2};
  await POST(request(input,manage));
  expect(query.mock.calls.at(-1)?.[1][3]).toBe(2);
  query.mockResolvedValueOnce(0).mockRejectedValueOnce(Object.assign(new Error("terms_changed"),{code:"BK409"}));
  expect((await POST(request(input,manage))).status).toBe(409);
});
