import {afterEach,expect,it,vi} from "vitest";
import {provider} from "@/lib/guest/verification";
afterEach(()=>vi.unstubAllEnvs());
it.each([
  ["postgresql://127.0.0.1/bookey_s01_abcd","", ""],
  ["postgresql://127.0.0.1/bookey_s01_abcd","/project/public",""],
  ["postgresql://db.example.invalid/bookey_s01_abcd","/tmp/synthetic",""],
  ["postgresql://127.0.0.1/operational","/tmp/synthetic",""],
  ["postgresql://127.0.0.1/bookey_s01_abcd","/tmp/synthetic","1"],
])("requires an isolated mailbox and disposable database", (url,mailbox,vercel)=>{
  vi.stubEnv("BOOKEY_BOOKING_DATABASE_URL",url);vi.stubEnv("BOOKEY_MOCK_MAILBOX",mailbox);vi.stubEnv("VERCEL",vercel);
  expect(()=>provider()).toThrow("verification_unavailable");
});
