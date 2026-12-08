# Product specification

Bookey by FOUXER helps Sri Lankan players choose a gaming station or futsal court and reserve a specific time. S-01 delivers a fictional five-city directory, two activity filters, venue details with sample LKR/hour rates, light and dark themes, and a database foundation. The discovery demo accepts no reservations or payments. The [Owner directive](OWNER_DIRECTIVE.md) governs the product contract.

| Participant | Intended workflow |
| --- | --- |
| Guest | Browse published approved venues and, in the planned booking flow, reserve without an account. |
| Customer | Book as a guest with a name, +94 phone and optional email. Use the QR ticket and manage link. An optional email/password account adds history. |
| Business Staff | Work within assigned venues, update permitted hours, operate the calendar, register walk-ins and check tickets. |
| Business Owner | Configure resources, hours, prices, staff, policies and statements for their business. |
| FOUXER Super Admin | Verify, approve or suspend businesses, resolve disputes, audit transactions and invoice commission. |

### Booking and money lifecycle

The booking API reserves all consecutive selected slots until ten minutes after creation or the slot start, whichever comes first. The guest can confirm, cancel or move with an opaque manage credential. It can confirm, expire or cancel. Confirmation requires the complete allocation and the correct payment state. Manual approval, if configured, must preserve the disclosed hold and refund rules. Later visits progress to checked in, fulfilled or no-show. Venue cancellations and failed moves have explicit recovery paths.

S-05 starts with deterministic Mock and PayHere sandbox. The default proposal is a separately disclosed LKR 50 customer service fee online and the venue balance on arrival. Approved businesses may collect a deposit or the full venue price online. The server snapshots all amounts in minor units, including commission, before checkout. Proposed commission is 5% of fulfilled venue value after venue discounts/refunds, excluding the service fee. Round once per booking and cap cumulative reversals at the original charge.

A payment attempt progresses through pending to verified success or failure. Validate the server notification signature, merchant/order identity, amount, currency and provider status. Store a unique provider event identity and post ledger entries atomically. Duplicate notifications return the existing outcome. If money arrives after expiry, preserve the released inventory and route the amount to reconciliation/refund. A redirect can show pending status. Refunds and reversals create new ledger entries, and monthly statements reconcile paid invoices separately from customer collections.

### FOUXER business operations

The Owner provisions one Super Admin in Supabase. FOUXER issues each business account through the server admin API. Planned credential delivery is one-time, printable and shareable, with a forced password change and seven-day unused-password expiry. Business status transitions require a reason and audit record. Only active businesses may accept new bookings. Suspension or revocation must close membership and database access even for existing sessions, hide listings and apply the Auth ban. Existing future bookings stay valid unless an admin explicitly cancels and notifies customers. Reinstate reverses the restrictions.

Monthly invoices derive commission from the ledger. The admin manually records payments and references. The default grace is seven days. Automatic suspension starts off. These are future business and finance work orders.

### Local operation and consent

Use UTC for instants, Asia/Colombo for display, +94 for normalized Sri Lankan telephone numbers and English at pilot. Plan Sinhala/Tamil catalogs, accessible labels and low-bandwidth use at 360px. Minimise personal data, verify export/deletion requests and de-identify retained accounting records under the approved policy. V1 has no SMS OTP. The notification adapter stays off until a provider is approved and configured. Turnstile stays off until server-side verification keys exist. The Colombo pilot needs consenting partners. Commercial terms, cancellation policy, retention and published legal text remain with the Owner. [Product brief](../ops/PROJECT_BRIEF.md) · [Owner decisions](../ops/owner/OWNER_DECISIONS.md)
