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
