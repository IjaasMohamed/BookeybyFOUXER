# Operational decisions

| Date | Decision and reason | How to verify or revisit |
| --- | --- | --- |
| 7 Dec 2026 | Publish through the authenticated GitHub connection. Local PowerShell lacks gh, and the managed checkout cannot update its Git settings. | CHANNEL.md records each probe. Use a clean, writable checkout for any later CLI-only operation. |
| 7 Dec 2026 | Use one PR per sprint and one aggregate status named `Bookey CI`. This gives main a stable required check after S-01. | Inspect the actual status context on the S-01 PR before applying branch protection. |
| 7 Dec 2026 | Use the same database exclusion for all inventory writers and the same local DB harness for tenant policy tests. | Verify in S-02 with independent simultaneous connections and per-role cases. |
| 7 Dec 2026 | Keep money, legal texts, new spend and go-live behind explicit Owner gates. Use the proposed numbers only for synthetic and sandbox cases while approvals are pending. | Record Owner responses in `ops/owner/OWNER_DECISIONS.md`. |
| 11 Dec 2026 | Interpret the evidence budget per sprint directory, the directory named in protocol step 5. Retain all prior sprint evidence, image/dimension/link validation and an informational aggregate size; a single cumulative cap would prevent future delivered screens from retaining inspectable evidence. | `scripts/check-evidence.py` enforces <=2,000,000 bytes for every `ops/evidence/S-*` directory. New evidence must have inspected captures, exact source revision and matching dimensions/hashes; CI remains required. |
| 11 Dec 2026 | Implement pay-at-venue as a trusted per-business opt-in, disabled by default, rather than permanently tying the feature to demo provenance. A shared database predicate governs non-demo confirmations, guest holds and offline records; tenant/browser roles cannot enable it. Disablement blocks new confirmation/collection while preserving authorized cancellation and bounded refund records for existing obligations. | Prove default-off/on/disabled transitions, tenant isolation, immutable money and retries using synthetic non-demo fixtures. Real OTP delivery, financial policy approval and hosted activation remain the separate scoped WO-10 gate; this decision activates no business. |

## Owner closure implementation contract · 11 December 2026

WO05A defaults to preserving existing confirmed/walk-in bookings and their financial/history records when a venue closes. Closure-first claims cannot reserve or confirm; already-committed confirmed bookings remain, and unconfirmed holds cannot confirm through the new closure. Use canonical locking and retain the reservation exclusion constraint. Reopen only the selected closure group, preserving other maintenance and closure records. Destructive affected-booking choices require a fresh server preview and explicit per-action handling. This is scheduling behavior; it does not send a message, move funds or approve live cancellation terms.

Engineering ADRs belong in Developer-owned `docs/DECISIONS.md`. A locked-stack change needs a linked Tech Lead acceptance before implementation.

