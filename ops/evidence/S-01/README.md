# S-01 screen evidence

Production Chromium captures after fonts settled. Mobile uses 360×800 and desktop 1440×1000, at 1 CSS pixel per output pixel. Landing captures include the decoded court photograph. The only contact details shown are the Mother Company details authorized in Directive 001. [Capture revision](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/0fdf238)

| Screen | Route | Theme | Mobile full page | Desktop full page |
| --- | --- | --- | --- | --- |
| Discovery | `/` | Dark | [360 × 1634](mobile-dark.jpg) | [1440 × 1335](desktop-dark.jpg) |
| Discovery | `/` | Light | [360 × 1634](mobile-light.jpg) | [1440 × 1335](desktop-light.jpg) |
| Contact | `/contact` | Dark | [360 × 861](mobile-contact.jpg) | [1440 × 1000](desktop-contact.jpg) |
| About | `/about` | Dark | [360 × 806](mobile-about.jpg) | [1440 × 1000](desktop-about.jpg) |
| Page not found | `/no-such-venue` | Dark | [360 × 806](mobile-404.jpg) | [1440 × 1000](desktop-404.jpg) |
| Server error | `/500` | Dark | [360 × 806](mobile-500.jpg) | [1440 × 1000](desktop-500.jpg) |

The 12 JPEGs total 757,498 bytes. Run `python3 scripts/check-evidence.py` to verify every dimension, relative Markdown target and the complete directory budget. [Discovery tests](../../../tests/e2e/landing.spec.ts) · [Support tests](../../../tests/e2e/support.spec.ts)
