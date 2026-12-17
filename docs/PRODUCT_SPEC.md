# Product specification

## Current authority

The [Owner's v2 master directive](../ops/owner/V2_MASTER_DIRECTIVE.md) supersedes conflicting v1 proposals while preserving working code. Later [WO03 payment instructions](../ops/sprints/V2-WO-03.md) defer gateway integration. The [delivery map](../ops/owner/V2_DELIVERY_MAP.md), current work orders and [verified progress](PROGRESS.md) distinguish accepted implementation from queued requirements. This document does not choose production prices or authorize hosted activation.

Bookey by FOUXER is a sport and gaming venue booking platform for Sri Lanka, with a public customer portal, isolated business workspaces and a FOUXER administration portal. Its catalogue covers Futsal, Snooker, 8-Ball, Swimming Pool, indoor games, indoor tennis, indoor badminton, indoor table tennis, PS5 gaming and gaming PCs. The model must remain extensible.

The primary revenue model is **business subscriptions plus a configurable customer service fee**, both controlled by FOUXER. Commission is optional/configurable where approved; it is not a fixed default or the sole basis for invoices. Monthly invoicing and offline settlement use configured prices. Finance role governance remains pending.

## Participants and delivered boundaries

| Participant | Product workflow and current boundary |
| --- | --- |
| Guest | Book without creating an account. Search, a verified hold, private ticket and capability-authorized management exist in code; complete booking details/discovery and real delivery integration remain tracked work. |
| Registered customer | [Optional verified account](CUSTOMER_ACCOUNT.md), explicit ticket claims, private history and receipts, rebooking, favourites, language preference and sessions. [Reviews, venue replies and synthetic League](REVIEWS_LEAGUE.md) use claimed visits. Delivery, translation and privacy processing remain queued. |
| Business staff | Current assignment-based calendar access, permitted scheduling, check-in/completion and private-detail boundaries are enforced. Expanded Manager/Finance/Support role governance is queued. |
| Business owner | Operates the calendar, scoped booking drawer and offline payment records. WO05A adds supplied-detail booking creation and Closed Today/reopen; its review/evidence status is recorded in the report. Full profile/gallery, ten-sport configuration, player rates and add-ons are WO05B. |
| FOUXER admin | Issued-account and business lifecycle foundations exist. Subscription invoices, monitoring, moderation and broader governance are scheduled slices, not completed finance operations. |

WO03 tickets/pay-at-venue and WO04 month/day/calendar completion were accepted. WO05A's owner operations passed synthetic CI at its recorded application revision, and all 32 original captures were independently inspected. The closeout adds missing provider-route boundary coverage and a text-only capture index under the recorded storage exception; its combined-source CI remains a separate acceptance gate. Screenshot payload publication is deferred. The static S-01 directory is a retained demonstration, not the current completeness boundary. Fictional venues, prices and test captures are never represented as real listings.

## Booking and money

The booking engine reserves exclusive resource time with database exclusion constraints, transactional claims and expiring ten-minute holds. Booking changes require the current scoped authorization or private manage capability. The QR contains a booking reference only. Inventory, attendance and recorded money remain separate: check-in does not collect payment, elapsed time does not complete attendance, and only eligible, claimed completions in an enabled test programme can earn synthetic League credit.

The current payment model is **pay at venue**. Due now is zero; the quoted venue amount and disclosed service fee are due at the venue. Non-demo confirmation and offline collection require trusted, default-off business enablement. Prices, policy cutoffs and financial totals come from the server/database; browser-authored totals are not accepted. Existing recorded obligations remain manageable when new collection is disabled.

Manual collection/refund entries record money already received or returned outside Bookey. They are append-only and retry-safe; they do not send money, establish provider settlement or mark a synthetic gateway response as paid. Cancellation and price-changing moves preserve recorded cash and show any bounded refund obligation. Live cancellation/tax terms require their approved configuration; test values are not production terms. See [pay-at-venue](PAY_AT_VENUE.md) and [owner operations](OWNER_OPERATIONS.md).

A future gateway needs a separately reviewed adapter, current provider documentation, sandbox proof, verified callbacks, idempotent event handling and reconciliation/refund behavior. Gateway collection, online deposits and actual payout/refund execution are deferred. Deposit preferences in configuration do not imply an online charge.

## Current services and remaining product

The calendar provides Month, Day, Week and List, resource timetables, seven explicit display states, scoped details/history and recorded-money/occupancy figures. Its delivered refresh is four-second polling; the public/held booking views refresh every eight seconds. Supabase Realtime/reconnect and cross-tenant delivery proof remain queued. See [calendar contract](CALENDAR.md).

Business account issuance, forced password change, expiry and suspension foundations are implemented with synthetic Auth/Storage verification. Hosted issuance/refresh, tenant/channel isolation and storage proof remain separate. FOUXER can record offline subscription payments and reversals. Scheduled overdue enforcement is opt-in for DEMO businesses. [Finance contract](SUBSCRIPTION_BILLING.md)

[Analytics, exports and deterministic insights](ANALYTICS.md) use authorized aggregates. [In-app updates, booking support and audited content](NOTIFICATIONS.md) use synthetic providers and a private publication rehearsal. Promotions, recurring/group bookings, richer discovery, PWA and localisation follow the delivery map. League tiers are Bronze, Silver, Gold, Platinum and Diamond; real points and perks remain disabled. AI must disclose a real data basis and remain unavailable when evidence is insufficient.

Guest delivery uses MockMailbox for disposable local synthetic fixtures. An optional single-recipient protected-Preview transport is present but disabled/unconfigured; Production, mixed and incomplete settings fail closed. Its tests intercept external requests. Real received-inbox proof, provider authorization/revocation and hosted rehearsal remain outstanding. No notification is described as sent merely because a fixture or provider acceptance succeeded.

[Sport cues and operational feedback](MOTION.md) accompany public discovery, venue detail, drawer entry, arrivals, exact booking counts and a newly earned fictional tier. Static content retains the same choices, status and totals.

[WO-09A requirement trace](LOCALIZATION.md) covers language settings, installation, offline limits and public listing metadata. English is the reference. Sinhala and Tamil drafts still require human review.

## Local operation, safety and consent

Store instants in UTC and display Asia/Colombo time; canonical Sri Lankan phone input uses +94. Design from 360px upward, with accessible labels, keyboard/touch operation, reduced motion and measured mobile performance. English is implemented; Sinhala/Tamil and the complete PWA/offline contract remain scheduled.

Real venue content, photos, commercial/cancellation terms, legal text, retention and pilot consent must come from approved sources. Keep secrets, customer contacts and private registration documents out of this public repository and evidence. Hosted activation, provider spending and customer-facing release retain their explicit authorization gates. A generated preview or green synthetic CI does not establish a live service.

## Superseded v1 proposals

The earlier S-01/current-product description, a proposed online LKR 50 customer fee, 5% fulfilled-value commission and commission-only monthly invoices are historical proposals superseded by the v2 subscription/configurable-fee model and later gateway deferral. They are not active production prices, defaults or implementation-completion claims. [Historical owner directive](OWNER_DIRECTIVE.md) remains available for provenance.
