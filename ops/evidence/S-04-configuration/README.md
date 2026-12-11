# WO05B configuration capture index

The Tech Lead inspected all 60 original JPEGs from revision `f515bf3ebd2ea647769121ff4b392286a46e7d77`. Both reviewers independently verified their SHA-256 digests, decoded dimensions and total size of 1,880,225 bytes. Every light/dark pair uses a distinct rendered image. [Independent review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/28#issuecomment-7632694283)

The four configuration browser cases passed with real PostgreSQL fixtures, loopback provider services and generated photos. Each case used Chromium with reduced motion, a 360 × 800 or 1440 × 1000 viewport, the selected theme, touch or keyboard controls and axe checks on each captured screen. The gallery, profile, owner quote, saved booking, guest choices, hold, ticket and post-move refund record come from those same journeys. [Configuration run](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48860277345) · [Browser job](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48860277345/job/150249901266)

On this source revision, two later guest recovery tests timed out waiting for the pending page's availability poll. The aggregate run failed. The configuration results, screenshots and subsequent recovery correction are reported separately. [WO05B report](../../reports/V2-WO-05B.report.md)

The repository retains the text index. GitHub Actions retains the original browser artifact for seven days. The manifest lists each filename, viewport, theme, rendered region, dimensions, byte count and digest. The repository checker validates that metadata and the combined size budget. [Manifest](manifest.json) · [Browser artifact](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48860277345/artifacts/16564141786)
