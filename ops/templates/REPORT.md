STATE: PARTIAL

Replace the first line with exactly one state. Use READY_FOR_REVIEW when implementation, required checks and evidence are available for review. Use PARTIAL for incomplete work with a way forward and BLOCKED when nothing useful can proceed. Keep the first line free of Markdown markup.

Record the sprint ID, PR URL, tested implementation SHA, CI run link and the commit carrying the report. A report-only commit still needs the required check on the final PR head.

Repeat these headings for every WO.

- **DONE**. Give up to five specific changes, each with its path or visible screen.
- **TESTS**. State the command, suite or CI job, exact pass/fail/NOT RUN counts where available, measured coverage where required and the evidence path or run URL. If the number of cases cannot be collected, give the number of unrun suites and the reason. Report skips explicitly. Use exit codes for build and lint.
- **RISKS**. Name the concrete remaining risk or say “None observed” with the scope tested.
- **OWNER ACTIONS**. Give a Windows click-path or PowerShell-safe action only when necessary. Otherwise write “None”.

List each changed screen with its 360px and desktop image paths and the combined evidence size. Note any blockers and identify any hosted test that still awaits access. The Tech Lead assigns VERIFIED or CLAIMED during review.
