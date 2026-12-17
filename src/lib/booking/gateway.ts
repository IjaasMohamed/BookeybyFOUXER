import { Pool } from "pg";

const statements = {
  extra:"select bookey_private.extra($1) as result",
  questions:"select bookey_private.questions($1) as result",
  discovery:"select bookey_private.discover($1) as result",
  guestFile:"select bookey_private.guest_file($1,$2,$3,$4,$5) as result",
  notices:"select bookey_private.notices() as result",
  confirmTerms:"select bookey_private.confirm_terms($1,$2,$3,$4) as result",
  editorial:"select bookey_private.editorial($1) as result",
  galleryFile:"select bookey_private.gallery_file($1,$2) as result",
  sportInsight:"select bookey_private.sport_insight($1) as result",
  reviews:"select bookey_private.public_reviews($1) as result",
  indexUnits:"select bookey_private.index_units($1) as result",
  venueProfile:"select public.bookey_resource_profile($1) as result",
  configuredAvailability:"select bookey_private.configured_availability($1,$2,$3,$4,$5::jsonb) as result",
  configuredHold:"select bookey_private.session_hold($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12) as result",
  configuredGuestHold:"select bookey_private.detailed_hold($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14) as result",
  configuredManage:"select bookey_private.manage_booking($1,$2,$3,$4,$5,$6,$7,$8) as result",
  moveQuote:"select bookey_private.move_quote($1,$2,$3,$4) as result",
  moveOptions:"select bookey_private.move_options($1,$2,$3) as result",

  closures: "select public.bookey_closures($1,$2) as result",
  ticket: "select bookey_private.agreed_ticket($1,$2) as result",
  issueCode: "select bookey_private.issue_code($1,$2,$3,$4,$5) as result",
  guestHold: "select bookey_private.guest_hold($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as result",
  search: "select bookey_private.search_units($1,$2) as result",
  limit: "select bookey_private.consume_limit($1,$2) as result",
  hold: "select bookey_private.customer_hold($1,$2,$3,$4,$5,$6,$7,$8) as result",
  manage: "select bookey_private.manage_booking($1,$2,$3,$4,$5,$6,$7) as result",
  availability: "select coalesce(jsonb_agg(s order by s.slot_start),'[]'::jsonb) as result from public.bookey_occupancy($1,$2) s",
} as const;

let pool: Pool | undefined;

// Each database operation commits independently. Rejected claims still consume their rate budget.
export async function bookingQuery<T>(name: keyof typeof statements, args: unknown[]): Promise<T> {
  const connectionString = process.env.BOOKEY_BOOKING_DATABASE_URL;
  if (!connectionString) throw new Error("Booking database unavailable");
  if (!pool) {
    pool = new Pool({ connectionString, max: 8, connectionTimeoutMillis: 4000,
      idleTimeoutMillis: 10000, statement_timeout: 8000, application_name: "bookey-booking" });
    pool.on("error", () => console.warn("Booking database lost an idle connection"));
  }
  const client = await pool.connect();
  let discard = false;
  try {
    await client.query("begin");
    await client.query("set local role bookey_gateway");
    const result = await client.query<{ result: T }>(statements[name], args);
    await client.query("commit");
    return result.rows[0].result;
  } catch (error) {
    try { await client.query("rollback"); } catch { discard = true; }
    throw error;
  } finally {
    client.release(discard);
  }
}
