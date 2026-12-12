# Offline settlement review

The frozen source is `e2637121446574e14c23899007264c44da4ff8f5`. Each journey starts with a newly registered synthetic business and a booking with an existing LKR 100.00 venue collection. The admin issues a separate LKR 3,500.00 invoice. [Browser job](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48960467719/job/150588409378) · [Redacted CI archive](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48960467719/artifacts/16611520541) · [Fingerprints](manifest.json)

The four sets use 360 × 800 and 1440 × 1000 in both light and dark. File names begin with the viewport and theme.

| Region | What to verify |
| --- | --- |
| entry | External payment fields and the distinction between recording a payment and moving money. |
| partial | LKR 1,000.00 recorded and LKR 2,500.00 due. |
| paid | LKR 3,500.00 recorded and zero due. |
| reversed | The LKR 500.00 reversal references the second payment, DEMO balance (LKR 2,500.00). Both original entries remain. |
| statement | The owner reloads the same numbered invoice with LKR 3,000.00 recorded and LKR 500.00 due. |
| print and print-review.pdf | Both contact blocks are replaced. The printed balance and all three entries match the statement, including “reverses DEMO balance”. |
| grace | The business is active on the final grace day. Reminders remain pending. |
| suspended | The first post-grace run suspends access. MockAuth fails and the queue records failure. |
| reinstated | After provider recovery and manual reinstatement the next job preserves access. Automatic suspension is off. |

The seven-day ZIP is 1,275,852 bytes with SHA-256 `82104fadcb270a23bca61dbe7cbf48e6c4d0d8cd079611e9574e3aebc3e5d114`. Its 36 JPEGs total 1,435,791 bytes and its four redacted A4 PDFs total 127,324 bytes. Sidecars record viewport, theme and region. The job checks the original authenticated PDFs in memory and publishes only their fingerprints alongside the redacted copies. The index uses the CI job’s per-file sizes and hashes.
