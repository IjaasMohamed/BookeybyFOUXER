STATE: READY_FOR_REVIEW

# WO-10A · Discovery, venue and guest booking

[Draft #50](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/50) · [Assignment](../sprints/V2-WO-10A.md) · [Ownership](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/50#issuecomment-7804644278) · [Review evidence](../evidence/S-07-discovery/README.md) · [Trace](../../docs/DISCOVERY.md)

Started from accepted main `8e0b38c`, scope `8e6a333`, then fast-forwarded through the Tech Lead acknowledgment `1926e95`. Tested source [`1f4c270bf72c31403787010aa97636196e0fa319`](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/1f4c270bf72c31403787010aa97636196e0fa319). The application is unchanged since that source. The CI correction below affects test capture encoding only. Review requires all seven [checks on the actual draft head](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/50/checks).

## DONE

- Matched public city/area and sport with time, party, unit count, prices, cancellation, facilities, rating, distance and opening filters. Added ordered list, grid, local map, recent sport history and account favourites.
- Kept canonical metadata independent of the exact booked unit. Server-rendered the approved gallery, rates, availability, reviews, Q&A and links. Checked withdrawal after warm-up.
- Added verified questions, tenant-only replies, audited moderation and revision conflicts. Reused the private details, scoped export and deletion contracts for supplied guest data.
- Reconciled a 10:00 second-court booking, refreshed server quote, late configuration edit, reload, explicit agreement, ticket, receipt, QR, calendar, sharing and desk check-in. The final fixture total is LKR 4,052.00.
- Moved initial checkout options into SSR after the first three mobile checkout runs produced median 70, 3837 ms LCP and 0.292 CLS. Kept polling, OTP, idempotency and transactional checks.

## TESTS

| Local command or suite | Result |
| --- | --- |
| Frozen install, copy, build, typecheck, lint | PASS · 418 required uses, 41 feedback bindings, 479 draft pairs |
| pnpm test | PASS · 88 tests in 18 files |
| pnpm test:db | PASS · 1492 including RLS, replay, rollback and independent claims |
| discovery-http and discovery-browser | PASS · 2 HTTP and 2 browser scenarios, 29 axe scans, 0 violations under the tested tags |
| pnpm e2e | PASS · 38 |
| Earlier regression · pnpm test:booking-http and guest, index, motion, terms and ticket browsers | PASS · 50 HTTP, 18 browser tests before the SSR change |
| scripts/discovery-performance.mjs · three mobile runs per populated route | PASS medians · results 99 / 939 ms / 0.014 CLS, venue 96 / 997 ms / 0, booking 99 / 974 ms / 0 |
| scripts/check-evidence.py | PASS · 1,617 internal links, 10,157 / 2,000,000 bytes for this directory, 11,178,672 bytes across sprints |

[Output tails](../evidence/S-07-discovery/checks.txt) · [All three measurement batches](../evidence/S-07-discovery/mobile.txt) · [Reviewed capture hashes](../evidence/S-07-discovery/captures.txt). The first DB matrix omitted the new table, and axe flagged pin labels. Both were corrected and rerun. The post-change batch concurrent with DB and browser workers missed the results score budget at 72. Isolated medians passed. One isolated checkout LCP reached 3244 ms.

## CI evidence correction

[First closeout](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/50048106229/job/154287868695) passed the configuration cases but failed the redacted evidence index. Subsequent browser steps were skipped. Reproduced locally with four passing cases and 60 images totalling 2,113,580 bytes against 1,900,000 allowed. Encoded the same masked PNG captures with the existing Sharp mozjpeg encoder. All four cases passed again, all 60 dimensions matched and the unmodified checker passed at 1,351,294 bytes. Scoped ESLint and typecheck passed. No raw captures added.

## RISKS

- The public gateway currently computes matching inventory before display pagination. Large-catalogue load, real GPS accuracy, human language review and real devices are NOT RUN. The map is a country overview. Missing points use the complete list. A new page requires a new explicit location request.
- Recent searches retain only sport IDs. No deal source is configured. The full booking reference is the check-in PIN. It does not authorize changes. A name is required on the selected-time journey. Legacy date-first booking retains optional name entry.
- WO-10B owns atomic group completion. Multiple units are comparison only. Separate claims cannot be presented as one group.
- Hosted database, Auth, Storage, Broadcast, provider delivery, paid services, real venue onboarding, gateway and publication are NOT RUN. No hosted changes or real messages.

## OWNER ACTIONS

None for local review. Screenshot publication, legal text, real rates and fees, provider activation and customer release remain separate decisions. Keep this draft open for Tech Lead review.
