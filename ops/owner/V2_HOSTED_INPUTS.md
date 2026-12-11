# Hosted inputs and verified setup gaps

Updated11December2026. Development continues with synthetic fixtures and explicit unavailable integration states. The gateway was deferred by the later WO03 direction; the earlier PayHere activation proposal and bootstrap financial amounts are not live configuration.

[Protected hosted execution plan](V2_HOSTED_EXECUTION_PLAN.md) · [Current release scope](../sprints/V2-WO-10.md)

| Input | Verified state | Required before its actual hosted flow |
| --- | --- | --- |
| Existing project | Bookey Supabase is active; history ends at014; Vercel builds Git previews | Exact reviewed forward suffix, preserved migration versions and protected preview SHA |
| Runtime bindings | Two browser-safe Supabase settings now exist, Preview-only on staging/bookey-verified-20261211; server bindings remain absent | Project URL/publishable key, separate restricted TLS booking/portal logins and server-only booking secret; Auth/Storage secret only for the reviewed server adapter |
| Administrator | No Auth user or platform-admin row was present | An actual Owner-authorized verified Auth identity for the singleton bootstrap; no fabricated password or direct Auth-table insertion |
| Guest delivery | Local MockMailbox cannot run on Vercel; external Preview adapter was merged in PR24 but is unconfigured; route-boundary tests remain under review | Accepted route/provider tests, one authorized controlled recipient, verified sender and restricted temporary provider key if the chosen transport needs one |
| Synthetic role verification | No issued hosted test accounts observed | Two disjoint DEMO tenants/accounts and assigned staff created through the actual application, with private credentials |
| Payments and financial terms | Gateway deferred; pay-at-venue mode defaults OFF | Explicit configured fee/venue policy and trusted business opt-in for a real tenant; tests use named synthetic values and offline records |
| Legal, merchant identity and real content | Final published versions and real partner details are not established by fixtures | Exact approved text and authentic owner-supplied details; omit unknown facts |
| Runner | Windows commands work; the existing checkout is stale and a fresh clone failed DNS. No trusted private hosted bindings are configured; hosted execution is NOT RUN | A trusted execution path with private bindings for migration/backup/restore and deployed browser checks |

Read-only project inspection can proceed. Reuse authorization already given for code publication and ordinary reversible development; do not ask for it again. Before a hosted mutation, make the exact project/SHA/operations and cleanup concrete in the execution plan and confirm they fit the recorded authorization. Ask only for a genuinely missing decision or access, with its specific consequence. Do not run a reset, seed or generic disposable-database suite against Bookey. Customer-facing release, new spend and real money retain their distinct decision boundaries.
