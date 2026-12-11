# WO04 calendar evidence

Source revision: `f108bca6da9e59f2d75e0d81e454ffe35d6b5a1d`. [Passing application run](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48770637985) · [Browser job and bounded capture log](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48770637985/job/149933883547) · [Exact image manifest](manifest.json) · [Review report](../../reports/V2-WO-04.report.md).

These are actual production-build browser captures from the synthetic two-tenant calendar fixture. The journey uses MockAuth, disposable PostgreSQL, an owner and restricted staff, reduced motion, keyboard navigation and axe. No hosted database, real customer or provider delivery is used. The script emits the captured bytes, SHA256, source SHA, viewport, region and fixture provenance; the Developer independently decoded the bytes and verified all eight hashes and JPEG dimensions. The Tech Lead also inspected the capture bytes.

| Screen | 360 × 800 viewport | 1440 × 1000 viewport |
| --- | --- | --- |
| Month totals and closure badges | [Mobile month](mobile-month.jpg) | [Desktop month](desktop-month.jpg) |
| Day figures and time-aligned resources | [Mobile day](mobile-day.jpg) | [Desktop day](desktop-day.jpg) |
| Booking details before completion | [Mobile drawer top](mobile-drawer.jpg) | [Desktop drawer top](desktop-drawer.jpg) |
| Recorded money/history after completion | [Mobile drawer history](mobile-drawer-history.jpg) | [Desktop drawer history](desktop-drawer-history.jpg) |

Month/day images capture the complete calendar element, so their height can exceed the viewport. Day tracks scroll horizontally within that element and the captured position starts at 08:00; keyboard tests also open the same midnight booking on both civil days. Drawer images cover its visible upper region and lower history region, with its fixed title/close control retained. The mobile top capture explicitly resets the dialog scroll position before capture. Viewport and actual rendered dimensions are separate in the manifest.

Inputs for email, password and phone, contact links, sensitive elements and actor identifiers are masked. Synthetic booking references and DEMO notes/payment references remain readable; private manage capabilities are absent. The drawer truthfully reports missing customer details and unconfigured message/receipt delivery.

The month/day fixture is reconciled by hand in [CALENDAR.md](../../../docs/CALENDAR.md): day booking counts are 3 and 2, while the month has 4 distinct bookings; booked occupancy is 180/1,680 and 180/1,440 resource-minutes. Booked value and recorded collections/refunds remain separate. The fixture intentionally includes one imported booking outside current configured hours, which remains visible with a discrepancy warning.

The calendar refreshes every four seconds by authenticated polling. Supabase Realtime subscription/reconnect and cross-tenant event-delivery proof remain WO10-C work.

Image bytes total 630,338. The final evidence checker enforces the 2,000,000-byte limit for this directory including this document and its manifest, checks all image hashes/dimensions/provenance, and preserves validation of prior sprint evidence.
