# Operational calendar contract

The authenticated business workspace places the selected venue's calendar before its configuration. Today opens the Colombo civil day; Month, Day, Week and List remain explicit controls. Month date cards open the same venue/date in a resource-aligned timetable. All seven display labels have text as well as colour. Time tracks scroll internally on small screens, support keyboard selection, and retain an accessible reservation/history list.

The delivered refresh mechanism is an authenticated four-second poll, including the open drawer. Supabase Realtime subscription/reconnect behavior and cross-tenant delivery verification remain tracked under WO10-C.

## Server projections and authorization

| Interface | Authorization and output |
| --- | --- |
| `calendar(venue,day,1 or 7,cursor)` | Active owner or assigned staff. Scoped reservation rows, first-day open/free/closed ranges, figures and arrival cursor. Expired holds are projected as expired without consuming a verification guess. |
| `calendar_month(venue,month)` | Same tenant/venue scope. All civil days, exact recorded-money totals and distinct confirmed/walk-in booking count. |
| `booking_detail(venue,booking)` | Current membership and assignment; mismatched/foreign references fail. Restricted staff receive no customer details, transaction references, completion actor or scheduling actions. |
| Desk/payment actions | Reauthorize in the transaction. Scheduling requires owner or scheduling assignment; money recording remains owner-only under WO03 mode rules. A drawer refresh never substitutes for authorization. |

No booking reference, QR or URL establishes portal access. Neither guest hashes nor missing profile data are converted into personal information. WO05A persists owner-supplied names/contacts, players, requests, channel and authenticated creator in a private booking-details record. The drawer exposes those fields only to current scheduling actors and labels the contact unverified. Older/guest records without durable details, add-ons and League remain unavailable. Phone-hash presence supports only “Guest; verification not recorded”; durable verified guest details remain WO10-A. Historical channel is shown only from stored provenance. See [owner operations](OWNER_OPERATIONS.md).

## Figures

- The day booking count and occupancy numerator use confirmed/walk-in reservations, including check-in/completed/no-show attendance because their inventory remains reserved. Day count means intersecting the half-open Colombo day. Month count uses distinct IDs across its days. Holds, cancelled and expired rows are shown separately.
- Booked minutes use the reservation span clipped to each day, without buffer. Full booked value (venue plus fee) is attributed once to its Colombo start date, and only while the reservation remains confirmed/walk-in.
- Capacity is the union of currently configured opening ranges for **listed resources** in the selected venue. Overlapping hours count once. Unlisted resources still appear, as Closed with zero capacity. This is a view against current configuration, not a reconstruction of historical utilization.
- Recorded closures and manual blocks do not reduce that denominator. Closed minutes union outside-opening-hours/unlisted time, recorded blackout closures and active venue-wide owner closures per resource; manual blocks are reported separately. Month cards expose partial/full recorded closures and closed-resource counts even when configured capacity is nonzero. Existing bookings remain visible over closed hours. Booked minutes outside configured open hours are explicitly reported; zero capacity has no ratio, and ratios above 100% are not clamped.
- Available intervals subtract all active inventory and its booking buffers from valid opening hours. Expired holds do not suppress availability. A manual closure payload is Blocked; a blackout closure is Closed. Legacy closure reservations keep their conflict rules. WO05A owner closure groups are separate RLS records that can coexist with preserved bookings, cover future-added resources and invalidate overlapping held claims. Available intervals subtract those active groups as well; exact targeted reopen never revives cancelled holds.
- Collections/refunds use the ledger's immutable `recorded_at` Colombo date, including entries for bookings on another date or now cancelled. Gross collected, refunded and net recorded are distinct from booked value. Aggregate minor-unit values cross the JSON boundary as decimal strings to preserve integer precision.
- Totals do not move money, claim provider settlement, award attendance credit or infer customer notification.

### Two-date hand reconciliation

The synthetic fixture contains three resources: two listed courts open 08:00–22:00 on Monday and 08:00–20:00 on Tuesday, plus an unlisted closed court. Monday includes two adjacent one-hour bookings and a 23:00–01:00 cross-midnight booking. Tuesday includes the latter's last hour and a two-hour no-show reservation. A live hold and expired hold are excluded from booked occupancy.

| Figure | 7 January 2030 | 8 January 2030 |
| --- | --- | --- |
| Intersecting bookings | 3 | 2 |
| Open resource-minutes | 2 × 14 × 60 = 1,680 | 2 × 12 × 60 = 1,440 |
| Booked minutes | 60 + 60 + 60 = 180 | 60 + 120 = 180 |
| Occupancy | 180 / 1,680 = 10.71% | 180 / 1,440 = 12.5% |
| Outside-open booked minutes | 60 | 60 |
| Booked value, LKR minor units | 105,000 + 205,000 + 305,000 = 615,000 | 405,000 |
| Recorded collections | 10,000 partial + 20,000 later-cancelled = 30,000 | 0 |
| Recorded refunds | 0 | 20,000 |
| Net recorded | 30,000 | −20,000 |
| Closed minutes | 3 × 1,440 − 1,680 = 2,640 | 3 × 1,440 − 1,440 + 120 blackout = 3,000 |
| Blocked minutes | 60 | 0 |

The month has **four distinct bookings**, booked value 1,020,000 minor units and net recorded 10,000 minor units. The cross-midnight ID contributes to both day counts but once to the month count and Monday value. The fixture deliberately retains a booking outside subsequently configured hours so the discrepancy stays visible.

## Completion and history

`desk_status=completed` requires both `completed_at` and `completed_by`; incomplete field combinations are rejected even when status is null. Completion is available to scheduling actors only from recorded check-in, at or after the booked start. It is idempotent across the same request and later completion requests. It preserves the reservation state/span, price and ledger. Explicit RPC guards and a database trigger prevent a completed visit being moved, cancelled, checked in again or marked no-show. Notes and legitimate payment records remain possible.

New reservation changes append actor/time/event and inventory/attendance/range snapshots to an RLS-protected private history table. Tenant roles have no direct table grant, and records cannot be updated or deleted. Existing bookings are not assigned invented creation dates or fabricated earlier history. Completion does not create League credit. Message and receipt delivery are labeled **not configured**, with no “sent” success state.

## Validation

Real PostgreSQL tests cover two tenants, restricted staff, invalid completion combinations, concurrent retries, preserved money/inventory, immutable history, midnight quote coverage, zero capacity and two-date reconciliation. Production HTTP tests verify the same authorization and transitions through cookies/routes. Browser tests use synthetic fixtures and MockAuth at 360px and 1440px, reduced motion, axe, keyboard month/day/drawer navigation, refresh and focus return. WO04 execution and evidence remain in its [accepted report](../ops/reports/V2-WO-04.report.md). Owner creation/closure, lock races, retry recovery and both-theme browser acceptance are tracked separately in the [WO05A report](../ops/reports/V2-WO-05A.report.md).
