# Foundation and booking acceptance

| Work order | Review from the user’s entry point | Inspect |
| --- | --- | --- |
| WO-001 | From a clean clone, run the cloud script twice, check a clean Git status, start the app, and read the landing heading. | [Environment](ENVIRONMENT.md) · [Setup script](../scripts/cloud-setup.sh) |
| WO-002 | On PR #1, open the Actions run for the reviewed commit, inspect all six results and the final aggregate, and download the browser and Lighthouse artifacts. | [Workflow](../.github/workflows/bookey.yml) · [Test plan](TEST_PLAN.md) |
| WO-003 | At 360px and desktop, switch theme and activity, follow Explore venues and expand a venue using a keyboard. Inspect the original brand artwork, tappable company contacts, About, 404 and 500 pages. Read its synthetic rate. | [Screen evidence](../ops/evidence/S-01/README.md) · [Browser tests](../tests/e2e/landing.spec.ts) |
| WO-004 | Run the real database suite. Confirm approval/publication, staff assignment, denied escalation, foreign access, migration repeatability and the RLS inventory. | [Schema](../supabase/migrations/20261207000100_foundation.sql) · [Policy tests](../tests/db/rls.test.mjs) |
| WO-005 | Check the evidence index, sprint report and every relative document link. Separate later release gates from S-01 capabilities. | [Research](RESEARCH.md) · [Product](PRODUCT_SPEC.md) · [Decisions](DECISIONS.md) · [Architecture](ARCHITECTURE.md) |
| WO-006 | Race twelve independent connections for one resource. Confirm one winner, adjacent availability and rollback of a partially overlapping multi-slot claim. | [Inventory tests](../tests/db/inventory.test.mjs) |
| WO-007 | Exercise the ten-minute boundary, policy cut-off, price snapshot, scheduled worker, safe retries and atomic moves. | [Lifecycle tests](../tests/db/lifecycle.test.mjs) |
| WO-008 | Check own/foreign visibility, staff permissions, guest projection, private invalidations, direct DML denial and active-business enforcement under RLS. | [Tenant matrix](../tests/db/booking-access.test.mjs) |
| WO-009 | Repeat the race via the built HTTP routes, exercise both types of limits and independently inspect booking and RLS coverage. | [HTTP tests](../tests/integration/booking-http.test.mjs) · [Test plan](TEST_PLAN.md) |

### Release gates

S-01 is synthetic local/CI acceptance. The Tech Lead reviews the actual commit, evidence and green aggregate and owns the merge. After merge, the environment install script can point to `bash scripts/cloud-setup.sh` and the Tech Lead can verify main protection. S-04 requires an Owner screen review on staging. S-05 requires sandbox notification, amount, replay and reconciliation evidence. S-07 requires deployed acceptance, reviewed legal terms, an approved merchant, domain and spend decisions, and explicit permission for go-live. [Owner setup pack](../ops/owner/OWNER_SETUP_PACK.md) · [Owner decisions](../ops/owner/OWNER_DECISIONS.md)
