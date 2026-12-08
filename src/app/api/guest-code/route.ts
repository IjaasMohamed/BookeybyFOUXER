import {issue} from "@/lib/guest/verification";
import {BookingError} from "@/lib/booking/security";
import {ZodError} from "zod";
export async function POST(request:Request) {
  try { return await issue(request); } catch(e) {
    const status=e instanceof BookingError?e.status:e instanceof ZodError || e instanceof SyntaxError?400:503;
    return Response.json({error:e instanceof BookingError?e.message:status===400?"invalid_contact":"verification_unavailable"},
      {status,headers:{"Cache-Control":"no-store",...(e instanceof BookingError && e.retryAfter?{"Retry-After":String(e.retryAfter)}:{})}});
  }
}
