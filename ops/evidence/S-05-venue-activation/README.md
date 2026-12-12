# Newly registered venue and first booking

The eight screens below were captured at 360 × 800 and 1440 × 1000 in light and dark themes on `3f51b30c0c5d3eb55458a363386aff2a0c5c7166`. The authenticated administrator and owner used separate sessions. The customer followed the venue’s real search result and received a code through the disposable mailbox. The test used reduced motion, checked keyboard operation, audited each captured screen with axe, and required zero browser console errors. [Browser job](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48877991949/job/150312215488)

| Screen | What the original shows |
| --- | --- |
| Owner setup needed | The registered business has no venue yet. The admin can refresh after owner setup. |
| Missing fee | The new venue is listed with an explicit next step to set its customer service fee. |
| Zero fee | The administrator saved LKR 0.00. The configured availability grid then offered every opening interval. |
| Positive fee | The administrator saved LKR 37.50 for this business and venue. |
| Search result | Kandy’s DEMO Studio lists the Snooker unit and separate venue-details and booking links. |
| Held quote | The earlier reservation retains a LKR 300.00 base and LKR 37.50 fee after a later fee edit. The total is LKR 337.50, with LKR 0.00 due now. |
| Issued ticket | The reloaded confirmed ticket shows its stable reference and QR, original fee, LKR 0.00 collected and LKR 337.50 balance. |
| Desk check-in | The drawer for that same QR reference shows confirmed inventory and checked-in attendance. |

All 32 original JPEGs decoded. Their SHA-256 digests, dimensions and combined 801,980 bytes match the manifest. All 16 light/dark pairs have different rendered bytes. The Tech Lead inspected the original images and verified that the ticket reference matches the checked-in drawer. The repository stores this text index. The browser-report artifact retains the JPEGs for seven days. The activation job’s reporting revision emits their metadata and digests. [Manifest](manifest.json) · [Independent review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/29#issuecomment-7635639629) · [Original CI artifact](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48877991949/artifacts/16570448035)
