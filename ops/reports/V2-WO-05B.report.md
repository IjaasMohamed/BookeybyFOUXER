STATE: PARTIAL

# WO05B configuration checkpoint

PR28 implements the READY configuration scope on `sprint/S-04-configuration`. This first checkpoint contains additive schema, scoped configuration/gallery RPCs, exact LKR parsing and focused real-PostgreSQL tests. Booking/UI integration, full-span guest options, saved-component moves and final visual evidence remain in progress.

DONE
- Profile, coordinate, deposit-preference, gallery metadata and add-on relations have explicit constraints, grants and RLS; opaque gallery IDs resolve only within the fixed venue-media namespace.
- Configurable unit/hour and player/hour quote helper sums weighted integer rates and rounds once; fixed add-on lines reconcile separately with the service fee.
- New reservation policy columns preserve old rows as unknown; actual saved spans remain authoritative. New inserts snapshot slot/buffer/deposit policy.
- Configuration retains the global exclusive configuration gate before venue/resource gates. No hosted settings or data were changed.

TESTS
- Foundation run116 / [48814327595](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48814327595) at `16d14564f70a66cdf4be63ca2f9dbc6c0b1bb42b`: lint/typecheck, unit75, production build, HTTP30, owner4/calendar2/ticket4/portal1/guest2/public38 and Lighthouse passed. PostgreSQL reported 923 pass / 8 fail / 0 skip; aggregate Bookey CI failed.
- Corrective checkpoint checks: **NOT RUN at this edit**. The fixes extend the private-table role matrix, add a narrow portal media lookup wrapper, use empty owned DELETE authorization fixtures while retaining restrictive history/catalog FKs, and preserve previous-day overnight spill during hours edits.
- Lighthouse116: home99/search100, LCP778.8322/776.52095ms, CLS0. Exact-source Vercel `dpl_3M93qJjiKPmr4WZRQwLypWhz8UvZ` was READY; this proves build output, not hosted data-backed behavior.
- Added tests cover exact decimal conversion, the fixed pricing examples, tenant mutation denial, owner-only profile/catalog/deposit/gallery configuration, assigned schedule scope, overnight ranges, registration-document exclusion and saved-policy immutability.
- Existing migration inventory and public-table RLS matrix are extended explicitly. Earlier migration SQL is unchanged.
- Accepted base: PR27 at `dc820cfadeb9dbb3d2dc84fd5b35ded248863eef`, merged as `76d3c8e3d26c36cd31da140ffcc0b8a457a34b79`; run113 `48806494736` and merged-main run114 `48808499620` passed all seven jobs. These results do not validate this new patch.

EVIDENCE
- New screen captures: **NOT RUN**; no screenshot payload is published. Final WO05B uses the approved CI capture plus metadata-only repository index contract.
- Existing reports, images and the WO05A metadata-only index remain intact.

RISKS / REMAINING
- This is an intermediate backend checkpoint; new configured booking/guest/owner paths, duration-preserving moves, settings UI and gallery serving must be completed and tested before review.
- The new quote helper does not replace legacy quote callers in this checkpoint. The next migration connects explicit party/add-on intent while retaining legacy replay and cash behavior.
- Local dependency/browser execution is unavailable; GitHub CI is the authoritative execution environment. No unexecuted check is counted as passing.
- Real delivery configuration, hosted migrations, actual credentials, gateway collection and customer release remain separate gates.

OWNER ACTIONS
None for continued implementation. No hosted activation or screenshot publication is requested by this checkpoint.
