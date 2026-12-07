# S-01 screen evidence

The only new route is `/`. These full-page Chromium captures use synthetic fixtures, default activity selection and closed venue details. Playwright waited for local fonts and the court image. Viewport dimensions are CSS pixels, with a screenshot scale of 1. The capture-producing UI revision is [185dac2](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/185dac2).

| Screen and theme | Viewport | Full capture |
| --- | --- | --- |
| Discovery, dark | 360 × 800 | [360 × 1320](mobile-dark.jpg) |
| Discovery, light | 360 × 800 | [360 × 1320](mobile-light.jpg) |
| Discovery, dark | 1440 × 1000 | [1440 × 1189](desktop-dark.jpg) |
| Discovery, light | 1440 × 1000 | [1440 × 1189](desktop-light.jpg) |

All four images total 406,337 bytes. Run `python3 scripts/check-evidence.py` from the checkout to check the complete directory budget, dimensions and relative Markdown links. The [browser tests](../../../tests/e2e/landing.spec.ts) also exercise focus, filters, expanded cards, reduced motion and the JavaScript-disabled route. CI retains detailed browser and Lighthouse reports as artifacts on the [PR checks](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/1/checks).
