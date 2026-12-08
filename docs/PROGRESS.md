# S-04 progress

- Done · V2 Work Order 1 adds ten sports, owner assignment, public destination/sport search and a synthetic preview path.
- Evidence · PostgreSQL clean install and populated upgrade, RLS, booking regressions, owner-to-guest browser journey and theme captures. [Sprint report](../ops/reports/S-04.report.md).
- Review · Existing draft PR #11. After review, verify hosted history before applying migration `20261208001500`. Publication awaits Owner approval.
- Hosted · Phase 0 records the enabled Auth hook. Real token issuance/refresh, Storage and Broadcast transport remain outstanding.
- Resume · `git fetch origin sprint/S-04 && git switch sprint/S-04 && git merge --ff-only FETCH_HEAD`
- Verify · `pnpm test:db && pnpm build && node --test tests/integration/portal-browser.test.mjs && pnpm e2e`
