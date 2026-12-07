# Bookey by FOUXER

Bookey lets people in Sri Lanka discover gaming centres and futsal courts and reserve a specific resource and time. FOUXER, the Mother Company, approves participating businesses. Each business receives its bookings live. FOUXER earns a customer service fee and invoices businesses for commission.

## Who does what

| Role | Responsibilities |
| --- | --- |
| Guest | Browse public venues, search, view prices and availability. Sign in to hold or book. |
| Customer | Manage their identity, bookings, tickets, favourites, rebooks and eligible reviews. |
| Business Staff | Work within assigned venues and permissions. Operate the calendar, walk-ins and check-in. |
| Business Owner | Configure their business, venues, resources, prices, staff, policies and statements. |
| Super Admin | Represent FOUXER. Approve, suspend, moderate, oversee bookings, settle disputes and invoice businesses. |

## A booking from discovery to the invoice

FOUXER registers or invites a business, checks its registration documents and approves it. The business configures its venue, resources, hours and pricing before publication. A customer picks a venue, resource, local date and duration. A database transaction holds the entire selection for ten minutes and snapshots its price and policy. Checkout collects the service fee and the venue amount due online for that payment mode. A verified successful payment confirms the booking and issues a QR e-ticket. The business calendar receives the change via Realtime. Authorized staff scan the ticket on arrival. The ledger records fees and commission and FOUXER generates monthly statements and tracks invoice payments.

## Product scope

- **Customer.** Search by city or district, venue type, price, amenities and availability now or tonight. Switch between a map and list. A venue page includes gallery, rules, price and reviews. The live grid supports multi-slot bookings. Support phone OTP or email sign-in, booking history, policy-based cancellation and rescheduling, ticket and reminders, post-visit reviews, favourites and one-tap rebooking.
- **Business.** Guide onboarding with a checklist. Configure futsal courts, PC or console stations, or rooms, operating schedules, peak and off-peak, weekend and holiday prices. Provide day and week calendars, walk-ins, manual reservations and blocked slots using the same conflict rules as online sales. Support optional approval or decline with clear payment outcomes, QR check-in, cancellation, no-show handling, earnings and commission statements, staff access controls and review replies.
- **FOUXER.** Invite, register, approve and suspend businesses with private registration documents. Configure commission and service fees per business. Provide all-bookings oversight, refunds and disputes, invoicing and payment tracking, analytics, an audit log, review moderation and feature flags.

## Money, identity and language

Default to venue payment on arrival plus a small online service fee. A business can instead collect a deposit or the full venue amount online. Calculate every amount on the server, using integer LKR minor units. Record provider events, fee components, commission, refunds and reversals in an append-only ledger. Reconcile bookings, provider settlements and invoices without charging commission twice. Start with a sandbox PayHere adapter for LKR and a deterministic Mock adapter for tests. Verify PayHere's server notification signature and payment identity, amount, currency and status. Make duplicate callbacks harmless. A browser redirect cannot confirm a booking.

Store times in UTC, show dates and time in Asia/Colombo, and validate Sri Lankan phone numbers in +94 form. Design for low bandwidth and 360px phones. Launch in English with message catalogs and fonts ready for Sinhala and Tamil. Include consent, data minimisation and verified account export and deletion. Retain or de-identify accounting entries and restrict access according to the Owner-approved policy. The legal review covers Sri Lanka's Personal Data Protection Act No. 9 of 2022 as amended. [Data Protection Authority](https://www.dpa.gov.lk/Background)

## Technology and reliability

Use the latest stable release within Next.js 16.x at scaffold time, App Router, strict TypeScript, Tailwind CSS, shadcn/ui and Zod. Pin tested dependencies. Use Motion from `motion/react` for UI, GSAP and ScrollTrigger for landing scroll scenes, Lottie or Rive for small animations, and React Three Fiber only in the lazy landing hero with a static fallback. Supabase supplies PostgreSQL, Auth, Realtime, RLS, Storage and scheduled jobs. Use Vitest, Playwright with axe, Lighthouse CI, GitHub Actions, Vercel and an installable PWA. Changes to the locked stack require a Tech Lead-approved ADR.

1. Use a PostgreSQL exclusion constraint on resource and overlapping time range for inventory-occupying statuses. Use transactional functions for holds, manual bookings, closures, moves and confirmations. Expire holds automatically. Prove that exactly one of N simultaneous overlapping claims wins and adjacent slots can both succeed. Multi-slot writes are all-or-nothing.
2. Enable RLS on every application table. Test every role, including unauthorized and cross-business access, against real PostgreSQL. Keep service credentials on the server, validate inputs with Zod, rate-limit auth and booking endpoints, and audit administrative and financial actions. Derive permission and price independently of client payloads.
3. Enforce an append-only ledger in PostgreSQL, with server-side amounts, idempotent posting and reconciliation tests for each payment mode.
4. Every feature ships with executed tests. Target at least 90% coverage for booking, ledger and RLS each. Document the denominator, including a role/operation policy matrix for SQL. A skipped suite, a config file or a screenshot cannot establish that a test passed.
5. Ship small verified increments. Keep main deployable from S-01 onwards and put forward-only migrations in `supabase/migrations/`. Seed fictional Sri Lankan venues in Colombo, Kandy, Galle, Negombo and Jaffna.
6. Meet WCAG 2.2 AA basics, including keyboard, visible focus, text alternatives, screen-reader feedback, contrast and non-colour status cues. Reserve media and skeleton space to avoid shifts.

## Visual direction

Use a dark-first gaming and sport identity with a light mode, design tokens and Sinhala/Tamil-capable fonts. Aim for a distinctive ticket confirmation, animated slot grid, shared venue-card transition, live availability cue, success celebration, stable skeletons and a scroll-driven landing page. Animate transform and opacity. Honour reduced motion, lazy-load GSAP, Lottie/Rive and 3D, and keep booking and checkout immediately interactive. Target mobile LCP below 2.5 s, CLS below 0.1 and Lighthouse mobile performance at least 85 on a documented mid-range Android/4G profile.

## Research and delivery

Compare BookMyShow for holds, fees and tickets, Playtomic/Hudle/Playo for discovery and availability, Fresha/Booksy for business calendars, and Skedda for resource scheduling. The Developer records observed patterns, sources and Bookey decisions in `docs/RESEARCH.md` in one page. These products are research references.

| Sprint | Outcome |
| --- | --- |
| S-01 | Runnable foundation, CI, design system, database and RLS harness, evidence. |
| S-02 | Transactional booking, race-safe allocation and per-role RLS. |
| S-03 | Business and FOUXER operations, walk-ins and check-in. |
| S-04 | Discovery through checkout, QR ticket, history and Owner preview. |
| S-05 | PayHere, fees, ledger reconciliation, invoicing and refunds. |
| S-06 | Notifications, reviews, PWA, SEO and internationalisation. |
| S-07 | Hardening, deployed acceptance, explicit release decision and go-live. |
