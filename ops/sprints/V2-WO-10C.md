# WO-10C · Full-product hardening and protected hosted acceptance

**DRAFT.** Dispatch after WO10A/B acceptance and healthy main. Branch `sprint/S-07-acceptance`. [Parent scope](V2-WO-10.md) · [Complete product map](../owner/V2_DELIVERY_MAP.md) · [Hosted execution plan](../owner/V2_HOSTED_EXECUTION_PLAN.md)

## Objective

Prove the agreed Customer, Business and FOUXER Admin scope through actual entry points, close release-blocking defects and distinguish fixture-tested development from hosted readiness. Keep pay-at-venue; gateway integration remains deferred. No live-data change or public customer launch follows merely from green fixture tests.

## Complete requirement trace

Map every row of the v2 delivery map and the original Owner stories to current code, an executed test, evidence and any exact external dependency. Audit the current routes and controls, not only migration/function names. Required functionality cannot be satisfied by a placeholder, unavailable label, mock transport or a renamed deferral.

Reconcile Customer discovery/details/identity/ticket/manage, accounts/reviews/League/privacy; Business setup/calendar/closure/finance/CRM/staff; and FOUXER lifecycle/subscriptions/governance/analytics/support/content. Resolve missing cross-slice integration, including group selection, pricing snapshots, consent/outbox suppression and changed authorization.

## Inventory, permissions and money

- Inventory all application relations/RLS/grants/definer functions and actual writers. Publish the complete allow/deny role-operation matrix with a denominator, covering every new module, tenant and customer boundary.
- Require at least90% measured coverage for booking/ledger code and the defined RLS matrix. A count of tests alone is not coverage. Explain excluded code and fix material gaps.
- Race independent clients across normal/owner/group/recurring holds, confirmation, expiry, closure/reopen, moves, maintenance, pricing/configuration and suspension. Preserve exclusion constraints, canonical lock order and bounded execution. Test both winning orders and atomic rollback.
- Reconcile quotes, component snapshots, actual offline collections/reversals, refund obligations, group shares, promotion capacity and subscription invoices under retry/out-of-order events. Never change client-provided totals into authority.
- Close the known guest recovery gap where an uncertain first claim never arrives and its code expires: add a server-confirmed stop/fence before permitting a new intent, and prove a delayed original cannot create a second booking. A negative lookup alone is insufficient. Preserve usable retry/reload recovery and never reset merely because time passed.
- Verify current-role/session/capability checks after permission changes and pooled connection reuse. No previous caller's transaction role or identity may remain on the next request.

### Earlier coverage denominator

At PR28 report head `a7d7c4311c170e47b63b42a2957974219334b142`, the [unit job](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48866596463/job/150271482558) measured the files selected in [the Vitest configuration](../../vitest.config.ts). It reported 90.90% lines, 86.04% statements, 83.79% branches and 90.47% functions. The include set covers the TypeScript booking directory plus the availability and bookings route wrappers. Later portal, ledger, SQL and RLS acceptance needs its own stated denominator and evidence. Preserve the current required checks when extending coverage.

## Runtime and security checks

Verify current official documentation and published advisories for the exact installed versions before the hosted acceptance. Record affected versions and actual available fixes from primary sources; do not invent a patched version. The [official advance notice](https://nextjs.org/blog/upcoming-nextjs-security-release-december-2026), re-read on11December, schedules a security release for15December and says impact/affected versions will accompany it. Recheck that published release before hosted acceptance; the notice alone does not establish Bookey-specific exposure.

Enforce validated TLS for non-loopback runtime database connections in code, using actual project connection details. Confirm pool limits and transaction-local settings; reject insecure remote bindings and document supported deployment topology.

Check origin/CSRF boundaries, rate limits, bounded inputs, authorization/cache/referrer behavior, token leakage, uploads, private signed links, secrets and append-only history. Review dependency findings with actual applicability; fix release-blocking P1s and document remaining bounded risks.

Verify main protection and test the candidate against current main before every merge. A11December connector read of branch protection returned403, so its current strictness cannot be claimed from that tool. Do not bypass or weaken protection; use existing authority and request only genuinely missing access if verification still requires it.

## Real Realtime and operational evidence

Implement and verify the actual private Supabase Realtime calendar subscription, authorized channel join, auth refresh, reconnect and missed-event catch-up. Retain truthful polling fallback and last-update/error state. A broadcast trigger or four-second polling alone is not the required Realtime proof.

Observe an actual scheduled hold-expiry execution. Verify the intended private/public Storage operations with authorized and foreign roles, including registration documents and transfer receipts. Test Auth issuance, forced change, reissue, optional MFA where configured, session revocation and old-token denial through the actual provider.

Provide structured sanitized logging/correlation, observed health checks, error/provider states and operational limits. Never invent uptime, backups, successful delivery or a permanent secure/synced badge.

Rehearse backup and restore in a disposable environment with actual row counts, object hashes, booking/ledger reconciliation and measured recovery time. Define exactly what the backup covers and what remains external. Prepare forward-fix/schema-compatible app rollback and incident/support runbooks; no automatic destructive database reset.

## Device, accessibility and performance acceptance

Exercise360px, tablet, desktop and4K layouts in both themes; keyboard/focus/touch, reduced motion, empty/loading/error/offline and no console errors. Use axe plus actual keyboard inspection; an automated scan alone does not prove all WCAG2.2AA requirements.

Measure home/results/venue/checkout and owner timetable with representative data, not only static shells. Use at least three mobile measurements with a documented profile: performance>=85, LCP<2.5s, CLS<0.1. Report route data latency separately from animation/static rendering and compare the app/database regions. Loading effects cannot delay a booking input.

Parse actual generated receipts, invoices, exports and calendar files. Confirm totals/time zone, bounded content and privacy, including account switches and service-worker caches.


## Complete guest-delivery capability

The existing `resend-preview` adapter deliberately rejects Production and all but one controlled recipient. Keep that rehearsal guard intact. Before development completion, supply and test the separately configured delivery mode needed by ordinary customer bookings, reusing the reviewed transport and code lifecycle rather than silently removing the Preview restrictions. Production activation defaults OFF and requires the recorded sender/key/origin/rate-limit configuration; no source change activates it. Cover allowed/disabled/mixed settings, cooldown, timeout/uncertain outcomes, recipient normalization, redacted diagnostics and production-mode boundaries with intercepted fixtures. Actual rehearsal still sends only to the authorized controlled inbox and records real receipt. Do not call a Preview-only allowlist a completed customer delivery service.

## Protected hosted rehearsal: required before ready to sell

Use the existing protected preview and existing Bookey project with an exact reviewed source SHA and forward migration plan. Re-read actual schema/version/role/record state, protected bindings and backup evidence first. Keep records explicitly synthetic and separate from real partners/customers. Do not run disposable reset/seed suites against the hosted project.

The rehearsal must actually demonstrate:

1. **Owner onboarding:** a verified FOUXER administrator provisions a synthetic business through the application; the owner receives the intended credentials/invite, completes first-login setup and configures its venue/resources. Verify reissue/revocation and calm suspension behavior.
2. **Real guest email:** the application delivers a code to one authorized controlled inbox using the real configured adapter. Record delivery/receipt timestamps and outcome without exposing the code, recipient or key. Provider acceptance alone is not inbox-receipt proof. No real mail is sent by CI.
3. **Booking and QR:** deliberately choose an available non-first time, verify, hold, confirm pay-at-venue, reload and recover the issued ticket. Decode its actual QR and check in exactly that booking at the correct venue. Check-in does not record payment.
4. **Venue isolation:** two disjoint synthetic tenants/users prove allowed own operations and denied foreign booking/contact/document/channel/financial operations through actual deployed requests. Test disabled/stale sessions as well as fresh logins.
5. **Operational continuity:** actual closure/reopen, hold invalidation/expiry, move/cancel/offline records, private Storage and Realtime reconnect behave as accepted. Preserve financial/history records.

Missing trusted runtime bindings, Owner bootstrap identity, provider sender/key/inbox or protected runner access are named setup blockers. Prepare the precise action and request only the missing access/decision; never fabricate credentials or use unrelated real customer accounts. Secrets remain in private stores.

Close the rehearsal by revoking only its dedicated temporary provider keys, removing its branch-scoped temporary bindings as planned, verifying the disabled state on a fresh build, and safely handling synthetic fixtures without deleting needed audit/ledger history. Do not rotate shared credentials or treat an old deployed URL as revoked merely because a new deployment exists.

## Delivery and decision

Produce `ops/reports/V2-WO-10C.report.md` with exact source/run/deployment identifiers, verified counts, measured results, NOT RUN claims and remaining Owner gates. Update progress/architecture/trace, the three-portal onboarding kit and operational runbooks. Evidence follows the current explicit publication policy; no secret/private material goes to the public repository.

All required GitHub jobs and the reviewed preview must be green for the exact candidate. Recheck main/head, merge under existing authority, then verify main. Mark development completion and protected hosted acceptance separately. Ready-to-sell status requires the four core hosted proofs above plus approved real commercial/legal/content inputs. Public launch remains an explicit distinct action.


For uploaded gallery media, enforce actual bounded request/image decoding and format validation, fixed trusted bucket resolution and visibility checks. Review removal of embedded location/device metadata before public serving. A declared Content-Length or a magic prefix alone is not execution evidence for these boundaries. Keep registration documents private, test suspended/unpublished media revocation and failed/orphaned uploads, and measure the real image delivery path. Use fixtures for the tests and record actual hosted Storage proof separately.
