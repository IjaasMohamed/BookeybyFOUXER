# Bookey v2 · Phase 0 audit, 8 December 2026

Audited main `2dc5e14478e90ef26e8afc82aed7e51c85f3a9a7`. PR #10 merged. There were zero open PRs at the start of the audit. [Merge CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48058397883). The existing [preview](https://bookey-4y3j7etz1-ijaas-projects.vercel.app) serves PR head `4950f16`. Authenticated deployment fetch returned HTTP 200 on /, /business/login and /admin. The home response contains “DEMO · Fictional venues” and sample prices. This inspection covered served markup. Interactive preview login, fresh 360px visual inspection and 4K verification were NOT RUN in this audit. The last listed production deployment corresponds to earlier main `380a823`.

The existing hosted database contains 18 application tables with RLS, 12 recorded migrations and two private buckets. The hosted exclusion constraints cover both the reservation interval and buffered interval. The scheduled expiry probe passed. Owner dashboard evidence confirms that the Custom Access Token hook is enabled for public.bookey_access_token_hook. Real token issuance and refresh, hosted role-specific uploads/downloads and private Realtime delivery remain NOT RUN. See [S-03 evidence](../reports/S-03.report.md). Delivered foundations include pinned Next.js and TypeScript, design tokens, original artwork, two themes, a manifest, CI and synthetic fixtures.

DONE means the named scope has evidence. PARTIAL names what works and what is still required. MISSING means no implementation of that capability was identified on the audited main. An unverified operational control is not credited as implemented.

## Customer portal

| Section | State | Existing implementation and remaining acceptance |
| --- | --- | --- |
| 5.1 Search home | PARTIAL | Public demo directory, city text and two activity filters. Build real destination/near-me/map, date, start, duration, sport/players/teams/unit count, recent searches, destinations, sport tiles and deals. |
| 5.2 Results | PARTIAL | Expandable demo cards show city, resource and sample hourly LKR. Build list/grid/map, gallery carousel, distance, verified rating/count/label, facilities, cancellation, availability counts, instant confirmation, favourites and owner-closed state. Implement price/sport/rating/facility/distance/cancellation/payment/time/open filters and all five sorts. Derive scarcity and commercial labels from data. |
| 5.3 Venue details | PARTIAL | Directory disclosure shows sample unit and price. Dedicated gallery, sticky overview/prices/facilities/rules/reviews/location navigation, selectable unit times, quote breakdown, policy, map, five review categories, Q&A and similar venues are missing. |
| 5.4 AI Insight | MISSING | Venue/sport summaries need authorized aggregates from reviews, bookings and occupancy, sample size/date basis, sparse-data fallback, server-only inference, caching and cost limits. |
| 5.5 Booking | PARTIAL | Server holds, server-priced quotes, expiry, conflict handling and private management credentials exist. Complete slot → details → checkout → ticket UI, live countdown, guest OTP or sign-in, players/requests/add-ons, base/tax/service fee disclosure, LKR sandbox adapter and idempotent verified webhooks/refunds. Implement pay-at-venue and bank-transfer receipt workflows, PIN/QR, calendar, directions, share and email/SMS/WhatsApp confirmations. |
| 5.6 Manage | PARTIAL | Booking management operations exist server-side. Customer view/change/cancel/rebook UI, policy refund settlement and downloadable receipt remain. |
| 5.7 Profile and League | MISSING | Personal/security/session/privacy settings, upcoming/past/cancelled history, favourites, reviews, notifications and English/Sinhala/Tamil choice. Five configurable Bronze–Diamond tiers, completed-booking-only accrual with reversal/anti-abuse, progress, badge, perks and reduced-motion level-up remain. |
| 5.8 Reviews | MISSING | Completed-booking eligibility, category scoring, replies and moderation. |
| 5.9 Sport motion | PARTIAL | Motion library, press feedback and reduced-motion foundation exist. Implement accessible sport-specific effects for futsal, cue sports, swimming, gaming and racquet sports, lazy-loaded and measured during checkout. |
| 5.10 Extras | PARTIAL | Support WhatsApp, prerendered home, keyboard and axe foundations exist. Waitlist, recurring reservations, group invites/split payments, promotions/vouchers, booking WhatsApp share, structured data/SSR venue pages and complete WCAG 2.2 AA acceptance remain. |

Public code anchors: [directory](../../src/components/venue-directory.tsx), [fixture adapter](../../src/lib/directory.ts), [booking API](../../src/app/api/bookings/route.ts), [availability](../../src/app/api/availability/route.ts), [manifest](../../src/app/manifest.ts).

## Business portal

| Section | State | Existing implementation and remaining acceptance |
| --- | --- | --- |
| 6.1 Access | PARTIAL | Issuance, first change, owner/staff roles, scoped membership, suspension/lock screen and contact support exist. Verify hosted sessions and customers’ real search after suspension. Add Manager and optional 2FA. |
| 6.2 Configuration | PARTIAL | Venue, city, rules, private media, listed units, capacity, hours, slot limits, buffers, hourly/date pricing, blackouts and closures exist. Extend service catalogue across all ten launch activities, structured facilities/address/pin, policies, add-ons, per-player pricing and promotions. Confirm deposit controls end to end. |
| 6.3 Big Calendar | PARTIAL | Day/week/list, walk-ins, closures, moves, check-in, notes, no-show, conflict handling and polling exist. Month occupancy/count/revenue/closure cards, grouped unit timelines and all seven states, live hosted Realtime, click/drag creation and complete customer/channel/payment/add-on/history drawer with settlement, messaging and receipt actions remain. |
| 6.4 Closed Today | PARTIAL | Closures and bulk time blocking exist. Add confirmed all-day/from-time action, reason, affected-booking list, notify/refund/reschedule, public closed state and one-click reopen without removing independent closures. |
| 6.5 Analytics | MISSING | Revenue, occupancy heatmap, sport mix, new/returning customers, cancellations/no-shows, channel split, top customers, comparison, CSV/PDF and data-grounded insight. |
| 6.6 Finance | PARTIAL | Billing terms and past-due status/banner exist. Earnings, subscription invoicing, due dates, reminders, payout and commission statements remain. |
| 6.7 Operations | PARTIAL | Staff/venue assignment, settings and booking alerts exist. CRM-lite, review replies, searchable notification centre and complete staff/settings flows remain. |
| 6.8 Design | PARTIAL | Original navy/ivory/gold identity, light/dark, reduced motion, accessible tests and mobile screenshots exist. Measure today/walk-in/close within 2–3 actions, status semantics, touch targets, truthful save/sync cues, 150–300 ms motion, desktop/tablet/4K and calm treatment of the requested visual effects. |

Code anchors: [workspace](../../src/components/portal/workspace.tsx), [settings](../../src/components/portal/venues.tsx), [calendar](../../src/components/portal/calendar.tsx).

## FOUXER portal

| Section 7 item | State | Existing implementation and remaining acceptance |
| --- | --- | --- |
| Lifecycle | PARTIAL | Registration, private documents, credential issue/reissue, business status and commercial terms exist. Complete plan assignment, subscriptions and editable end-to-end service-charge/commission setup. |
| Billing | PARTIAL | Manual suspension/revocation/reinstatement and audit exist. Monthly invoices, due dates, reminders/grace, manual/gateway payment recording, automatic suspension and overrides remain. |
| Monitoring | PARTIAL | Reservation oversight, disputes and lifecycle audit exist. Global/business KPIs, GMV/MRR/churn/collection, map, uptime/errors, failed payments and support queue remain. |
| Governance | PARTIAL | Singleton administrator and audit foundation exist. Add Finance/Support roles, logged read-only impersonation, review/listing moderation, homepage/destination CMS, League/promotions, flags, announcements, comprehensive audit/export. |
| FOUXER contacts | PARTIAL | Central config and shared footer contain +94 78 148 9659, WhatsApp, ijaasfouzer@gmail.com and https://fouzer.vercel.app/. Contact and locked-account paths exist. Confirm complete dedicated Help and suspension journeys at both widths. |

Code anchors: [admin](../../src/components/portal/admin.tsx), [oversight](../../src/components/portal/oversight.tsx), [company details](../../src/config/company.ts).

## Engineering

| Section 8 item | State | Existing implementation and remaining acceptance |
| --- | --- | --- |
| Core entities | PARTIAL | Businesses, members, venues, units, opening hours, pricing, reservations, fees, arrivals and audit exist. Service catalogue, booking items, payment/refund ledger, reviews, customer profiles, League, promotions, notifications, subscriptions/invoices remain. |
| Single-resource overlap, expiry and timezone | DONE for current write paths | Transactional functions, half-open PostgreSQL timestamptz ranges, GiST overlap rejection and buffers, concurrent one-winner CI, actual hosted scheduled expiry, Colombo input/display. Re-prove when introducing grouped items, recurrence and new states. |
| Status machine | PARTIAL | Inventory state has held/confirmed/walk_in/closure/expired/cancelled. A separate desk status includes pending/approved/declined/checked_in/no_show. Specify payment pending, completion, refund and canonical transition ownership. |
| RLS, isolation, privileged access and secrets | PARTIAL | All 18 hosted app tables have RLS, with role-matrix CI, private storage and server-side privileged paths. Hook enabled. Verify real two-tenant Auth/Storage/Broadcast, customer self-access, role claims, admin scopes and runtime secret placement. |
| Delivery/data hygiene | PARTIAL | Versioned migrations, demo seed, input validation, booking limits/idempotent operations and sensitive-operation audit exist. Verify generated DB types/drift, retention/soft deletes, coverage of limits and sensitive actions, idempotent payment events. |
| Observability | MISSING as an operational capability | CI and hosted cron history exist. Error tracking, structured redacted app telemetry, uptime alerts, backup retention and a timed restore drill are unverified. |
| Compliance and payment data | MISSING as a release deliverable | Policy, versioned consent, minimisation/retention, export/delete, terms and cookie notice require delivery and Owner/legal review. Require hosted payment collection and verify PAN/CVV exclusion from all Bookey requests, logs and storage before payment launch. |

Engineering anchors: [migrations](../../supabase/migrations), [policy and race tests](../../tests/db), [hosted smoke](../../scripts/hosted-smoke.mjs), [CI](../../.github/workflows).

## Risks and delivery order

1. Launch blocker: hosted synthetic Auth sessions, real Storage and private Broadcast remain unverified. Reuse the existing project and fixture identifiers. A timeout cannot establish tenant denial.
2. Inventory: the live schema restricts venue kind to gaming/futsal and resource kind to court/console/pc/room. Preserve existing data and both active overlap constraints while adding sport identity. Define multi-unit atomicity before group, split or recurring checkout.
3. Money and entitlement: calculate fees/taxes server-side, separate subscription revenue from customer service charges, and define refund/commission entries and retry semantics before connecting payment. Amounts await Owner decisions near sandbox integration.
4. Performance: historical CI covers the landing page. Measure the results, timetable and checkout independently at 360px and desktop. Test keyboard, reduced motion, bandwidth, 4K overflow and layout shift.
5. Resilience: add a restore rehearsal before the first paying venue. Preserve booking and ledger audit history through account erasure and reversals.

**Roadmap order.** Reuse M0/M1. Close hosted identity/isolation evidence alongside the first independent M1→M2 slice (business assigns sport → guest finds eligible unit). Next M2 slots → guest OTP/hold → sandbox quote/payment/ticket/manage. Deliver M3 month/day/resource timetable, drawer and Closed Today. M4 subscription billing, governance and monitoring, then M5 verified profiles/reviews/League. M6 data-grounded summaries, analytics, sport motion and notifications. Schedule waitlist, recurrence, groups/splits and vouchers behind inventory/payment contracts. Apply M7 performance, accessibility, PWA, SEO, locales and observability at each slice and rehearse at full scale. M8 restore/legal/pilot/onboarding and explicit production approval. Sandbox integration starts with the then-current official PayHere documentation. No Owner decision is needed for the first work order.
