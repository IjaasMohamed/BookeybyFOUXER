# WO-09B · Privacy requests, consent and reviewable legal pages

**ACCEPTED.** Submitted `1c7937b94fdcf038ffb143d2be522a9e64b970fa`, integrated main `8e0b38cb389bb7d8f63526a18fae3c0ce5183261`. [Verdict](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/49#issuecomment-7804024656) · [Integrated review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/49#issuecomment-7804609801) · [Submitted checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/50035284022) · [Main checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/50039304234) · [Report](../reports/V2-WO-09B.report.md) · [Parent scope and dated legal checkpoint](V2-WO-09.md) · [Owner directive §5.7, 8](../owner/V2_MASTER_DIRECTIVE.md)

## Objective and context

Give customers practical access, correction and deletion-request controls, and give FOUXER an auditable way to resolve them. Implement the product capabilities against the accepted identity, booking, financial, outbox and session contracts. Exact company policy and legal approval remain explicit release gates; no claim of complete legal compliance is permitted from tests alone.

## Security update before private downloads

The [15 December 2026 Next.js security release](https://nextjs.org/blog/december-2026-security-release) identifies [16.5.2](https://github.com/vercel/next.js/releases/tag/v16.5.2) as the patched 16.5 release. The reviewed WO-09A application pins 16.5.0. A version check does not establish that a particular issue was reachable or exploited.

Start this branch with a separate dependency commit. Update Next.js within the current supported 16.5 line to 16.5.2 or a later verified security patch and align the pinned Next.js lint package. Keep unrelated dependencies stable. Review the lockfile, run the frozen installation, confirm the resolved versions in the production build and rerun the affected tests. Record the upstream source, version, applicable configuration and any unresolved constraints. The release review must verify the deployed version separately.

Exercise customer and portal access, private export headers, server-rendered metadata, gallery rendering, and the installed offline page on that build. Verify the previous customer's contact and verification details stay absent after sign-out, a different customer signing in elsewhere, a late response and reconnect. Use only local synthetic regression checks. Keep the pilot and production unchanged.

## One Developer, three connected parts

1. Version the legal drafts and separate necessary service state from optional choices. Demonstrate two synthetic versions and one confirmed booking under each. Verify an older ticket keeps its original agreement. Declining or withdrawing optional processing must not block booking or re-enable a previously withdrawn preference.
2. Connect a verified access request, a scoped private export and profile correction. Use separate test profiles with similar names in two businesses. Check the actual file contents, exclusion of internal notes, authorization after an account switch, link expiry and the guest verification boundary. Keep account and ticket capabilities out of caches and logs.
3. Complete the reviewed deletion workflow on disposable fixtures with a named blocker, a resolvable hold and a completed case. Reconcile bookings, settled and outstanding balances, the original refund obligation and append-only history before and after a retry. Verify access revocation on two sessions, withdrawal of a pending notification and removal of export access. Check only the intended person's data changed.

### Evidence for independent review

Provide an inventory by data class, retention basis, control owner and behavior when policy is unset. Capture counts, role-level outcomes and private file digest checks without publishing identity values or links. Rerun the three-language and offline checks on these entry points. Use private, synthetic data only, with no real-account deletion or third-party activity. Report the exact policy and language material still requiring human review.

## Legal pages and choices

- Draft versioned privacy, booking/cancellation, merchant terms and cookie notices from actual implemented behavior and approved company configuration. Identify data/purposes, recipients/processors, contact/request routes and configured retention practices. Do not invent legal identity, registration, tax status, retention periods or cancellation/refund terms.
- Recheck the official Sri Lankan Data Protection Authority sources linked in the parent order when drafting exact wording. Record what source was actually accessible, its date and the scope of any commencement statement. Do not turn a regulator's own policy into Bookey's policy.
- Mark unapproved exact text as draft in the administrative review flow; record version, approval actor/time and publication. Customers see only the approved published version at release. Development previews may display an explicit draft notice.
- Separate necessary application state from optional marketing/analytics choices. Optional tracking remains off by default and requires the appropriate recorded choice before loading its provider. Withdrawing a choice prevents subsequent optional processing and clears relevant client state.
- Record purpose, policy version, choice and time with minimal scoped evidence. Do not infer marketing consent from booking, account creation or acceptance of unrelated terms. Re-prompt only when a defined material change requires a new choice.
- Where the booking flow requires agreement to published terms, associate the exact published version with the booking. Test a later republish against an existing confirmed booking and a new booking. The first keeps its original version, while the new flow displays and records the current version. Optional choices remain independently revocable.
- Supply accessible acceptance/preferences UI without a deceptive “accept all” hierarchy or controls that silently consent on close. Refusal of optional tracking cannot disable core booking.

## Verified access and correction

- Customers can request a bounded export of their own profile, bookings, reviews, applicable notifications and recorded privacy choices. Guest access requires the accepted booking capability and appropriate fresh verification; possession of a contact string is insufficient.
- Use fresh authentication/verification where the operation requires it, with expiry, rate limits, single-use confirmation and an audit trail. An attacker cannot claim another account through a changed email/phone or guessed booking identifier.
- Export server-side through scoped queries. Use a short-lived, authorized, no-store download; never publish exports through public Storage or general notification payloads. Recheck authorization at download time after suspension, revocation or completed deletion.
- Exclude secrets, OTPs, bearer tokens, staff-only notes, unrelated people and internal fraud/security metadata. State which categories are included or retained separately. Correct profile data through authorized versioned updates; corrections do not rewrite historical financial amounts.
- Show request status, expiry/failure/retry and completion time truthfully. “Requested” does not mean erased or delivered.

## Deletion, retention and operational workflow

- Provide an explicit, verified deletion request and clear review of actual consequences. Pending bookings, owed refunds, disputes or required accounting retention produce named handling states; never silently cancel/refund them or discard money records.
- Use a bounded, resumable and idempotent workflow. Serialize conflicting requests and retain minimal request/audit identity without retaining unnecessary raw personal payloads. Repeated confirmations or worker retries cannot erase a different account.
- Separate personal profile/contact data from immutable booking/payment facts. Deidentify eligible references through narrowly authorized functions while preserving amounts, event order, legal retention holds and audit integrity. Record the deidentification action; do not disable immutability triggers to rewrite financial history.
- Configurable retention rules are explicit about category, purpose and duration, with approval/version history. No irreversible automated erasure of real accounts or default retention duration is invented. Synthetic fixtures prove the complete workflow; production policy remains disabled/unconfigured until approved.
- Revoke the affected account's sessions and links according to the accepted security contract. Pending notification jobs are suppressed or minimized where appropriate. Do not leave a cached profile, public review author name or export available after eligible deidentification.
- Record limitations for backups and external processors accurately, with the actual mechanism/retention policy or an explicit unverified state. Application row deletion is not proof every backup/provider copy has been erased.
- FOUXER Support handles only assigned/minimal request metadata; privileged export/deidentification actions use the reviewed role matrix. Business staff cannot erase a platform customer or access another tenant's privacy request.

## Tests and delivery

Real DB/RLS tests cover two customers/tenants, guest capabilities, relevant staff/platform roles, stale identities, expiry/replay, concurrent requests, worker retry and failed partial steps. Prove retained accounting reconciles after deidentification and no record from another customer is changed.

HTTP/browser journeys cover export request→authorized download→actual file content, correction, deletion request→blocked/pending/completed synthetic outcomes, consent change and session/cache revocation. Test another user's export, revoked download, oversized payload, CSV/JSON safety, private response caching and direct administrative endpoint attempts.

Exercise 360px/desktop, all supported language selections, both themes, keyboard and axe. Record real executed results in `ops/reports/V2-WO-09B.report.md`, reviewed captures under `ops/evidence/S-06-privacy/` (<=2,000,000 bytes), retention/data-flow documentation and progress/trace updates. Follow current evidence-publication authorization. Full final-head CI is required.

## Release boundaries

No real-account deletion, live tracking activation, invented legal approval or customer launch. Exact legal text, real retention values, translation review and external processor/backups evidence remain named Owner/access gates after the implementation is concrete and reviewable.
