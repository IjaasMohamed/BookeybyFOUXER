# Analytics · WO-08A

[Owner requirements](../ops/owner/V2_MASTER_DIRECTIVE.md) · [Scope](../ops/sprints/V2-WO-08A.md) · [Proposal](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/44#issuecomment-7772544306) · [Tech Lead agreement](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/44#issuecomment-7772600934) · [Original downloads and screens](../ops/evidence/S-06-analytics/README.md)

## Who sees what

| Requirement | Entry point | Authority and verification |
| --- | --- | --- |
| §6.5–6.6 | Business → selected venue → Analytics | Owner only. [Calendar comparison](../tests/db/analytics.test.mjs), [two-tenant HTTP and downloads](../tests/integration/analytics-http.test.mjs) |
| §7 | Admin → Analytics → all or selected business | Current Super Admin, excluding delegated view. Finance → Collection analytics covers invoices only. Support, scheduling and management staff get no financial projection. [Browser](../tests/integration/analytics-browser.test.mjs) |
| §5.4 | Public venue → Sport insight | Published resource and venue, eligible approved reviews only. [Adapter tests](../tests/unit/analytics.test.ts) and HTTP verify fallback and suppression. |

The report starts on demand with seven days ending today. Select 1–31 inclusive Asia/Colombo dates. SQL clips to the half-open interval from local midnight through the midnight after the end date. Previous is the adjacent equal number of civil days. Change subtracts previous, displaying differences between rates in percentage points. Relative change divides the difference by a positive previous value. Missing denominators are unavailable. Today includes scheduled inventory and only entries observed so far. Each refresh and download checks authorization and records its own observation time. A failure clears the display.

## Dictionary

- **Bookings and GMV.** Distinct intersecting confirmed and walk-in reservations, including reserved no-shows. The Colombo start date gets the full venue and fee snapshot once. Later prices do not reprice it. Counts reflect the current reservation state. Historic inventory, status and prices cannot be reconstructed from the current settings.
- **Daily money.** Collections and refunds follow immutable entry time, including returns on cancelled bookings. Net subtracts refunds. Current unpaid and refund-pending amounts use all ledger entries for bookings starting in the period. Booked, unpaid, recorded and recurring totals are separate. Commission displays the configured rate when supplied. No payout or commission ledger or gateway transfer is inferred. The owner button opens the accepted [subscription statement](SUBSCRIPTION_BILLING.md).
- **Capacity.** Sum clipped reserved minutes without buffer and divide by unioned opening minutes on listed resources. Current sport mapping and [calendar windows](CALENDAR.md) apply to both periods. Count outside minutes, active holds, blocked time and closures within opening separately. No capacity gives no ratio. Rates can exceed 100%. The heatmap selects one day and each export includes every selected hour.
- **Mix.** Intersecting bookings per current sport or recorded channel divided by distinct bookings. Walk-ins, supplied desk details or manual provenance mean desk. Otherwise guest proof means online. Missing provenance stays unknown.
- **Attendance.** Cancelled starts divided by active plus cancelled starts. No-shows divided by active starts. Neither uses a guessed action date. Completed, uncorrected starts count visits. Resource and sport filters select current visits. Earlier qualifying visits at any resource of that venue establish returning status. A claimed identity without an earlier visit is new once, even with multiple selected visits. Unclaimed visits stay separate. Top five use venue-local pseudonyms ranked by completed visits.
- **Current business snapshot.** Count active lifecycle rows. MRR sums the latest effective monthly versions for active and past-due businesses, following billing assignment precedence and deferred first months. The report shows covered plans and billing month. Historical MRR and active counts are unavailable.
- **Recorded churn.** The opening cohort requires an assignment recorded before the range and effective by opening, plus a last recorded non-revoked status before opening. Count distinct members with a recorded transition to revoked during the period, even after a later reinstatement. Show missing opening statuses separately. No qualifying cohort means no rate. This measures only the documented cohort.
- **Collection rate.** Select invoices by local issue date. Exclude voids and show their count. Divide current payments less reversals by total issued amount. A zero total yields no rate. A fully reversed and voided sole invoice leaves no eligible amount. The coordinate view uses 20 venues per page and their supplied positions, with missing pairs listed as unknown. Downloads include the selected map page.
- **Insights.** The public summary uses all currently eligible approved reviews from listed resources in the selected venue and sport. It requires three distinct verified reviewers. The five equally weighted scores give one mean per visit. It never consumes review prose. Edit, moderation, listing and source changes are checked on every read. Owner comparisons require three bookings and distinct observed occupancy rates among hours with positive opening capacity. The suggestion is separate.

## Hand check · synthetic LKR minor units

| January 2030 | Bookings | Reserved / open | Outside | Booked | Collected | Refunds | Net |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 7 | 3 | 180 / 1680 | 60 | 615000 | 30000 | 0 | 30000 |
| 8 | 2 | 180 / 1440 | 60 | 405000 | 0 | 20000 | −20000 |
| Combined | 4 | 360 / 3120 | 120 | 1020000 | 30000 | 20000 | 10000 |

The overnight booking accounts for one overlap. Occupancy is 11.54%, or 23.08% on Court A alone. A further 4000 return makes the second day's net −24000. Reducing Court A opening time to 120 minutes leaves 360 reserved minutes and 300% occupancy. The invoice example gives (350000 − 50000) / 350000 = 85.71%, 50000 outstanding and zero fully paid invoices.

## Boundaries

[Projection](../supabase/migrations/20261216003600_analytics.sql) → [presentation](../src/lib/analytics/report.ts) → [downloads](../src/lib/analytics/download.ts). CSV quotes cells and guards leading formula characters. PDFKit embeds local DM Sans and Noto Sinhala/Tamil fonts. Browser tests compare actual downloads with visible totals. No raw booking identifiers or contacts leave the projection.

The [server adapter](../src/lib/analytics/insights.ts) is off by default. Only tests supply simulated inference. A call consumes a budget unit, sends finite numeric features only, times out within 500 ms and accepts one of two suggestion codes. Inputs are limited to 512 characters, outputs to 80. The 128-entry, 60-second suggestion cache hashes subject, permission, filters, source data, version and language. Authorization and data reads precede it. Public summaries, reports and downloads are never served from that cache. No model endpoint, key or paid transport is configured.
