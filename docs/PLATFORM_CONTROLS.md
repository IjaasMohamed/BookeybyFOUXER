# Listing moderation and business communications

[WO06B-3](../ops/sprints/V2-WO-06B-3.md) · [Role matrix](../ops/sprints/V2-WO-06B.md) · [Administration](../src/components/portal/platform-controls.tsx) · [Service](../src/lib/portal/platform.ts) · [Migration 031](../supabase/migrations/20261212003100_platform_controls.sql)

## Operator paths

In `/admin`, choose **Operations → Platform controls → Business and audience**. Only the singleton Super Admin outside read-only mode may review or write decisions, inspect the scoped audit or download it. Finance, Support and business identities cannot use these actions. Each operation checks current access in the service and PostgreSQL.

- **Listing moderation** shows the owner’s publication choice, moderation state, guest visibility and the last 20 decisions per venue. Enter a reason and hold or release. Release restores eligibility only when the owner still publishes and business approval and lifecycle allow it.
- **Private announcement** saves a draft and displays the stored preview. Publish takes the exact draft revision for this business. A replacement draft leaves the last published text live. Archive withdraws the message and ends that draft. Returning to publication requires another draft. [WO-08B](NOTIFICATIONS.md) adds timed in-app visibility, history and separate venue spotlight previews.
- **Workspace feature** controls only `calendar_link`, initially off. Eligible users get a link to the selected venue’s booking calendar. The link grants no booking authority.
- **Business audit** offers rolling 24-hour, seven-day and 30-day windows with 10, 25, 50 or 100 rows. The database rejects windows beyond 30 days and more than 100 rows. Review and download each recheck the current scope. New changes may appear between the two reads. Truncation is explicit.
- **Business workspace** at `/business` reads only the published message and shortcut state for the selected membership. The open workspace checks every four seconds. Requests require valid current credentials and an enabled, unblocked membership. A failed check clears the display. A temporary outage keeps the four-second refresh active. Lost access pauses the workspace and both observers. **Check access** loads only current memberships and their current announcements. No announcement goes to guest discovery, email or messaging providers.

## Consistency and data boundaries

The private event table records the actual actor, business, target, revision, reason, decision, operation and server time. Moderation shares the existing per-venue booking lock. Other changes serialize by business and control. One revision wins. An identical retry acknowledges the original revision without applying it again. A changed request using that key conflicts. Use **Retry decision** after an uncertain response, or **Refresh controls** to read the latest state. A reload discards the pending client command.

Public search, profiles, gallery, occupancy, availability, holds and the writer policy check the moderation decision. An open guest form offers **Choose another time** after a definitive first 404 `unavailable`. An earlier uncertain submission keeps the original operation even after a later 404. Existing receipts still resolve while a listing is hidden. The private desk keeps the previous publication and lifecycle rules, its authorization gate and its own restricted copy of the slot calculation. The populated upgrade starts with no decisions.

## CSV contract

[Server serializer](../src/lib/portal/audit-csv.ts) · [Cell safety](../tests/unit/audit-csv.test.ts) · [Redacted download](../ops/evidence/S-05-platform-controls/audit-redacted.csv)

| Column | Meaning |
| --- | --- |
| business, time | Selected business UUID and recorded timestamp with offset |
| source, record | Control, platform or legacy ledger and its original record key |
| actor, action | Authenticated actor UUID and operation label |
| target | Decision target or the business when a historical entry lacks a distinct target |
| correlation, revision | Operation UUID and version when recorded, otherwise empty |

Rows sort by time descending, then source and record key ascending. Platform and legacy records can describe the same underlying action. The export preserves their distinct origins. It excludes free-text reasons, draft and published messages, contacts, private documents and credential contents. Known historical actions use safe labels. Unknown event text becomes “business event”. Every field is quoted, embedded quotes are doubled, tabs and line breaks become spaces, and formula prefixes receive a leading apostrophe. The repository sample substitutes stable aliases for UUIDs.

## Verification

[PostgreSQL tests](../tests/db/platform-controls.test.mjs) cover the upgrade, direct projections and grants, existing reservations, authorized private walk-ins, publication/lifecycle changes, stale and concurrent commands, cross-business disclosure and audit bounds. [Production browser tests](../tests/integration/platform-controls-browser.test.mjs) cover the same HTTP role boundaries, two sessions, lost-reply recovery, guest verification and holds, private recipients, the working shortcut, and the CSV downloaded from the portal. [First-business journey](../tests/integration/portal-browser.test.mjs) covers onboarding to same-ticket check-in.
