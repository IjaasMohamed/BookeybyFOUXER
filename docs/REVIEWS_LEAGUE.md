# Verified visits · WO-07B

[Scope](../ops/sprints/V2-WO-07B.md) · [Owner contract](../ops/owner/V2_MASTER_DIRECTIVE.md) · [Approved fictional example](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/41#issuecomment-7770210617) · [Reproduction and captures](../ops/evidence/S-06-reviews-league/README.md)

| Requirement | Entry point and authority | Verification |
| --- | --- | --- |
| §5.7 account | Account → Reviews and League. Verified account and current session, explicit ticket claim or opt-in at booking. | [HTTP](../tests/integration/reviews-league-http.test.mjs) and [browser](../tests/integration/reviews-league-browser.test.mjs) |
| §5.8 scores and moderation | Public venue → Verified reviews. FOUXER super admin → Review moderation and League settings. Business → Venue reviews. | [PostgreSQL](../tests/db/reviews-league.test.mjs), HTTP, browser |
| §6.7 customer history | Business → select venue → Customer visits. Check the current venue assignment on every read. | PostgreSQL role matrix, HTTP tenant tampering, browser |
| Award and reversal | [Migration 035](../supabase/migrations/20261216003500_reviews_league.sql) and [synthetic fixture](../tests/db/community-helpers.mjs) | [Actual row sequences](../ops/evidence/S-06-reviews-league/database.txt) |

## Review lifecycle

One review per claimed, confirmed and explicitly completed booking. A guest must claim the ticket first. Elapsed time, a contact match or staff access supplies no authority. Five integers from 1 to 5 cover staff, equipment, cleanliness, value and location. Each approved visit has equal weight. Round each category mean and the mean across all five scores and all eligible visits once to one decimal. The example gives (5 + 4 + 3 + 4 + 5) / 5 = 4.2.

Submission and edits enter pending. An edit clears the current reply. Super admins approve, reject or hide with a private reason. Owners and assigned managers may post or replace one public reply on an approved review. Hiding the review removes the exchange from view. Reapproval restores the current reply. Withdrawal removes public text. Immutable snapshots retain actor, time, reasons and prior versions. Competing commands need the latest revision. Resubmitting the unchanged form after an interrupted response reuses the operation key.

The public view checks current listing and visit eligibility, counts all matching approvals and shows the latest 20 with the alias “Verified player”. No private identity, booking reference or moderation details are projected. React escapes text. Common contact, code and link patterns are rejected. Free text can still disclose private facts, so moderation matters. Reviews allow 600 characters and replies 400.

## Synthetic League

The default is off. Only a disposable fixture inserts the private sandbox gate. FOUXER configures whole points, strictly increasing thresholds starting at zero and descriptions of enabled perks. No commercial entitlement exists. Eligible visits need a verified customer, explicit completion, positive venue price and non-DEMO booking. Account rules exclude business and platform identities. The fixture varies booking provenance on an isolated fictional business to exercise both paths.

| Fictional tier | Bronze | Silver | Gold | Platinum | Diamond |
| --- | ---: | ---: | ---: | ---: | ---: |
| Version 1, 10 points per completion | 0 | 10 | 20 | 30 | 40 |
| Version 2, 20 points per completion | 0 | 5 | 10 | 15 | 20 |

The authoritative booking snapshot contains LKR 2,250 venue value plus LKR 50 fee. The example allocates returns to the fee first. Amounts below use LKR minor units. Each observed balance is checked against the sum of the persisted rows and the account projection.

| Step | Return | Venue remaining | Expected | Observed | Stored deltas | Tier |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| Completed and claimed | 0 | 225000 | 10 | 10 | +10 | Silver |
| Fee only | 5000 | 225000 | 10 | 10 | +10 | Silver |
| Partial venue return | 75000 | 150000 | 10 | 10 | +10 | Silver |
| Remaining venue amount | 150000 | 0 | 0 | 0 | +10, −10 | Bronze |
| Two concurrent replays | 0 | 0 | 0 | 0 | +10, −10 | Bronze |

Retaining the whole award needs no fractional rounding. Version 2 is saved before the final return. Both rows still use version 1. A separate late claim earns 20 and reaches Diamond, with no next threshold. The server marks a level-up once for the latest qualifying event. The account shows up to 50 recent events.

The existing payment summary provides net collections and cumulative returns. The fixture requires zero remaining collections and returns covering the frozen venue amount plus fee. Offline entries do not identify refund components. A commercial policy would require approved allocation rules. Cancellation, no-show or invalid completion corrections permanently exclude the visit and reverse any award once, even without a review. They leave attendance, inventory and payment entries intact.

## Venue history and privacy

Ten groups per page with one lookahead. Each group shows up to five recent visits. Claims group only within the selected venue. Unclaimed bookings stay separate even with identical supplied names and numbers. Cancelled visits remain in history and do not increase upcoming, past or booked value totals. Contacts are marked supplied and unverified. Owners see booked venue value. Managers and assigned schedulers see operational fields only. Restricted staff, other tenants, Finance and Support have no directory access. Existing case-specific Support access is unchanged. No new export or global customer search. Privacy processing remains in WO-09B.
