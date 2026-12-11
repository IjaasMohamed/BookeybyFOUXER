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

## Direct recovery on 11 December 2026

The Owner explicitly requested direct Developer coordination and autonomous completion. The selected local checkout remains bootstrap-only. Local GitHub DNS failed; gh and codex are unavailable. Native task/environment listing returned a Codex app error, so that route cannot establish an active cloud worker. No open PR existed at recovery. The connected GitHub API can read and write the repository and inspect CI.

A same-session Developer agent acknowledged [PR #16](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/16), on `sprint/S-04-ticket-manage`, and is implementing WO-03 through GitHub commits. GitHub comments, commits, reports and exact-head CI remain the durable record. Do not dispatch an additional cloud worker while that assignment is active. The [assignment comment](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/16#issuecomment-7615251802) records this route. [PR #17](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/17) contains remaining work-order definitions only.

Local frozen/offline package installation did not succeed; no local feature tests are claimed. Use the existing CI with disposable PostgreSQL and synthetic providers. The baseline at main `67745dda` has all seven required jobs passing in run [48092564623](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48092564623). Planning-only head `b2cffff` passed all seven jobs in [48750483058](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48750483058): database logs show 614 passed, zero failed/skipped; existing public Playwright suite 38 passed. These checks do not prove WO-03, which was not in that head.

GitHub reports main as protected and requires `Bookey CI`; the detailed protection endpoint returned integration-permission 403 in this session, so administrators/force-push rule settings were not independently reread. No protection settings were changed.

Artifact retrieval is available through GitHub. Local artifact materialization was not established because the Python command resolves to an unavailable Windows alias. Redacted evidence may be transferred via the GitHub log/file tools for review; never give CI a repository-write credential solely to capture screenshots. Background monitoring activation remains unverified; the active turn is coordinating delivery.
