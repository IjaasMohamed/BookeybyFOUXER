import { afterEach, expect, it, vi } from "vitest";
import { bookingQuery } from "@/lib/booking/gateway";

const { query, release } = vi.hoisted(() => ({ query: vi.fn(), release: vi.fn() }));
const { listen } = vi.hoisted(() => ({ listen: vi.fn() }));
vi.mock("pg", () => ({ Pool: class { on = listen; async connect() { return { query, release }; } } }));
afterEach(()=>{vi.unstubAllEnvs();query.mockReset();release.mockReset();});

it("refuses an unconfigured database and commits the restricted-role operation",async()=>{
  vi.stubEnv("BOOKEY_BOOKING_DATABASE_URL","");
  await expect(bookingQuery("limit",[])).rejects.toThrow("unavailable");
  vi.stubEnv("BOOKEY_BOOKING_DATABASE_URL","postgresql://synthetic.invalid/bookey");
  query.mockResolvedValue({rows:[{result:0}]});
  expect(await bookingQuery("limit",["ip","test"])).toBe(0);
  expect(query.mock.calls.map(c=>c[0])).toEqual(["begin","set local role bookey_gateway",
    "select bookey_private.consume_limit($1,$2) as result","commit"]);
  expect(release).toHaveBeenCalledWith(false);
  const log=vi.spyOn(console,"warn").mockImplementation(()=>{});
  try { listen.mock.calls[0][1](); expect(log).toHaveBeenCalledWith("Booking database lost an idle connection"); }
  finally { log.mockRestore(); }
});

it.each([true,false])("rolls back failed transactions and discards unusable connections (%s)",async broken=>{
  vi.stubEnv("BOOKEY_BOOKING_DATABASE_URL","postgresql://synthetic.invalid/bookey");
  query.mockImplementation(async (sql:string)=>{
    if(sql.startsWith("select") || (broken && sql==="rollback")) throw new Error("test failure");
    return {rows:[]};
  });
  await expect(bookingQuery("availability",[])).rejects.toThrow("test failure");
  expect(query).toHaveBeenCalledWith("rollback");expect(release).toHaveBeenCalledWith(broken);
});
