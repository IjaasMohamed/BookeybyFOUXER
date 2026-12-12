# Monthly invoice review evidence

Frozen application `ed8938975de9198a71a558d67caf9e52fd31ff5c`. The invoice job captured the issued obligation from separate synthetic admin and owner sessions at 360 × 800 and 1440 × 1000 in both themes. [CI browser job](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48950862014/job/150557624732) · [Safe invoice archive](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48950862014/artifacts/16607280343) · [File sizes, dimensions and SHA-256 hashes](manifest.json)

| Region | What to inspect |
| --- | --- |
| Plan and partial-month review | Monthly price, due days and grace period. Deferring the assignment shows zero for the first month. |
| Full-month assignment | The December 2030 charge is LKR 3,500.00. |
| Draft and issued invoice | The complete membership description, quantity 1, unit price and line amount are legible. Each amount retains both decimal places. |
| Business statement and owner invoice | The original numbered issue survives reload and a later price edit. Both contact blocks in the expanded identities read “Contact omitted”. The print action follows the balance. |
| Private print page and A4 | The item row shows quantity 1 and two complete LKR 3,500.00 amounts. Recorded payments are LKR 0.00 and balance due is LKR 3,500.00. |

The dedicated seven-day archive contains 32 JPEGs (875,504 bytes), four redacted A4 PDFs (122,684 bytes) and their metadata sidecars. The ZIP is 830,335 bytes. Its SHA-256 is `b8acaefcc872bfaf8589817bd27dbbc875de47f4afb88c233e095ed23b1d37db`. The test verifies the authenticated original PDF in memory and records its size and fingerprint. It substitutes both parties’ contact fields in the rendered document before saving any review copy.

I inspected both native-width owner cards, the mobile journey captures and all four one-page A4 samples from the local production run of the frozen application. The manifest identifies the CI files by their separate fingerprints. Independent inspection of the CI originals belongs to Tech Lead review. [PR #31](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/31)
