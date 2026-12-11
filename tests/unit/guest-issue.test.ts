import {afterEach,beforeEach,expect,it,vi} from "vitest";
const {query}=vi.hoisted(()=>({query:vi.fn()}));
vi.mock("@/lib/booking/gateway",()=>({bookingQuery:query}));
import {POST} from "@/app/api/guest-code/route";
import {identity} from "@/lib/booking/security";
import {provider} from "@/lib/guest/verification";

const bindings:Record<string,string>={
 BOOKEY_EMAIL_PROVIDER:"resend-preview",VERCEL:"1",VERCEL_ENV:"preview",
 BOOKEY_EMAIL_RESEND_API_KEY:"re_fixture_key_not_real",BOOKEY_EMAIL_FROM:"sender@example.test",
 BOOKEY_EMAIL_PREVIEW_RECIPIENT:"Controlled@Example.test",BOOKEY_BOOKING_SECRET:"synthetic-route-secret-with-at-least-32-bytes",
 BOOKEY_BOOKING_DATABASE_URL:"postgresql://127.0.0.1/bookey_s01_abcd",
};
const send=vi.fn<typeof fetch>();
function request(email="CONTROLLED@example.test",cookie=""){
 return new Request("https://protected-preview.example.test/api/guest-code",{method:"POST",
  headers:{"Content-Type":"application/json",Cookie:cookie},body:JSON.stringify({email,phone:"+94700000000"})});
}
beforeEach(()=>{
 for(const name of ["BOOKEY_MOCK_MAILBOX","BOOKEY_INGRESS_SECRET","TURNSTILE_SECRET_KEY","NEXT_PUBLIC_TURNSTILE_SITE_KEY"])vi.stubEnv(name,"");
 for(const [name,value] of Object.entries(bindings))vi.stubEnv(name,value);
 query.mockReset();query.mockImplementation(async(name:string)=>{
  if(name==="limit")return 0;if(name==="issueCode")return true;throw Error("Unexpected gateway operation");
 });
 send.mockReset();send.mockResolvedValue(Response.json({id:"fixture-response"}));vi.stubGlobal("fetch",send);
});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});

it("refuses a non-allowlisted recipient before creating a challenge or sending",async()=>{
 const response=await POST(request("other@example.test"));
 expect(response.status).toBe(503);expect(await response.json()).toEqual({error:"verification_unavailable"});
 expect(response.headers.get("set-cookie")).toBeNull();
 expect(query.mock.calls.map(c=>c[0])).toEqual(["limit"]);expect(send).not.toHaveBeenCalled();
});
const disabled:[string,Record<string,string|undefined>][]=[
 ["Production",{VERCEL_ENV:"production"}],
 ["local runtime",{VERCEL:undefined}],
 ["mixed mailbox",{BOOKEY_MOCK_MAILBOX:"/tmp/bookey-mail-fixture"}],
 ["missing key",{BOOKEY_EMAIL_RESEND_API_KEY:undefined}],
 ["missing sender",{BOOKEY_EMAIL_FROM:undefined}],
 ["missing recipient",{BOOKEY_EMAIL_PREVIEW_RECIPIENT:undefined}],
 ["mock mode with preview bindings",{BOOKEY_EMAIL_PROVIDER:"mock"}],
 ["unset mode with preview bindings",{BOOKEY_EMAIL_PROVIDER:undefined}],
];
it.each(disabled)("fails closed at the provider and route in %s",async(_label,overrides)=>{
 for(const [name,value] of Object.entries(overrides))vi.stubEnv(name,value);
 expect(()=>provider()).toThrow("verification_unavailable");
 const response=await POST(request());
 expect(response.status).toBe(503);expect(await response.json()).toEqual({error:"verification_unavailable"});
 expect(response.headers.get("set-cookie")).toBeNull();
 expect(query).not.toHaveBeenCalled();expect(send).not.toHaveBeenCalled();
});
it("returns only proof and an HttpOnly secure cookie after one approved delivery",async()=>{
 const response=await POST(request()),payload=await response.json();
 expect(response.status).toBe(200);expect(Object.keys(payload)).toEqual(["proof"]);
 expect(response.headers.get("cache-control")).toBe("no-store");
 const cookie=response.headers.get("set-cookie")??"";
 expect(/^bookey_guest=[a-f0-9]{64}; Path=\/api; HttpOnly; SameSite=Strict; Max-Age=86400; Secure$/.test(cookie)).toBe(true);
 expect(query.mock.calls.map(c=>c[0])).toEqual(["limit","issueCode"]);expect(send).toHaveBeenCalledTimes(1);
 const [url,init]=send.mock.calls[0],outbound=JSON.parse(String(init?.body));
 expect(url).toBe("https://api.resend.com/emails");
 expect(outbound.to).toEqual(["controlled@example.test"]);
 const code=/ is (\d{6})\./.exec(outbound.text)?.[1];
 expect(Boolean(code)).toBe(true);
 const args=query.mock.calls[1][1] as unknown[],sid=/bookey_guest=([a-f0-9]{64})/.exec(cookie)?.[1];
 expect(args[0]===payload.proof).toBe(true);
 expect(args[1]===identity("session",sid??"")).toBe(true);
 expect(args[2]===identity("email","controlled@example.test")).toBe(true);
 expect(args[3]===identity("phone","+94700000000")).toBe(true);
 expect(args[4]===identity(payload.proof,code??"")).toBe(true);
 // Boolean diagnostics avoid printing OTP, cookie or provider receipt on a failed assertion.
 expect(JSON.stringify(payload).includes(code??"missing-code")).toBe(false);
 expect(JSON.stringify(payload).includes("fixture-response")).toBe(false);
});
it("sanitizes uncertain delivery, retains the resend result and does not resend during cooldown",async()=>{
 let issued=false;
 query.mockImplementation(async(name:string)=>{
  if(name==="limit")return 0;
  if(name==="issueCode"){if(issued)return false;issued=true;return true;}
  throw Error("Unexpected gateway operation");
 });
 send.mockRejectedValue(Error("private provider failure must not escape"));
 const failed=await POST(request());
 expect(failed.status).toBe(503);expect(failed.headers.get("retry-after")).toBe("60");
 expect(failed.headers.get("set-cookie")).toBeNull();expect(await failed.json()).toEqual({error:"verification_unavailable"});
 const retry=await POST(request());
 expect(retry.status).toBe(429);expect(retry.headers.get("retry-after")).toBe("60");
 expect(retry.headers.get("set-cookie")).toBeNull();expect(await retry.json()).toEqual({error:"resend_later"});
 expect(send).toHaveBeenCalledTimes(1);
 expect(query.mock.calls.map(c=>c[0])).toEqual(["limit","issueCode","limit","issueCode"]);
});
