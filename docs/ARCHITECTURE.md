# Architecture

### Running foundation

Next.js App Router prerenders the English discovery route at `/`. The server validates a public, fictional catalogue with Zod. Native radio inputs, fragment links and details/summary disclosures work before hydration. CSS custom properties drive both themes and connect to Tailwind. The primary link adds a short Motion press effect on interaction. The bundled display and body fonts have Sinhala, Tamil and system fallbacks. The fictional featured court uses a compact thumbnail with its name and city on phones. Desktop keeps the wide photo. Mobile body text uses the system font. The approved SVG brand files retain their canvases. The contact, About and error pages share [company configuration](../src/config/company.ts) and a public footer.

The demo reads [public venue fixtures](../src/data/venues.json). A real guest-role query in the database tests checks every displayed venue, resource and price against the [seed](../tests/db/demo-seed.sql). All sample rows carry `is_demo=true`. The test harness explicitly loads its fixture outside the Supabase production seed path. Adding a private database row cannot change the public HTML. Replacing the demo with an RLS-filtered server query belongs to discovery integration.

### PostgreSQL boundary

| Relation | Identity and invariant |
| --- | --- |
| `businesses` | Approval is pending, approved or suspended. Only an explicitly registered platform admin can change it through the API. |
| `business_members` | One owner/staff role per Auth identity and business, enforced by a foreign key. Supabase supplies the verified user UUID through `auth.uid()`. |
| `venues` | A venue belongs to one business. Public visibility requires both publication and business approval. |
| `staff_venues` | Composite foreign keys require a staff membership and venue in the same business. Each assignment has its own scheduling permission. |
| `resources` | Courts, PCs, console stations and rooms have a stable ID and listing flag. |
| `opening_hours`, `price_rules` | Each row references one resource, venue and business together. Recurring weekday hours use Asia/Colombo wall time. Effective price instants use `timestamptz` and amounts use integer LKR minor units. |
| `platform_admins` | Trusted provisioning owns the explicit allowlist. API roles have no write grant. |

Every application relation enables RLS. Guests and customers can read the approved published hierarchy. Staff get private reads only inside assigned venues and change hours only when granted. Owners manage their venues, resources, hours and prices. The Super Admin can approve/suspend businesses, manage membership and oversee inventory. Fixed-search-path predicates in a private schema read membership without recursive policies. Column grants prevent moving established inventory between tenants. A new public table fails CI until it enables RLS and joins the test matrix.

### Allocation contract for S-02

Keep `resources.id` as the contention key. Resolve each requested local date, duration and applicable rule on the server, then snapshot both integer price components and policy. Store UTC instants in a half-open `tstzrange`. One transactional writer and a PostgreSQL exclusion constraint must cover active holds, confirmed reservations, manual walk-ins and closures. Adjacent ranges may coexist. Overlap fails, and all slots in a request commit or roll back together. Rescheduling retains the original allocation on failure. Once bookings reference inventory, preserve historical resources and snapshots through archival or restricted deletion.

S-02 must prove boundaries with independent database clients, including expiry versus confirmation and N competing allocations. S-01 provides the relationships and authorization harness. It contains no booking writer or payment endpoint. See the [migration](../supabase/migrations/20261207000100_foundation.sql) and [identity references](../supabase/migrations/20261207000200_auth_membership.sql) and [S-02 work orders](../ops/sprints/S-02.md).

### Planned integration

Guest booking will use a manage link. The Owner issues the sole admin identity, and businesses receive server-provisioned accounts. FOUXER suspension must close DB access even with an unexpired JWT. AD3–AD5 lifecycle and invoicing remain planned. Supabase Auth will own account identity, Realtime will deliver scoped calendar updates and Storage will protect registration documents. A server adapter will verify PayHere notifications and an append-only ledger will reconcile fees and refunds. The browser may request a quote or display a return status. Only verified server/DB transitions may confirm a reservation or post money. PR CI uses a disposable PostgreSQL service and synthetic data. Staging and live settings have separate credentials and approval gates.
