import type {SupabaseClient} from "@supabase/supabase-js";

// A provider error is a durable retry, including a missing Auth configuration.
export async function synchronizeAccess(client: () => SupabaseClient, uid: string, duration: string) {
  try {
    const {error} = await client().auth.admin.updateUserById(uid, {ban_duration: duration});
    return !error;
  } catch {
    return false;
  }
}
