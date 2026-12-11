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


## WO05 evidence and external merge checkpoint · 11 December 2026

The current code/tests publishing approval persists. Automatic approval review separately rejected a new screenshot upload and its permitted same-action retry because image disclosure was not explicitly covered. Stop screenshot publication; obtain the requested screenshot-specific Owner decision. Do not route the same payload through another tool, encode it in text, or claim uncommitted captures are stored in the repository. Existing CI capture inspection and code/test verification can be recorded truthfully while publication is pending.

Root inspected all32 WO05A captures from source d2867ad7/run48788724817 and found no new material visual defect. This was a source-review checkpoint. PR26 was subsequently merged externally into d9558bb5, whose main run48793575352 passed. The ff3 additional tests/docs integration did not run CI because PR26 was already closed. Selectively carry that delta onto accepted PR25 main; preserve all external merges and the deliberate-time/recovery repair.

For WO05B, add bounded party size to the shared server quote/hold/snapshot contract and the minimal guest picker needed for per-player rates; do not silently price a new per-player booking for one player. Full guest contact/discovery remains WO10A. Snapshot new duration/slot policy; for legacy reservations preserve actual start/end duration and never invent historical slot size. Moves cannot reinterpret old slot counts using edited current configuration, discard saved add-on components or rewrite recorded cash.

## WO05A evidence storage exception · 11 December 2026

For this closeout only, accept a text index of the32 already inspected synthetic captures from source `d2867ad71225e9a2b8f03a0b6ff5afa16f0d21df`, CI run48788724817. The index records the actual capture names, regions, viewports, themes, byte sizes and hashes plus the CI evidence location. It contains no image payload and does not link to nonexistent repository images. The reviewer inspected the actual images, not only the index. The source and combined final candidate still require executed checks.

This is a narrow Tech Lead test-evidence storage decision under the delivery protocol. It neither approves image publication nor bypasses the automatic approval rejection. The pending Owner decision on public screenshot publication remains separate. Preserve existing committed evidence and the unchanged evidence checker. Do not encode image bytes as text, use another upload route or assert that the CI-only captures are committed or validated from repository bytes. CI artifact retention is finite; the metadata index preserves provenance, not the images themselves.

## Configuration integration and complete delivery · 11 December 2026

WO05B uses one shared server quote/snapshot contract for owner, guest and move paths. New player-based prices require an explicit bounded party size. Availability covers the requested full duration and applicable buffers/capacity; the accepted blank initial start and stable unknown-request recovery remain. Legacy snapshots preserve their actual duration and recorded money.

Gallery metadata uses opaque asset identity plus owner-scoped ordering/cover/alt text. Public serving must check the asset's trusted bucket/path and the venue/business visibility. It must never expose registration documents, arbitrary caller-supplied URLs or private signed links through public projections. Keep private owner preview and approved public media separate in the authorization contract.

The current Preview-only email allowlist is a rehearsal adapter, not a completed ordinary-customer production delivery mode. WO10C must provide and test the separately configured capability while preserving Preview restrictions and default-OFF activation. This is source scope only; no provider activation, real customer mail or launch is authorized by this record.

WO05B uses reviewed CI-generated captures plus a text-only repository provenance index while repository image publication remains unapproved. This separate bounded storage decision does not authorize image blobs or reuse another route for the32 previously blocked payloads. Actual final-source image inspection, source/hash/dimension/byte provenance and the <=2,000,000-byte capture-plus-index budget remain required. Existing required CI checks and prior evidence validation remain unchanged. Record finite CI artifact retention honestly; the index is not image storage.
