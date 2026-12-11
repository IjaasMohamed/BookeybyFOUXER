# Hosted inputs and verified setup gaps

Updated 12 December 2026, Sri Lanka. Development continues with synthetic fixtures and explicit unavailable integration states. The gateway was deferred by the later WO03 direction; the earlier PayHere activation proposal and bootstrap financial amounts are not live configuration.

[Protected hosted execution plan](V2_HOSTED_EXECUTION_PLAN.md) · [Current release scope](../sprints/V2-WO-10.md)

| Input | Verified state | Required before its actual hosted flow |
| --- | --- | --- |
| Existing project | Twelve hosted versions through `20261208001400`. Read-only counts on 12 December found one confirmed Auth user, one DEMO business, zero non-DEMO businesses and zero venues belonging to non-DEMO businesses | Pin the protected preview and compare the reviewed source with the hosted history immediately before applying any forward migrations |
| Runtime bindings | Two browser-safe Supabase settings now exist, Preview-only on staging/bookey-verified-20261211; server bindings remain absent | Project URL/publishable key, separate restricted TLS booking/portal logins and server-only booking secret; Auth/Storage secret only for the reviewed server adapter |
| Administrator | The Owner designated the administrator address privately. A normalized lookup found zero matching Auth identities and zero platform administrators | Verify ownership of the designated identity in Bookey Auth, then use the [singleton bootstrap](../../docs/PLATFORM_ADMIN.md). Keep the address, account identifier and verification material private |
| Guest delivery | PR27’s accepted unit and HTTP fixtures exercised the preview adapter and resend cooldown. Real delivery is NOT RUN | One authorized controlled recipient, confirmed sender-domain access and a dedicated domain-restricted sending key with a verified revocation path |
| Synthetic role verification | No issued hosted test accounts observed | Two disjoint DEMO tenants/accounts and assigned staff created through the actual application, with private credentials |
| Payments and financial terms | Gateway deferred; pay-at-venue mode defaults OFF | Explicit configured fee/venue policy and trusted business opt-in for a real tenant; tests use named synthetic values and offline records |
| Legal, merchant identity and real content | Final published versions and real partner details are not established by fixtures | Exact approved text and authentic owner-supplied details; omit unknown facts |
| Runner and backup | The reviewed application and merged main `5c3fae2` have the same tree. A disposable PostgreSQL 18.6 backup restored 31 relations and 97 synthetic rows. Backup and restore of the hosted project are **NOT RUN** | A private runner connected to the existing project using verified TLS, private backup storage and a separate disposable restore target. Compare versions, data, grants and constraints before the first hosted change |

Read-only project inspection can proceed. Reuse authorization already given for code publication and ordinary reversible development; do not ask for it again. Before a hosted mutation, make the exact project/SHA/operations and cleanup concrete in the execution plan and confirm they fit the recorded authorization. Ask only for a genuinely missing decision or access, with its specific consequence. Do not run a reset, seed or generic disposable-database suite against Bookey. Customer-facing release, new spend and real money retain their distinct decision boundaries.
