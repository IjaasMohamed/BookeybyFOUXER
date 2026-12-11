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

The working source is `C:/workspace/Bookey-development`. The original desktop checkout contained bootstrap documents only and remains preserved. GitHub publication and Actions are working. Local dependency installation and loopback database connections are restricted; use observed CI results, not local passing-test claims. Native PostgreSQL initialized but no application SQL ran locally; its disposable server was stopped.

PRs #16/#17 merged delivery documents. PR #18 merged by the Owner account at `a16a51e`, with green main run 48757998100. Continue WO-03 on `sprint/S-04-pay-at-venue-evidence`; a separate review branch/PR #20 adds a same-booking guest-QR-to-desk test and must be preserved when integrating changes. The active implementation includes that reviewed scenario, trusted default-off non-demo enablement and complete visual evidence. Hosted access, provider activation and customer launch remain unapproved. Monitor and review in this active thread; no background schedule has been verified.

