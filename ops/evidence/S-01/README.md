# S-01 screen evidence

Production Chromium captures after fonts settled. Mobile uses 360×800 and desktop 1440×1000, at 1 CSS pixel per output pixel. Landing captures include the decoded court photograph. The only contact details shown are the Mother Company details authorized in Directive 001. Resolve the capture revision with `git log -1 --format=%H -- ops/evidence/S-01/mobile-dark.jpg`. [PR checks](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/1/checks)

| Screen | Route | Theme | Mobile full page | Desktop full page |
| --- | --- | --- | --- | --- |
| Discovery | `/` | Dark | [360 × 1563](mobile-dark.jpg) | [1440 × 1335](desktop-dark.jpg) |
| Discovery | `/` | Light | [360 × 1563](mobile-light.jpg) | [1440 × 1335](desktop-light.jpg) |
| Contact | `/contact` | Dark | [360 × 861](mobile-contact.jpg) | [1440 × 1000](desktop-contact.jpg) |
| About | `/about` | Dark | [360 × 806](mobile-about.jpg) | [1440 × 1000](desktop-about.jpg) |
| Page not found | `/no-such-venue` | Dark | [360 × 806](mobile-404.jpg) | [1440 × 1000](desktop-404.jpg) |
| Server error | `/500` | Dark | [360 × 806](mobile-500.jpg) | [1440 × 1000](desktop-500.jpg) |

The 12 JPEGs total 755,755 bytes. Run `python3 scripts/check-evidence.py` to verify every dimension, relative Markdown target and the complete directory budget. [Discovery tests](../../../tests/e2e/landing.spec.ts) · [Support tests](../../../tests/e2e/support.spec.ts)
