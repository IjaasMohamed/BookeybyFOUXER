# Product specification

Bookey by FOUXER helps Sri Lankan players choose a gaming station or futsal court and reserve a specific time. S-01 delivers a fictional five-city directory, two activity filters, venue details with sample LKR/hour rates, light and dark themes, and a database foundation. The discovery demo accepts no reservations or payments.

| Participant | Intended workflow |
| --- | --- |
| Guest | Browse published approved venues, compare resources and see prices. |
| Customer | Sign in for a hold, pay as configured, receive a QR ticket and manage an eligible cancellation or reschedule. |
| Business Staff | Work within assigned venues, update permitted hours, operate the calendar, register walk-ins and check tickets. |
| Business Owner | Configure resources, hours, prices, staff, policies and statements for their business. |
| FOUXER Super Admin | Verify, approve or suspend businesses, resolve disputes, audit transactions and invoice commission. |

### Booking and money lifecycle

In S-02 a server-created hold will reserve every selected slot for a proposed ten minutes. It can confirm, expire or cancel. Confirmation requires the complete allocation and the correct payment state. Manual approval, if configured, must preserve the disclosed hold and refund rules. Later visits progress to checked in, fulfilled or no-show. Venue cancellations and failed moves have explicit recovery paths.

S-05 starts with deterministic Mock and PayHere sandbox. The default proposal is a separately disclosed LKR 50 customer service fee online and the venue balance on arrival. Approved businesses may collect a deposit or the full venue price online. The server snapshots all amounts in minor units, including commission, before checkout. Proposed commission is 5% of fulfilled venue value after venue discounts/refunds, excluding the service fee. Round once per booking and cap cumulative reversals at the original charge.

A payment attempt progresses through pending to verified success or failure. Validate the server notification signature, merchant/order identity, amount, currency and provider status. Store a unique provider event identity and post ledger entries atomically. Duplicate notifications return the existing outcome. If money arrives after expiry, preserve the released inventory and route the amount to reconciliation/refund. A redirect can show pending status. Refunds and reversals create new ledger entries, and monthly statements reconcile paid invoices separately from customer collections.

### Local operation and consent

Use UTC for instants, Asia/Colombo for display, +94 for normalized Sri Lankan telephone numbers and English at pilot. Plan Sinhala/Tamil catalogs, accessible labels and low-bandwidth use at 360px. Minimise personal data, verify export/deletion requests and de-identify retained accounting records under the approved policy. The Colombo pilot needs consenting partners. Commercial terms, cancellation policy, retention and published legal text remain with the Owner. [Product brief](../ops/PROJECT_BRIEF.md) · [Owner decisions](../ops/owner/OWNER_DECISIONS.md)
