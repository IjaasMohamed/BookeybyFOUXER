# Engineering decisions

| Decision | Reason and consequence | Revisit |
| --- | --- | --- |
| Pin Node 24 LTS, pnpm 11 and Next 16.5.2 with a frozen lock | Cloud and CI use the same manifest and lock. WO-09B applies the [15 December security patch](https://github.com/vercel/next.js/releases/tag/v16.5.2). Any future upgrade reruns build, DB and browser tests. | Dependency refresh |
| Prerender a public synthetic directory | The first screen can demonstrate both activities with no provider accounts. A guest-query parity test catches fixture drift. | S-04 live discovery |
| Use native filters and disclosures with Motion on demand | A keyboard or a browser without JavaScript can follow the directory and read a venue. The headline, image box and CTA render immediately. Fonts and media ship locally. Owner navy, ivory and gold replace the proposed lime/teal palette. | New screens or motion |
| Run one SQL migration set against two real PostgreSQL services | Local non-root runs start a disposable pinned PostgreSQL binary. Actions runs PostgreSQL 17 in a service container. A plain-Postgres identity shim lives only in tests. | Supabase staging |
| Authorize staff per venue and ability | Membership alone cannot edit scheduling or expose an unassigned private venue. Composite identity keys reject mixed-tenant relationships. The admin allowlist is provisioned out of band. | S-02/S-03 permissions |
| Test the production build as one artifact | Both browser and performance jobs unpack the PR build. Six named job results explicitly gate `Bookey CI`. Raw traces, screenshots and all three Lighthouse measurements are downloadable on Actions. | Changes to required checks |

These decisions implement the [locked product stack](../ops/PROJECT_BRIEF.md). Business defaults and release approval are recorded in [Owner decisions](../ops/owner/OWNER_DECISIONS.md).

## WO06B-4

Keep the access token in the existing HTTP-only cookie and use the verified principal for every factor operation. Recheck the current factor and session in PostgreSQL so previously issued password tokens cannot retain private access. Rotate assigned occupancy destinations on enrollment. The protected rehearsal remains at 024. [Implementation and limits](../ops/reports/V2-WO-06B-4.report.md)

## WO06B-3

Keep moderation independent of the owner publication setting. A release removes only the moderation restriction and reads current eligibility again. Store decisions as versioned receipts to preserve actor attribution across retries. An allowlisted projection keeps free text out of the audit CSV. [Trace](PLATFORM_CONTROLS.md)

## WO06B-2

Restrict the actual platform principal while a business view is active. This closes the second-tab write path and keeps the original actor in both audit entries. The administrator must exit explicitly to resume mutations. [Platform operations](PLATFORM_ACCESS.md)

## WO06B-1

Keep the existing owner and staff membership types. A venue assignment can delegate management independently of another venue. Serialize edits with the business lock already used by booking writes. Use a membership revision to invalidate open calendars without granting authority to the client. [Implementation trace](BUSINESS_ACCESS.md)

## WO04

- Use server-generated, current-configuration calendar figures and exact minor-unit aggregate strings. See [capacity and date attribution](CALENDAR.md); never silently clamp inconsistent occupancy.
- Use a native dialog for the authorized booking drawer, retaining browser focus containment and returning focus to the triggering interval. Polling uses the same current authorization as every mutation.
- Record completion explicitly, with actor/time, and protect its final attendance state at both RPC and database boundaries. Inventory, money and League remain independent.

## WO-07A customer identity

- Keep guest proof independent of account ownership. One immutable claim per booking preserves the original creator and payment records through logout, blocking and identity deletion.
- Order Bookey sign-out and account changes under a profile lock. An upstream access token can outlive provider sign-out. Require current admission on every account command and registered hold.
- Store original quotes separately. A nullable field on reservations changed the shape of historical financial records in upgrade tests. [Verification and limits](CUSTOMER_ACCOUNT.md)

## WO-07B verified visits

- Serialize new immutable versions by reservation and reject stale decisions. A single public projection rechecks approved status, customer eligibility and listing visibility.
- Keep eligibility corrections separate from protected desk and financial records. One positive and one negative ledger event per booking bound the maximum reversal. A policy edit cannot reprice history.
- Use a private fixture gate with no application grant. [Technical example and privacy limits](REVIEWS_LEAGUE.md)

## WO-08A · Shared report and local PDF generation

- Compute authorized aggregates once per request. Feed the same formatted rows to the dashboard, UTF-8 CSV and paginated PDF. Per-request reads preserve role changes and new reversals.
- Pin PDFKit 0.21.0 and its type package with Fontsource Noto Sans Sinhala and Tamil 5.3.1. Native server loading and local fonts provide real file downloads without an external rendering service or browser print dialog.
- Restrict simulated inference to numeric features and an allowlist of suggestion codes. A deterministic [observation](ANALYTICS.md) remains available with inference off.

## WO-08B · Delivery boundaries

- Commit the inbox with the source event. Keep external transport independent. Persist dispatch intent before the synchronous Mock effect and block unsafe ambiguous resends.
- Extend claim, case and announcement records. Derive rights from the current source on each read and immediately before dispatch. Keep public rehearsal behind an operator-only disposable row. [Decision details](NOTIFICATIONS.md)

## WO-08C · Optional effects

- Keep the selected activity with the public profile. Reuse the catalogue and existing visibility checks.
- Ship original inline scenes and lazy Motion mini. Keep the static result through preference changes and failed imports. Skip stale operational feedback.
- Use final values for live regions and the existing once-only League notice. Native dialogs open independently of motion.

## WO-09A · Presentation and publication

Render the guest language on the server. Change labels in place so a form survives an update. Keep account preferences out of public storage. Allow offline help only after opt-in and refuse offline mutations. Use a deployment-supplied canonical origin with indexing disabled by default. See [trace and operating rules](LOCALIZATION.md).

## WO-10B · Atomic plans

Keep the exclusion constraint and immutable payment entries authoritative. Index plan items by weekly occurrence and selection order. Acquire locks in UUID order independently of fee order. A plan has one guest proof and one shared expiry. Only the organizer can manage it. Track invited shares separately from identity and from money actually recorded. Give the browser an authenticated attachment response with no object key or signed URL. [Contract](BOOKING_EXTRAS.md).
