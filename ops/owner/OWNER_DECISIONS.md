# Owner decisions

## Current controlling directions · 11 December 2026

The [Owner v2 directive](V2_MASTER_DIRECTIVE.md), its [delivery instructions](../sprints/V2-WO-03.md#delivery-sequence-after-acceptance), and the Owner's current repair/rehearsal request supersede conflicting bootstrap proposals below. The table is historical; an old proposed default is not an approval.

- Implement pay-at-venue; payment gateway integration is deferred. The revenue model is configurable monthly business subscriptions plus a transparent configurable customer service fee. No live fee, subscription price, commission, deposit collection or tax is approved by synthetic fixture values.
- Keep the ten-minute server hold and guest booking. Require a deliberate available time, preserve booking recovery and use neutral email instructions. CI uses fixtures and sends no real mail.
- Use the current original navy/ivory/gold Bookey identity and light/dark themes. English remains usable with Sinhala/Tamil-ready catalogs and fonts; translation completion and review remain part of the product scope.
- The Tech Lead continues development, code/test publication and verified merges under the delivery protocol. Actual protected hosted owner onboarding, received guest email code, booking/QR check-in and venue isolation are required before ready-to-sell status. This does not approve live-data changes, spend or public customer launch based on fixture results.
- Final legal wording, real commercial values, paid provider activation, real partner publication and public launch still require the specific decision at their named gate. Repository screenshot publication remains a separate pending question; code/test publication approval does not resolve it.

## Historical bootstrap proposals

Reply **GO** to accept the recommended column as a package, or edit a row and say which row changed. GO approves the commercial design for implementation and the recommended approval process. The final legal texts, live merchant activation, any new spend and the release of the deployed product each require the explicit approvals stated below.

The 24-hour window starts when this document is first delivered to the Owner and uses Asia/Colombo time. Only rows marked **24 h** take effect on silence. **Explicit** rows stay pending. Engineering may exercise all proposed values in synthetic tests and PayHere sandbox while they are pending. All rows are proposed at bootstrap.

| ID | Owner decision | Recommended default | Approval |
| --- | --- | --- | --- |
| O-01 | Collection model | Customer pays the service fee online and the balance at the venue. Permit an approved business to opt into a configured deposit or full online collection. Invoice commission monthly. Start in Mock/sandbox. | Explicit for money model and real collections. |
| O-02 | Customer service fee | LKR 50 per booking (5,000 minor units), charged once across all selected slots. Show it separately before payment. | Explicit. |
| O-03 | Business commission | 5% of the fulfilled venue amount after venue discounts and refunds, excluding the customer service fee. Round once per booking to the nearest minor unit, half up. Reverse proportionately on refunds with a cumulative cap at the original commission. Show all adjustments on the monthly invoice. | Explicit. |
| O-04 | Hold duration | Ten minutes from the server-created hold. Show the exact expiry. A retry keeps the original expiry. | 24 h. |
| O-05 | Cancellation, rescheduling and no-show | Free customer cancellation or reschedule at least 12 hours before the start. The service fee is non-refundable on customer cancellation. Inside 12 hours or on no-show, keep the prepaid deposit up to the venue price and refund any prepaid amount above the disclosed late fee. Default late fee equals the configured deposit (zero for pay-at-venue unless explicitly disclosed and collected). A venue cancellation or failed booking returns all money collected. Never auto-debit a balance. | Explicit for financial terms and public wording. |
| O-06 | Launch languages | English first. Use translation keys and Sinhala/Tamil-capable fonts throughout. Add translated catalogs in a later release. | 24 h. |
| O-07 | Pilot city and venues | Colombo. Invite one gaming centre and one futsal venue with Owner-confirmed participation. Use fictional venues for all public-repo fixtures and demos. | 24 h for pilot plan. Publishing a real partner requires their agreement. |
| O-08 | Brand | Use “Bookey by FOUXER”, a clean wordmark and a dark navy background with teal and lime accents. Keep a light mode and use measured accessible text contrasts. | 24 h. |
| O-09 | Legal texts and retention | Prepare English privacy, booking, cancellation and merchant terms. Cover consent, fee disclosure, retention, export/deletion, disputes and a verified contact. Owner reviews exact published versions with legal advice where needed. | Explicit for final texts. |
| O-10 | Notifications and identity | Supabase Auth email for pilot sign-in, transactional email plus in-app reminders behind adapters. Prototype phone OTP with a test transport. Select the live SMS or email sender and approve any charge before enabling it. | 24 h for architecture. Explicit for paid provider use. |
| O-11 | Domain | Use the agreed stable staging URL for QA. Prefer a subdomain on an existing FOUXER-owned domain after ownership is confirmed. No purchase or DNS switch at bootstrap. | 24 h for preference. Explicit before purchase or live cutover. |
| O-12 | Paid services | Zero new spend. Use available free services within their terms. Before any paid hosting, SMS, map, email or provider upgrade, specify price, ceiling and reason for approval. | Explicit for any spend. |
| O-13 | Live merchant and go-live | Keep real collection disabled until the Owner approves the live PayHere merchant and the S-07 checklist on the deployed app. Release to the agreed pilot only after the final yes. | Explicit. Silence or bootstrap GO never releases production. |

## Approval record

Opened 7 December 2026. The Tech Lead records the Owner's actual response, delivery time and the resulting status per row here. Continue S-01 without requesting credentials or waiting for a commercial decision.
