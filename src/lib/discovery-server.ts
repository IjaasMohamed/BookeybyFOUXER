import "server-only";
import { authClient } from "./portal/server";
import { bookingQuery } from "./booking/gateway";
import type { SearchTerms, Unit } from "./discovery";

export async function publicSearch({ destination, sport }: SearchTerms): Promise<Unit[]> {
  if (process.env.BOOKEY_BOOKING_DATABASE_URL) {
    return bookingQuery<Unit[]>("search", [destination, sport]);
  }
  const { data, error } = await authClient().rpc("bookey_search_units", { destination, sport })
    .abortSignal(AbortSignal.timeout(8000));
  if (error || !Array.isArray(data)) throw new Error("Inventory unavailable");
  return data;
}
