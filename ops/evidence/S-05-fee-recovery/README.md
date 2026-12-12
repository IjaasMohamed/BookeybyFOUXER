# Venue fee recovery

Source `4725c49b366281f40a0f7cf6698233c0ff9c4828`. These are local production browser captures of the fee editor. The selected business is masked. The venues, amounts and administrators are synthetic. [Browser cases](../../../tests/integration/venue-fee-recovery-browser.test.mjs) · [Execution record](../../reports/V2-WO-06A-1-FEE-RETRY.report.md) · [SHA-256](SHA256SUMS)

| State | Through 024 at 360 × 900 | Current schema at 1440 × 900 |
| --- | --- | --- |
| Lost reply after commit, reselected | [Pending](pilot-committed-pending.jpg) | [Pending](current-committed-pending.jpg) |
| Original LKR 37.50 receipt recovered | [Confirmed](pilot-committed-recovered.jpg) | [Confirmed](current-committed-recovered.jpg) |
| Interrupted before write, reselected | [Unconfigured](pilot-interrupted-pending.jpg) | [Unconfigured](current-interrupted-pending.jpg) |
| First successful write after interruption | [Confirmed](pilot-interrupted-recovered.jpg) | [Confirmed](current-interrupted-recovered.jpg) |
| LKR 37.50 original, LKR 55.00 current | [After later change](pilot-intervening-recovered.jpg) | [After later change](current-intervening-recovered.jpg) |

Run `BOOKEY_FEE_RECOVERY_CAPTURE=/tmp/fee-proof node --test tests/integration/venue-fee-recovery-browser.test.mjs` from the repository after a production build. The tests compare IDs and the full receipt in memory. The browser output reports counts and amounts only.
