# S-01 screen evidence

These full-page captures come from production Chromium at 360×800 and 1440×1000, at one image pixel per CSS pixel. In each capture the footer image named `FOUXER` has decoded the Owner’s 462×462 JPEG and the fonts have settled. The landing page also waits for the court photograph. [Original artwork](../../../public/brand/fouxer-logo.jpg) · [Browser assertion](../../../tests/e2e/artwork.ts)

| Screen | Route | Theme | Mobile full page | Desktop full page |
| --- | --- | --- | --- | --- |
| Discovery | `/` | Dark | [360 × 1575](mobile-dark.jpg) | [1440 × 1335](desktop-dark.jpg) |
| Discovery | `/` | Light | [360 × 1575](mobile-light.jpg) | [1440 × 1335](desktop-light.jpg) |
| Contact | `/contact` | Dark | [360 × 873](mobile-contact.jpg) | [1440 × 1000](desktop-contact.jpg) |
| Contact | `/contact` | Light | [360 × 873](mobile-contact-light.jpg) | [1440 × 1000](desktop-contact-light.jpg) |
| About | `/about` | Dark | [360 × 818](mobile-about.jpg) | [1440 × 1000](desktop-about.jpg) |
| About | `/about` | Light | [360 × 818](mobile-about-light.jpg) | [1440 × 1000](desktop-about-light.jpg) |
| Page not found | `/no-such-venue` | Dark | [360 × 818](mobile-404.jpg) | [1440 × 1000](desktop-404.jpg) |
| Page not found | `/no-such-venue` | Light | [360 × 818](mobile-404-light.jpg) | [1440 × 1000](desktop-404-light.jpg) |
| Server error | `/500` | Dark | [360 × 818](mobile-500.jpg) | [1440 × 1000](desktop-500.jpg) |
| Server error | `/500` | Light | [360 × 818](mobile-500-light.jpg) | [1440 × 1000](desktop-500-light.jpg) |

The 20 JPEGs total 1,046,264 bytes. Run `python3 scripts/check-evidence.py` to verify dimensions, internal links and the 2,000,000-byte directory budget. Find the capture commit with `git log -1 --format=%H -- ops/evidence/S-01/mobile-dark.jpg`. [Discovery tests](../../../tests/e2e/landing.spec.ts) · [Support tests](../../../tests/e2e/support.spec.ts)
