# Operational decisions

| Date | Decision and reason | How to verify or revisit |
| --- | --- | --- |
| 7 Dec 2026 | Publish through the authenticated GitHub connection. Local PowerShell lacks gh, and the managed checkout cannot update its Git settings. | CHANNEL.md records each probe. Use a clean, writable checkout for any later CLI-only operation. |
| 7 Dec 2026 | Use one PR per sprint and one aggregate status named `Bookey CI`. This gives main a stable required check after S-01. | Inspect the actual status context on the S-01 PR before applying branch protection. |
| 7 Dec 2026 | Use the same database exclusion for all inventory writers and the same local DB harness for tenant policy tests. | Verify in S-02 with independent simultaneous connections and per-role cases. |
| 7 Dec 2026 | Keep money, legal texts, new spend and go-live behind explicit Owner gates. Use the proposed numbers only for synthetic and sandbox cases while approvals are pending. | Record Owner responses in `ops/owner/OWNER_DECISIONS.md`. |

Engineering ADRs belong in Developer-owned `docs/DECISIONS.md`. A locked-stack change needs a linked Tech Lead acceptance before implementation.
