# WO-08A · Reconciled analytics and grounded insights

**DRAFT.** Dispatch after WO-07B acceptance and healthy main. Branch `sprint/S-06-analytics`. [Parent scope](V2-WO-08.md) · [Owner directive §5.4, 6.5–6.6, 7](../owner/V2_MASTER_DIRECTIVE.md)

## Objective and context

Owners can understand utilization, bookings and actually recorded money; FOUXER can understand subscriptions and business activity. Every displayed number and insight must be traceable to authorized records, a defined date range and a named calculation. Use the existing calendar projections, billing ledger, verified customer relationship and chart/table components.

The accepted [calendar contract](../../docs/CALENDAR.md) supplies the baseline: half-open Colombo days; booked span without buffers; distinct bookings over multi-day ranges; booked value once on the booking start date; collections/refunds on immutable recorded timestamps; currently configured listed-resource opening minutes as denominator; closures/blocks separately disclosed. Historical configuration changes are not a reconstruction of past opening hours. Do not silently redefine these in analytics.

## Business analytics and finance

- Interactive date range, previous-period comparison, resource/sport filters and an updated-at indicator. Bound queries/pagination; default ranges must not issue unbounded full-history downloads.
- Revenue trend separates booked value, actual recorded collections, recorded refunds, net collected and outstanding/refund-pending amounts. Offline records are not provider settlement or bank payout. Empty/unconfigured integration states say so.
- Occupancy heatmap by Colombo day/hour uses unioned opening intervals, clipped active reserved minutes and a disclosed denominator. Holds and outside-opening booked minutes are separate. Zero capacity is unavailable, not zero percent; occupancy above 100% is visible, not clamped. Include accessible table alternatives.
- Sport mix, online/owner-created channel split, cancellation/no-show rates, new/returning customers and top customers each define numerator, denominator, event/time attribution and handling of null/missing history. Do not infer identity by a repeated name/phone. Anonymous/unclaimed guest visits are a separate unknown category, not invented returning people.
- Compare equal-length civil-date periods, including month boundaries and partial current days. Display both actual values and understandable changes; zero-baseline percentage changes are unavailable rather than infinity.
- Earnings and invoice views link to the accepted subscription ledger. A payout/commission statement exposes only actual configured obligations and recorded outcomes; it cannot imply a gateway/bank transfer occurred.

## FOUXER analytics

Show active businesses, bookings, GMV, monthly recurring subscription value, churn and collection rate globally and for an authorized selected business. Scope every drill-down/export using the live WO-06B role matrix. Finance access does not automatically expose private customer lists; Support does not receive financial totals.

Publish a metric dictionary before implementation. Define:
- Active businesses from current lifecycle/plan state at the chosen observation point, with historical figures only if recorded events support reconstruction.
- Booking count/GMV from explicitly included reservation states and current/snapshotted amounts; do not add service fee twice or turn a manual payment into another booking.
- MRR from configured monthly recurring plan commitments as of the stated date, separately from cash collected and one-time charges.
- Churn from actual eligible lifecycle/subscription events over a stated starting cohort; absent historical data stays unavailable.
- Invoice collection rate from an explicit eligible issued-invoice cohort and its recorded settlements/reversals, with voids and zero denominators handled visibly.

Use actual supplied venue coordinates for the geographic view. Missing coordinates remain listed as unknown. Do not invent pin locations, uptime, “healthy” badges or decorative live data.

## Exports and grounded insights

- Implement authorized CSV and PDF exports that match the visible filters, metric definitions and time zone. Use bounded server data, actual downloaded files and correct MIME/filename. Neutralize spreadsheet formula execution in untrusted text, including whitespace/newline-prefixed cells. Include generated time and explain offline vs provider money.
- Public venue/sport insight uses only approved public aggregates, eligible reviews and a privacy-preserving minimum cohort. No customer names, contacts, booking times tied to individuals or internal finances. Sparse data says insufficient evidence.
- Owner insights use that tenant's aggregates. Deterministic summaries must work without an LLM: quote the metric, date range and sample count; distinguish observed patterns from proposed actions. A quiet hour is a measured comparison, not an invented fact or guaranteed revenue recommendation.
- An optional inference adapter is server-only, default off, tenant/cache scoped, schema-validated and bounded by timeout, input/output size and a configured budget ceiling. No external paid call in CI. Model output cannot issue commands, modify money, expose raw data or override authorization. Malformed/unavailable output falls back to deterministic summaries.
- Cache keys include scope/permission, filters, data/version and language; invalidate relevant changed data. A cached response from one tenant must never serve another. Disclose staleness and refresh failure rather than displaying a false live indicator.

## Required tests and evidence

Hand-reconcile a synthetic fixture with adjacent and cross-midnight bookings, multi-day distinct IDs, active/expired holds, cancellation/no-show, completed visits, price changes, partial collection, full/partial refunds and a current opening-hours change. Reuse the calendar's two-date fixture so its numbers remain consistent, then test broader ranges and billing cohorts.

Real DB/RLS and HTTP tests cover two businesses, two customers and every relevant platform/tenant role; direct query/export tampering; non-overlapping scoped caches; large bounded datasets; sparse history and zero denominators. Snapshot values are never recomputed from later price rules.

Validate CSV and parse the actual PDF content against server totals. Test malicious spreadsheet strings, report pagination and Unicode font support. Test optional inference timeouts, budget denial, schema-invalid answers, malicious review text, disabled transport and no live provider calls.

Browser journeys cover range/sport/resource/period comparison, accessible charts/tables, exports, admin business drill-down and deterministic insight. Exercise 360px/desktop, both themes, keyboard/axe/reduced motion. Capture every new screen under `ops/evidence/S-06-analytics/` <=2,000,000 bytes.

Report `ops/reports/V2-WO-08A.report.md`; publish the metric dictionary and update architecture/progress/trace. Require exact-head CI and execution evidence. Notifications, support/CMS and motion remain WO-08B/C; hosted monitoring and real provider delivery remain WO-10C.
