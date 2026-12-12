# Monthly invoice and owner statement evidence

Run 147 exercised the corrected application at `b08b6e134500d3762afedb17055634645dfedb1e`. The administrator and owner used separate sessions for the same registered synthetic business. Each invoice journey ran at 360 × 800 and 1440 × 1000 in dark and light themes with reduced motion. Each captured region passed the document-width and axe checks. The four journeys required zero console or page errors, including in the separate print window. [Browser execution](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48910578910/job/150424839363)

| Screen | Recorded interaction |
| --- | --- |
| Plan | The administrator enters a monthly LKR 3,500.00 price, seven days to pay and three grace days. |
| Partial month | Deferring the new mid-December plan displays a zero starting-month charge and January 2031 as its first billed month. |
| Assignment | The administrator reviews the full LKR 3,500.00 December charge before confirming. |
| Draft | The December 2030 invoice shows its line, Colombo dates, LKR 0.00 recorded and LKR 3,500.00 outstanding. |
| Issued | The numbered invoice displays its frozen line, issue, due and grace dates. |
| Statement | The business owner signs in and reloads the statement showing the one issued obligation. |
| Owner invoice | The owner opens the original LKR 3,500.00 issue after the plan is changed to LKR 4,000.00. Private contact fields are masked. |
| Print | The owner opens the authenticated print page for that invoice and reloads it. The paper view uses the frozen billing identities. |

In each journey, the owner reloaded the authenticated printable invoice and activated **Print invoice** with the keyboard. Chromium generated an A4 PDF. Poppler extracted the issued number, frozen identity fields and billing period and matched each money label with its amount. The total and balance were LKR 3,500.00 and recorded payments were LKR 0.00. The earlier LKR 100.00 venue collection and reservation matched their complete pre-issue database records. The archive contains the contact-redacted review copies. The manifest records separate original and redacted paper fingerprints.

A fifth browser case checked the saved-plan recovery. The administrator created one LKR 3,500.00 plan. A catalogue refresh received an injected HTTP 503. The next refresh passed through the real portal to PostgreSQL. The same plan ID stayed selected and still had exactly one revision. The administrator then chose **Create a plan** and saved a separate LKR 4,200.00 plan. Both remained at revision one. [Recovery test](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48910578910/job/150424839363)

The evidence job read 32 JPEGs totaling 830,813 bytes and four redacted PDFs totaling 126,180 bytes. All 16 dark/light screenshot pairs differ. The invoice image and PDF payloads total 956,993 bytes. The full browser archive also contains the other suites and their metadata. GitHub retains that archive for seven days. Independent visual inspection of the original invoice screenshots and redacted paper is pending. [Manifest](manifest.json) · [Original run 147 archive](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48910578910/artifacts/16589081365) · [Review discussion](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/30)
