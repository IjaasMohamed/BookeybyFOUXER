# WO-07A · Customer accounts

[Tested source](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/b186018e7b0a8136dd23b67fc2ef9aea9eb340cc) · [Requirements and boundaries](../../../docs/CUSTOMER_ACCOUNT.md) · [Database](database.txt) · [HTTP](http.txt) · [Browser](browser.txt)

Production build served on loopback. Disposable PostgreSQL 17.12, fictional bookings and businesses. Confirmation and recovery use the installed Supabase client, MockAuth and in-memory MockCustomerMail. The separate guest proof uses local MockMailbox. No hosted verification, messages or money movement.

## Reproduce

Run from the repository root in Bash with local synthetic bindings only.

```bash
unset NEXT_PUBLIC_SUPABASE_URL
pnpm build
node --test --test-concurrency=1 tests/db/{booking-access,customer-account}.test.mjs
node --test tests/integration/customer-http.test.mjs
BOOKEY_CUSTOMER_CAPTURE=/tmp/bookey-07a node --test tests/integration/customer-browser.test.mjs
(cd ops/evidence/S-06-customer-account && sha256sum -c SHA256SUMS)
python3 scripts/check-evidence.py
```

The text files contain the last 20 lines or fewer of each run. The focused database count includes the existing booking access matrix. [Browser test](../../../tests/integration/customer-browser.test.mjs) captures the account main region or the relevant ticket, management or hold panel at 360 × 800 and 1440 × 1000. Region dimensions vary with content. Axe checks the same regions with reduced motion, in both themes. Inputs, references, check-in QR and contact links are masked before encoding. The test also checks keyboard actions, focus, browser cache, console and URLs.

| Screen | 360 dark | 360 light | 1440 dark | 1440 light |
| --- | --- | --- | --- | --- |
| Guest ticket | [View](guest-ticket-mobile-dark.webp) | [View](guest-ticket-mobile-light.webp) | [View](guest-ticket-desktop-dark.webp) | [View](guest-ticket-desktop-light.webp) |
| Login | [View](login-mobile-dark.webp) | [View](login-mobile-light.webp) | [View](login-desktop-dark.webp) | [View](login-desktop-light.webp) |
| Register | [View](register-mobile-dark.webp) | [View](register-mobile-light.webp) | [View](register-desktop-dark.webp) | [View](register-desktop-light.webp) |
| Verify | [View](verify-mobile-dark.webp) | [View](verify-mobile-light.webp) | [View](verify-desktop-dark.webp) | [View](verify-desktop-light.webp) |
| Claim | [View](claim-mobile-dark.webp) | [View](claim-mobile-light.webp) | [View](claim-desktop-dark.webp) | [View](claim-desktop-light.webp) |
| History | [View](history-mobile-dark.webp) | [View](history-mobile-light.webp) | [View](history-desktop-dark.webp) | [View](history-desktop-light.webp) |
| Receipt | [View](receipt-mobile-dark.webp) | [View](receipt-mobile-light.webp) | [View](receipt-desktop-dark.webp) | [View](receipt-desktop-light.webp) |
| Manage | [View](manage-mobile-dark.webp) | [View](manage-mobile-light.webp) | [View](manage-desktop-dark.webp) | [View](manage-desktop-light.webp) |
| Rebook | [View](rebook-mobile-dark.webp) | [View](rebook-mobile-light.webp) | [View](rebook-desktop-dark.webp) | [View](rebook-desktop-light.webp) |
| Favourites | [View](favourites-mobile-dark.webp) | [View](favourites-mobile-light.webp) | [View](favourites-desktop-dark.webp) | [View](favourites-desktop-light.webp) |
| Profile | [View](profile-mobile-dark.webp) | [View](profile-mobile-light.webp) | [View](profile-desktop-dark.webp) | [View](profile-desktop-light.webp) |
| Privacy | [View](privacy-mobile-dark.webp) | [View](privacy-mobile-light.webp) | [View](privacy-desktop-dark.webp) | [View](privacy-desktop-light.webp) |
| Security | [View](security-mobile-dark.webp) | [View](security-mobile-light.webp) | [View](security-desktop-dark.webp) | [View](security-desktop-light.webp) |
| Recover | [View](recover-mobile-dark.webp) | [View](recover-mobile-light.webp) | [View](recover-desktop-dark.webp) | [View](recover-desktop-light.webp) |
| Reset | [View](reset-mobile-dark.webp) | [View](reset-mobile-light.webp) | [View](reset-desktop-dark.webp) | [View](reset-desktop-light.webp) |
