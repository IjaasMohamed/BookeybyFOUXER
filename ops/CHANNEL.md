# Delivery channels

## Bootstrap on 7 December 2026

These six commands ran in the Tech Lead's Windows PowerShell session. The cloud Developer probes its own checkout separately.

| Command | Exit | Result |
| --- | ---: | --- |
| `git --version` | 0 | `git version 2.56.1.windows.2` |
| `gh --version` | 1 | PowerShell could not find `gh`. |
| `gh auth status` | 1 | The executable was unavailable. Local CLI sign-in is unverified. |
| `node -v` | 0 | `v26.13.0` |
| `codex --version` | 1 | PowerShell could not find `codex`. |
| `codex cloud --help` | 1 | The executable was unavailable. No flags were inferred. |

`git init -b main` succeeded in the local project root. Adding the requested HTTPS origin failed because the session could not lock `.git/config`. A second check found an unborn local main and no configured remote. WinGet could not start in this shell and the local shell could not resolve api.github.com. These observations apply only to the local shell.

## GitHub and the published cloud environment

The Owner's Codex screenshot shows **Environment published**, **Start a chat**, the repository `IjaasMohamed/BookeybyFOUXER` and the onboarding result for `main`. Onboarding reported a successful read from GitHub. The configuration listing was unavailable from this Tech Lead thread. Successful dependency installation, cloud writes, PR creation by the Developer and running tests need their own evidence.

The authenticated GitHub connection identified the Owner account, a public repository with default branch name `main`, and pull, push and admin permission. Its initial branch and PR listings were empty. The Tech Lead uses this authenticated connection to publish the delivery files, check PRs and attach evidence whenever local GitHub CLI access is unavailable.

| Route | How to verify it |
| --- | --- |
| A. GitHub draft sprint PR | Record the comment URL when dispatched. A reaction, task link, Developer report or implementation commit establishes uptake. The comment alone proves only dispatch. |
| B. Codex cloud CLI | Check `codex cloud --help` on an available authenticated terminal before using real flags. Locally unavailable at bootstrap. |
| C. Published environment | Open **BookeybyFOUXER** and use **Start a chat** or continue the existing Developer cloud chat. Point it at the same sprint branch and existing PR. Reuse ongoing work. |

The Tech Lead records dispatch, acknowledgement and monitor state on the sprint board. GitHub branch heads, pull requests and CI are the shared source of truth. The original Windows sign-in workaround is unnecessary for the GitHub connection used here.

## S-01 actual launch

- **VERIFIED.** The [bootstrap commit](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/5c38dbc1dd3570d7da669b799ced3f46af9934f6) is on main. [Draft PR #1](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/1) targets main from `sprint/S-01`. The five work orders are readable on that branch.
- **VERIFIED.** The [channel A request](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/1#issuecomment-7478907900) was posted on 7 December at 15:49 Asia/Colombo. The [GitHub Codex bot](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/1#issuecomment-7478910930) replied that it needed an environment for this repository. This response declined dispatch. The Owner's screenshot independently shows the published environment. The precise cause of the mismatch is unverified.
- **Channel B.** Local `codex` is unavailable. **Channel C.** The Owner received the prompt below for the published environment. Open the existing Developer cloud chat or select **BookeybyFOUXER → Start a chat**. Use PR #1 once. Look for a task link or implementation commit before claiming execution.
- **Monitoring.** The in-thread scheduler returned an error on creation and on requesting a setup card. No active 15-minute schedule could be verified. The Owner can configure the same thread once using step 10 of the [setup pack](owner/OWNER_SETUP_PACK.md). A later Tech Lead should verify the saved schedule before relying on unattended delivery.

```text
ROLE: DEVELOPER. In IjaasMohamed/BookeybyFOUXER, fetch and check out sprint/S-01 for PR #1. Read AGENTS.md and ops/PROTOCOL.md. Implement WO-001 through WO-005 in ops/sprints/S-01.md. Run the tests, mark anything unrun as NOT RUN, push your work to the same branch, and finish with ops/reports/S-01.report.md. Leave the PR unmerged.
```

## Direct delivery continuation · 11 December 2026

The Owner requested direct Tech Lead/Developer completion and explicitly approved publishing Bookey development code/tests to this public repository after automatic approval review rejected the initial source upload. The Developer agent is active; do not dispatch a duplicate cloud worker.

The recovered source is `C:/workspace/Bookey-development`; the original desktop bootstrap checkout remains preserved. GitHub publication and Actions are working. Local dependency installation and loopback database connections were restricted. A later environment refresh stopped process launch at sandbox preparation because `/workspace` was represented as an invalid Windows permission path. Continue through GitHub while that environment is unavailable; never claim local execution. Native PostgreSQL initialized earlier but no application SQL ran locally; its disposable server was stopped.

PRs #16/#17 merged delivery documents. PR #18 merged externally at `a16a51e`, with green main run 48757998100. The Tech Lead accepted WO-03 continuation [PR #21](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/21) at `5282bcc6e43f03591be7ef72a4ae26be3999bfb5`, merged as `3af2f2d5ba7041095c95870e3846c469b1204d5e`, after exact-head CI and inspection of all eight captures. Main run 48763892735 passed. The separate review-only PR #20 remains preserved; its QR-to-desk scenario is included in accepted WO-03.

Continue the same Developer on `sprint/S-04-calendar` under [WO-04](sprints/V2-WO-04.md). Next scope and the board are published before dispatch; no duplicate worker is needed. Hosted verification, real provider delivery and release acceptance remain outstanding; no hosted changes or customer launch were performed in this continuation. Monitor and review in this active thread; no background schedule has been verified.

## WO04 acceptance and WO05A continuation · 11 December 2026

The Tech Lead accepted PR22 at `eb89dda2c240d3349e521b5c44fc83e7a16eaab7` after all seven checks in run48772426172, raw-log verification and exact-byte comparison of all eight inspected captures. Squash merge `d460e1cb643ffe2d79140cf3d16a226223cf5549` has the identical reviewed tree. Its main run48773269003 passed before WO05A dispatch. External PR20 was merged by the Owner account as0fc723ab with an unchanged tree; duplicate proposal PR23 contains the already accepted WO03 head. Coordination comments preserve these branches and identify the active continuation.

Read-only hosting inspection confirmed the existing Bookey Supabase database is active and still migrated through014, with RLS on all18 observed application tables. Vercel's existing project automatically builds Git previews; f108bca was READY and its home returned HTTP200, but the results page reported live inventory unavailable. No hosted database/configuration mutation or manual activation was performed. See the dated [WO10 checkpoint](sprints/V2-WO-10.md#read-only-hosting-checkpoint--11-december-2026); an automatic preview is not functional hosted acceptance.

Continue the same Developer on `sprint/S-04-owner-operations` for [WO05 slice A](sprints/V2-WO-05.md), then review configuration as slice B. The full owner directive remains in force. Existing publishing authorization persists; do not ask again for ordinary approved development. Screenshot publication briefly paused at automatic review, then the identical upload succeeded after evidence established its low-risk synthetic CI origin; no workaround or new user permission was used.

## Current coordination and environment checkpoint · 11 December 2026

The selected Windows environment is unavailable. GitHub and CI remain usable; no current local execution or development-PC synchronization is claimed. Continue the existing Developer directly.

WO05A d2867ad7 passed run48788724817: PostgreSQL894, unit47, HTTP18, owner4, calendar2, ticket/QR3, portal1, guest2 and public38. Root read actual logs, verified Lighthouse99/100 and inspected all32 captures. Their public repository upload was rejected twice by automatic review; the second rejection explicitly requires screenshot-specific Owner approval. Uploads stopped without an alternate route. The prior paragraph's resolved screenshot checkpoint concerns WO04, not this new blocker.

Read-only recheck found external PR23/24 merges at13:09–13:10Z, leaving main a7943efe with failed calendar focus run48789357506. The Developer is integrating main into PR26, preserving both parents, retaining the tested focus fix and adding Preview-email route-boundary tests. WO05B remains preparation-only until healthy combined source/main and completion of the current review. [Durable review checkpoint](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/26#issuecomment-7621832149).

The earlier protected Preview configuration is recorded in [the hosted plan](owner/V2_HOSTED_EXECUTION_PLAN.md). Two browser-safe branch settings were added; hosted database/Auth/Storage operations and actual booking verification were not performed.

## PR25 resume and continued delivery · 11 December 2026

The existing Developer resumed the Owner-prioritized PR25; no duplicate worker was launched. Head3215 failed the unclosed GuestHold fragment. Root checked main d955 before edits; Developer published82a and1233, preserving PR26 behavior. Root independently inspected exact1233 source, every CI job and separate Vercel logs/status, then squash-merged as64ad53d. [Acceptance](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/25#issuecomment-7623855127).

Windows PowerShell commands are available again, but the original checkout is stale and remains untouched. An isolated GitHub clone failed DNS. The Node helper failed to initialize because a usable CODEX_CLI_PATH was unavailable; an artifact download through PowerShell also failed. No local dependency/build/test pass is claimed. Exact-source CI remains the verified execution route. The protected hosted runner and private bindings remain unconfigured.

Continue the same Developer on the next explicit work order only after main checks pass. The ff3 checkpoint remains preserved and is selectively carried forward; no whole-tree overwrite of the accepted PR25 source and no screenshot-publication retry.

Main run48804321251 at64ad53d subsequently passed all seven checks. Root is creating the checked `sprint/S-04-owner-review` draft PR and continuing the existing Developer against `ops/sprints/V2-WO-05A-CLOSEOUT.md`; no new cloud-agent launch is posted. The PR discussion records the dispatch and exact integration candidate.

## WO05A acceptance and configuration preparation · 11 December 2026

Root independently reviewed PR27 head dc820cf, its exact green run48806494736, Vercel deployment dpl_6LbavHbBTP6nHfJYjHjnTAwgejL4 and the32-capture metadata index, then accepted it in comment7624492130. GitHub read-back records merged76d3c8e with two parents and tree3ed6b700, exactly the reviewed tree. The merge request specified squash but the observed result is a regular merge; preserve that history and report the observed result.

The existing Developer is preparing WO05B against this accepted source. Main run48808499620 is now verified green, including the raw browser and aggregate results. Configuration is dispatched on its named branch; the subsequent PR discussion records the exact branch/head handoff. No duplicate worker or Owner rerun request is needed.

## Configuration acceptance and new-business work order · 12 December 2026, Sri Lanka

[PR #28](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/28) was accepted at `a7d7c4311c170e47b63b42a2957974219334b142` and merged as `a4a2d2f24f60010030eefd18839ded958263c23b`. [Reviewed CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48866596463) and [merged-main CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48869165880) each passed all seven jobs. [Vercel preview](https://bookey-khxkwzu3r-ijaas-projects.vercel.app) built the reviewed source. Fixture coverage included 75 unit tests, 977 PostgreSQL checks, 39 HTTP cases, the configuration and booking browser journeys, and Lighthouse. The 60 original screenshots were visually reviewed and their [text index](evidence/S-04-configuration/README.md) verified.

The authorized Developer continues on the new-business onboarding work in 06A-1. Use one implementation PR on the named branch. The private hosted rehearsal and real inbox delivery are NOT RUN.

[PR #29](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/29) opened in draft from `0322ea989d985a469f620ae2ceea78ba4d8ed48c`, based on accepted main `a4a2d2f24f60010030eefd18839ded958263c23b`. The Tech Lead [dispatched the order](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/29#issuecomment-7634178974) and the existing Developer [acknowledged it](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/29#issuecomment-7634200659). The pre-fix venue had zero available of 20 intervals in the disposable rehearsal. The implementation and its exact-source tests are now in progress.

## Venue activation merge and invoice handoff · 12 December 2026, Sri Lanka

[PR #29](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/29) merged at `5c3fae28bef1dd4e52a5fb22355e16a26ac7441b` with the reviewed file tree. All seven jobs passed on [merged main](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48880375004). See the [report/evidence discrepancy and fee-save follow-up](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/29#issuecomment-7636706208).

The invoice ref and open PR listing were empty before preparation. The Tech Lead prepared the work order at `e4f399bd3f5ef8eea228865a635ab7e6bb2d7691` and used the existing [draft PR #30](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/30) for `sprint/S-05-invoices`. The existing Developer's [single handoff](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/30#issuecomment-7636647984) is the coordination point. A Developer reply, task link or implementation commit establishes uptake. At dispatch this branch contained scope and preflight documentation. The [hosted plan](owner/V2_HOSTED_EXECUTION_PLAN.md) records the live ledger comparison, deployment sources and first private-runner prerequisite. The protected hosted journey is NOT RUN.

## Invoice merge and visual repair · 12 December 2026, Sri Lanka

The existing [Developer acknowledged](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/30#issuecomment-7636974670) and delivered the 06A-1 reporting closeout and the invoice feature on PR #30. Frozen `9399169` passed [all seven jobs](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48912757174). After independent inspection of all 32 screenshots and four paper samples, the [visual review](https://linear.app/fouxer/issue/FOU-13/bookey-first-real-venue-and-customer-booking-pilot#comment-9772af0d-0c9b-46c8-b985-b4647ede973f) required a readable mobile layout and corrected masks. PR #30 merged externally as `eddff0bb89261cb2faf3bd890a64d73a2d9d9f38`; its tree matches the frozen head. Continue the same invoice order in one follow-up from green main, with the [bounded mobile scope](sprints/V2-WO-06A-2-MOBILE.md). The first new capture must use the corrected redaction. [Main CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48946673422) · [Merge reconciliation](https://linear.app/fouxer/issue/FOU-13/bookey-first-real-venue-and-customer-booking-pilot#comment-f46d9ab6-3112-4de3-9d7e-f1936595c9c1)

## Invoice acceptance and settlement handoff · 12 December 2026

The existing published Developer took sole ownership of [PR #31](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/31). The first desktop print checks found split currency and a wrapped quantity heading. The Developer corrected both. The Tech Lead independently downloaded the safe archives, checked all hashes, reviewed the screens at native width and rendered all four A4 pages. [Submitted-head acceptance](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/31#issuecomment-7648553256) · [Confirmed merge](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/97be160fb640857b71b9c1b660eb67e0d6f83ed0) · [Merged-main run](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48956099832)

Use `sprint/S-05-settlement` and [WO-06A-3](sprints/V2-WO-06A-3.md) with the same published Developer. The Tech Lead created [draft PR #32](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/32) and [posted the single handoff](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/32#issuecomment-7649089523). The same published Developer [acknowledged sole ownership and confirmed the canonical remote](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/32#issuecomment-7649101820). The initial commit contains the work order and delivery records. This slice covers records of offline subscription settlement and configured due/grace behavior. Every transfer and provider outcome used in CI is synthetic. The read-only protected onboarding preflight continues on the pinned earlier source.

## Settlement accepted and venue fee recovery · 12 December 2026

The Tech Lead [accepted the frozen settlement submission](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/32#issuecomment-7650309631) and verified [green merged main](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48964324210) on `15b4a3462e7c9e7c8fcced0fa36fa93a17d42eb4`. GitHub created a two-parent merge with the submitted tree. The [fee-loss finding](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/29#issuecomment-7649285260) has a single [bounded next work order](sprints/V2-WO-06A-1-FEE-RETRY.md) on `sprint/S-05-fee-recovery`. Continue with the existing published Developer. The [parent accounting notice and reconciliation](sprints/V2-WO-06A-CLOSEOUT.md) remain queued.

The existing Developer [acknowledged sole ownership and confirmed the canonical remote](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/33#issuecomment-7650360849) for [PR #33](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/33) after the [single dispatch](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/33#issuecomment-7650326035).

## Fee recovery accepted and accounting closeout · 12 December 2026

The Tech Lead accepted `ee5064f` and confirmed all seven merged-main jobs on `a020d9e8e6eff6a8cd638398a54db3368f8aa424`. GitHub recorded a two-parent merge with the submitted tree. The next work order for the existing Developer is [06A parent closeout](sprints/V2-WO-06A-CLOSEOUT.md), on `sprint/S-05-accounting-closeout`. [Acceptance](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/33#issuecomment-7652209999) · [Main checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48977949911)

The Tech Lead [dispatched this order](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/34#issuecomment-7652361764) through [PR #34](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/34). The PR service returned its environment-setup notice, so the same existing published Developer received the original work order in its verified thread and [acknowledged sole ownership](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/34#issuecomment-7652376386).

## Accounting accepted and business access prepared · 12 December 2026

[PR #34](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/34#issuecomment-7653102859) closed the three review findings on `8365137`. The seven required jobs passed there and on squash-merged main `c6f188537216515067760eb4c13291c79cdfe614`, with the same Git tree. The next implementation scope for the single published Developer is [06B-1 business access](sprints/V2-WO-06B-1.md) on `sprint/S-05-business-access`. The prior synthetic restore operation is recorded on [PR #29](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/29#issuecomment-7653797427). [Main CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48986619229)

The Tech Lead [posted one implementation handoff](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/35#issuecomment-7653946277). The integration returned its environment-setup notice, so the same published Developer received the handoff in its existing thread after its [disposable managed-service restore](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/29#issuecomment-7653967590) finished. It [confirmed the canonical remote and sole ownership](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/35#issuecomment-7654002422). GitHub briefly marked the scope-only PR ready for review. The Tech Lead returned it to draft until the application, executed checks and evidence are submitted.

## Business roles accepted and platform work prepared · 12 December 2026

The [submitted revision](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/35#issuecomment-7655330574) closed the three review findings and passed seven checks. GitHub produced a two-parent merge `5dfdfccdb317db18782e4a05ca0f668cd18914f7` with the same Git tree. The [merged-main checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48995910055) passed. [Platform Finance, Support and read-only business view](sprints/V2-WO-06B-2.md) is the next single assignment for the same published Developer on `sprint/S-05-platform-access`.

## Platform roles accepted and controls prepared

The [single assignment](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/36#issuecomment-7655574610) was [acknowledged by the existing Developer](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/36#issuecomment-7655652307). The first submitted build failed the venue registration browser test. The corrected registration form retained the full fictional booking and matching QR assertions. A [second review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/36#issuecomment-7656517842) found two read-only view failures. Their [independent acceptance](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/36#issuecomment-7657060935) includes the open-tab target switch and keyboard exit while the calendar is unavailable. All seven checks passed on submitted `4e2c0ec` and squash-merged [main `0c21777`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49007746177), with tree parity. The next single work order is [WO-06B-3](sprints/V2-WO-06B-3.md) on `sprint/S-05-platform-controls`.

The Tech Lead posted [one work order](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/37#issuecomment-7657351904) on [PR #37](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/37). The PR integration returned its environment setup notice. The existing published Developer [verified the remote, green base, branch and sole ownership](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/37#issuecomment-7657428302) and is working on the same assignment. The MFA order is still a draft.

## Platform controls accepted and authenticator work prepared

The [first review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/37#issuecomment-7657902357) reproduced two announcement observer failures. A [third finding](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/37#issuecomment-7657971548) showed a guest could not reselect after a definitive moderation rejection. The [corrected review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/37#issuecomment-7658417145) verified recovery, the continuously open workspace, and same-ticket staff check-in while the listing remained held. The reviewed and merged trees match. [Main CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49016966824)

The next work order for the existing Developer is [WO-06B-4](sprints/V2-WO-06B-4.md) on `sprint/S-05-authenticator`.

Ijaas confirmed full-product delivery before any showcase. The existing Developer continues through the approved work orders, with independent review on each submitted revision. Private hosted rehearsal runs in parallel when its prerequisites are available. [Owner direction](https://linear.app/fouxer/issue/FOU-13/bookey-first-real-venue-and-customer-booking-pilot#comment-9549c7cd-8d36-484e-af88-93a54c83057d)

The Tech Lead [dispatched WO-06B-4](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/38#issuecomment-7658764109) on draft [PR #38](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/38). GitHub’s implementation integration returned its environment setup notice. The existing published Bookey Developer [confirmed the canonical remote, base and sole assignment](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/38#issuecomment-7658788534) on this branch.

## Governance accepted and customer accounts ready · 13 December 2026

The same Developer corrected the five findings from #38 in draft #39 on the existing sprint branch. The reviewed head was `21cbe395bbb23fca4ca8e38e52122572b9cb77b1`. GitHub created the two-parent main commit `50a27b86f930acb25c9283b6f4fe2be108efdf1c` during independent review. Both trees are `2b9386c9041bc27f5f44335ddb95b9feafba090b`. Seven jobs passed on each revision. [Review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/39#issuecomment-7667670237) · [Submitted run](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49024842913) · [Main run](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49078207338)

The next work order is [WO-07A](sprints/V2-WO-07A.md) on `sprint/S-06-customer-account`. The protected 024 rehearsal continues on its own documented prerequisites.

The Tech Lead [dispatched WO-07A](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/40#issuecomment-7667952339) on draft [PR #40](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/40). The GitHub implementation integration requested environment setup. The same published Developer [acknowledged sole ownership](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/40#issuecomment-7667975998) after verifying the canonical fetch and push remote, scope `e769b008f174cbdac71dd5c4b8b65049bbdfea6f` and healthy base `50a27b8`.

## Customer accounts and reviews · 16 December 2026

The existing Developer corrected the [three recovery paths](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/40#issuecomment-7668498239) in four commits ending at `59e6dd1f89fe71ace9022fb8a3298c66a57ae426`. GitHub merged that revision as `b304981accdc23ca200cede7df9254a11c0ba0a2` before the independent verdict. Both trees are `401e78613d8b8ee4ec70baf2f8b45f5814d36ddd`. The Tech Lead checked recovery with a lost provider reply, receipt privacy and guest or new-account choice across tabs. All seven jobs passed on each revision. [Review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/40#issuecomment-7770048397) · [Submitted checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49084986714) · [Main checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49290649932)

The next assignment is [WO-07B](sprints/V2-WO-07B.md) on `sprint/S-06-reviews-league`. Production remains at `380a823`. The protected `20b0213` rehearsal requires the private source backup and isolated restore described in the [hosted plan](owner/V2_HOSTED_EXECUTION_PLAN.md).

The Tech Lead posted [the single handoff](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/41#issuecomment-7770073696) on draft [PR #41](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/41) and routed it to the same published Developer. The Developer [acknowledged sole ownership](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/41#issuecomment-7770183963) on `sprint/S-06-reviews-league` from verified main `b304981` and scope `d59a845`. For the synthetic test only, the Developer proposed 10 points per qualifying completed visit and thresholds of 0, 10, 20, 30 and 40. The Tech Lead checked the expected balances against the proposed example. The LKR 50 fee return and LKR 750 partial venue return each leave 10 points. Returning the last LKR 1,500 of the venue amount brings the balance to zero. Replaying the event leaves it at zero. Actual execution evidence is pending. The live programme stays disabled.

## Verified reviews and analytics · 16 December 2026

[PR #41](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/41) merged only six operations documents. The same Developer carried the implementation into [PR #42](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/42) without restarting. The first run exceeded the configuration image limit. At `a17dc56` only the image encoding and documentation changed after the initial submission. The first runner could not install Chromium. A retry on that commit passed with 60 images totaling 1,774,758 bytes under the original limit.

The Tech Lead accepted [WO-07B](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/42#issuecomment-7771883203) on submitted `a17dc56` and merged `ee06194`. Both revisions have the same tree and seven successful checks. Verified reviews, venue replies and customer histories passed independent review. Synthetic League accounting passed with one award and one reversal. Commercial benefits stay disabled. Independent three-venue checks covered staff reassignment and review visibility. The fee return, partial venue return, final return and concurrent retries produced the expected balances of 10, 10, 10, 0 and 0 including the initial award. [Independent verdict](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/42#issuecomment-7771883203) · [Submitted checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49800047294/attempts/2) · [Main checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49804743053)

[WO-08A](sprints/V2-WO-08A.md) uses `sprint/S-06-analytics` from `ee0619409e8331d60b771534046eb8c2c8044900`. The Tech Lead [dispatched WO-08A](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/44#issuecomment-7772464551) on [the draft PR](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/44). The same Developer [acknowledged sole ownership](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/44#issuecomment-7772517299) after checking the app repository, base and assignment. The Developer must publish the metric dictionary before implementation. Continue with one Developer and synthetic providers. Keep hosted verification last, the gateway deferred and customer publication off.

## Analytics acceptance and notifications · 17 December 2026

WO-08A passed independent review at `cde4c4de` and merged as `87bd1e8b`. All seven jobs passed on both. The integrated revision combines the submitted implementation with the four [accepted Windows test corrections](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/43#issuecomment-7795125885). The Tech Lead checked all 802 files in tree `3fbf5620f961d887f69428c0e5596b8f175ed8d8`. Four distinct bookings reconciled to 360 of 3,120 available minutes overall and 360 of 1,560 when filtered. The partially reversed invoice showed 85.71% collected and LKR 500 outstanding. Independently verified three pairs of downloads, the 31-day leap-year case, and loss of download rights after a role change. [Verdict](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/44#issuecomment-7795151547) · [Submitted checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49812945984) · [Main checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49975553413)

[WO-08B](sprints/V2-WO-08B.md) uses `sprint/S-06-notifications` from `87bd1e8be6630aa67cfcc503390079b4b17dc006`. The Tech Lead posted [one handoff](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/45#issuecomment-7795423625) on [the draft PR](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/45). The existing Developer [confirmed sole ownership](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/45#issuecomment-7795499112). Use a single Developer for the transactional messages, support and content flows. Hosted release checks remain separate and last. Keep the gateway deferred.

## Notifications and support acceptance · 17 December 2026

WO-08B passed independent review at `26a62703` and merged as `4cb141d0`. All seven checks passed on both revisions. The reviewed and integrated files share tree `b7988a191032f7642ff80cd30143023761b81e0e`. The [initial review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/45#issuecomment-7796098555) found that a paid move and cancellation lacked offline refund notices. The replacement revision preserved the booking history, showed the current amount only to the claimant and authorized owner, and suppressed obsolete notices after settlement. The original run was cancelled during browser checks. Independent review also verified lost acknowledgement recovery, consent withdrawal, assignment changes, private notes, announcement expiry and restricted publication on disposable services. Live sends remain unverified. [Verdict](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/45#issuecomment-7796595295) · [Merged review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/45#issuecomment-7797007652) · [Submitted checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49983988058) · [Main checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49986932950)

[WO-08C](sprints/V2-WO-08C.md) starts from `4cb141d068fda8f82d93bbeb2a74708b5c5b837a` on `sprint/S-06-motion`. The Tech Lead posted [one handoff](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/46#issuecomment-7797016821) on [the draft PR](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/46). The existing Developer [confirmed sole ownership](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/46#issuecomment-7797049561). One Developer owns the original sport effects, operational feedback and performance comparison. Hosted verification stays last, real programme benefits remain disabled and the gateway stays deferred.

## Motion acceptance and localization · 17 December 2026

WO-08C passed independent review at `85f1c152` and merged as `3ed805ae`. All seven checks passed on both revisions. The reviewed and integrated files share tree `c324b607094210f698ec1caa903fa1362e4883dc`. [PR #46](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/46#issuecomment-7797633234) contained seven operations files only. The Developer kept the same branch for #47. The [first review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/47#issuecomment-7797811563) found a Windows replay failure. After the import fix, all nine Windows measurements passed. Each route scored 99 at the median, with zero layout shift. On the owner login reload, layout shift fell from 0.408978 to zero. An interrupted effect download left one booking, a stable quote and a recoverable ticket. The same animation paused and resumed at 133 ms across a real tab switch. [Verdict](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/47#issuecomment-7798391003) · [Merged review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/47#issuecomment-7798796178) · [Submitted checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49996276142) · [Main checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49999249243)

[WO-09A](sprints/V2-WO-09A.md) starts from `3ed805ae24b40d5569012305502d257eb60a2641` on `sprint/S-06-localization-pwa`. The Tech Lead posted [one handoff](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/48#issuecomment-7798811250) on [the draft PR](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/48). The same Developer [confirmed sole ownership](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/48#issuecomment-7798873860). One Developer owns the three connected parts. Record translation coverage and human review separately. Keep the protected rehearsal last and the gateway deferred.

## Language and privacy review · 17 December 2026

WO-09A passed independent review at `f40f3646539b5b4c0beac9f85a4c722ed13e6bcd` and merged as `1f49565b1d2844b5f3b58ec2373daf690fe368d2`. Submitted and integrated checks passed all seven jobs. Both revisions share tree `97007ed8a81f5392eb2ef3593e33c454ecbf91d0`. The [first checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/50007451146) caught a portal sign-out reload. After that fix, [independent review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/48#issuecomment-7800361685) found another customer's contact and verification details on an open form. Two corrected replays cleared the fields across logout, account change, reconnect and reload. A delayed reply left exactly one existing hold and zero confirmations. Six further checks covered service worker recovery, the three scripts, access and public metadata. The Tech Lead inspected 32 new masked captures and verified 15 tracked hashes. The [language inventory](https://github.com/IjaasMohamed/BookeybyFOUXER/blob/1f49565b1d2844b5f3b58ec2373daf690fe368d2/docs/LOCALIZATION.md) records 400 draft pairs and 1,190 unmatched English candidates including constants. Residual English, native-speaker review and physical installation remain open. [Verdict](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/48#issuecomment-7801238408) · [Integrated review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/48#issuecomment-7802382589) · [Submitted checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/50015321117) · [Main checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/50019298746)

[WO-09B](sprints/V2-WO-09B.md) starts from `1f49565b1d2844b5f3b58ec2373daf690fe368d2` on `sprint/S-06-privacy`. The Tech Lead posted [one handoff](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/49#issuecomment-7802393510) on [the draft PR](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/49). The same Developer [confirmed sole ownership](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/49#issuecomment-7802462173). One Developer covers consent, verified requests and reviewed deletion. Keep legal and language reviews visible and the protected rehearsal separate.

## Privacy software and discovery · 17 December 2026

WO-09B passed independent review at `1c7937b94fdcf038ffb143d2be522a9e64b970fa` and merged as `8e0b38cb389bb7d8f63526a18fae3c0ce5183261`. Submitted and integrated checks passed all seven jobs. Both revisions share tree `fd193f9b2f439f437a057e0ba24a9954d364a49f`. The same Developer resolved the [stale terms failure](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/49#issuecomment-7803333065). Four independent guest and account cases required a fresh agreement on the original selection and price after first publication or replacement. A delayed private export never reached a different signed-in account. A one-cent refund and a delivery in progress each blocked closure. Concurrent retries completed once and kept three ledger entries intact. Verified Next.js and eslint-config-next 16.5.2 with the frozen lockfile. Native-language review, real retention, legal policies and hosted delivery remain open. [Verdict](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/49#issuecomment-7804024656) · [Integrated review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/49#issuecomment-7804609801) · [Submitted checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/50035284022) · [Main checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/50039304234)

[WO-10A](sprints/V2-WO-10A.md) starts from `8e0b38cb389bb7d8f63526a18fae3c0ce5183261` on `sprint/S-07-discovery`. The Tech Lead posted [one handoff](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/50#issuecomment-7804618988) on [the draft PR](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/50). The same Developer [confirmed sole ownership](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/50#issuecomment-7804644278). One Developer covers discovery, venue details and private guest booking. No live venue, payment or release action.
