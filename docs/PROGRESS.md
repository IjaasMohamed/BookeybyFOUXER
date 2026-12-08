# S-03 progress

- Done · WO-010 issued accounts and forced change. WO-011 adds atomic lifecycle, durable Auth reconciliation, oversight and disputes.
- Done · WO-012 adds scoped setup, private Storage policies and server-effective prices, durations and buffers.
- Done · WO-013 day, week, list, manual reservations, closures, check-in and scoped notifications.
- Next · WO-014 hosted preflight, CI and evidence. Staging bindings are pending.
- Resume · `git fetch origin sprint/S-03 && git switch sprint/S-03 && git merge --ff-only FETCH_HEAD`.
- Verify · `pnpm test:db && pnpm build && node --test tests/integration/portal-browser.test.mjs`.
