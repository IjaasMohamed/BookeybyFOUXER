ROLE: DEVELOPER\
OWNER DIRECTIVE 001: brand, Mother Company details, product contract, truth rules, budget rules.\
Precedence: 1) this directive (Owner) for product facts, business rules and contact details; 2) ops/PROTOCOL.md and Tech Lead work orders for process and sprint order; 3) ops/PROJECT_BRIEF.md; 4) your judgement. On any conflict follow the higher item and log it in your report. Never merge PRs. Never edit ops/BOARD.md or ops/sprints/\*.\
\
PART 1: DO NOW (current sprint branch, small commits; finish your current WO first)\
1.1 Save this whole directive verbatim as docs/OWNER_DIRECTIVE.md. Add one line to AGENTS.md: "Read docs/OWNER_DIRECTIVE.md and docs/PROGRESS.md before any task." Keep AGENTS.md under 150 lines.\
1.2 BRAND ASSETS (attached): Bookey emblem (vector + PNG), Bookey horizontal lockup (PNG + SVG), FOUXER mother-company logo. Identify each by looking at it and its filename. Copy into public/brand/ as bookey-emblem.\*, bookey-logo.\*, fouxer-logo.\*. If any binary is unreadable in your container, DO NOT redraw, recreate or approximate a logo: build \<BrandLogo/> and \<FouxerLogo/> with a visible placeholder slot, add OWNER ACTION "upload \<file> to public/brand/" to your report, and continue. Never recolour, stretch, crop or redraw a logo.\
&#x20; Use: lockup in header, login pages, e-ticket and invoice headers. Emblem for favicon, PWA icons (192/512 + maskable) and loading states. FOUXER logo only for the "A FOUXER product" footer, About, credential card, invoices and suspended-account screen. Dark mode: place the lockup on an ivory rounded surface (no reversed logo exists yet; add "reversed logo" to docs/OWNER_TODO.md). Accessible names: "Bookey by FOUXER" / "FOUXER"; keep the brand-link accessible-name fix. UI colour tokens from the logo: navy #0B2545, ivory #FBF6EC, gold #E8A838. FOUXER's purple/orange are not UI colours.\
1.3 MOTHER COMPANY DETAILS: create src/config/company.ts as the single source of truth and import it everywhere (no hard-coded copies):\
&#x20; name FOUXER | product Bookey | tagline "by FOUXER" | phone +94 78 148 9659 (tel:+94781489659) | WhatsApp +94 78 148 9659 (https\://wa.me/94781489659, with URL-encoded ?text= where useful) | email ijaasfouzer@gmail.com | website https\://fouzer.vercel.app/\
&#x20; Use exactly as written. Do not "correct" spellings (the website host says "fouzer", the brand is FOUXER; both stay until the Owner says otherwise). Never invent an address, registration number, bank details, social links or opening hours: anything missing goes into docs/OWNER_TODO.md and is omitted from the UI.\
1.4 SHOW COMPANY DETAILS (tappable tel/mailto/WhatsApp) on: every public footer + /contact; business login page ("Accounts are issued by FOUXER. Contact us to join."); suspended/revoked-account screen; credential handover card; invoices (header/footer); e-ticket and booking-confirmation footer ("Need help?"); 404/500 pages; legal pages; About ("Bookey is built by FOUXER", linked to the website); PWA manifest name/description and page metadata.\
1.5 Create docs/ASSUMPTIONS.md, docs/OWNER_TODO.md, docs/PROGRESS.md.\
1.6 Add a "DIRECTIVE COVERAGE" table to your report mapping every story in Part 2 to sprint / WO / status, so the Tech Lead can schedule. Do NOT build stories outside your assigned sprint.\
\
PART 2: PRODUCT CONTRACT (every story needs tests)\
CUSTOMERS (no login needed to browse or book)\
CU1 Browse/search venues by district/city, type (futsal court, gaming centre...), date/time, price, amenities.\
CU2 Venue page: photos, rules, price table, opening hours, resources, reviews slot; availability grid per date (free/held/booked per resource and slot, no personal data) + "next available".\
CU3 Reserve by preference: venue, resource type or specific resource, date, start time, duration, number of players, notes; live price breakdown (venue price + service fee).\
CU4 Hold the slot (default 10 min, visible countdown) -> name, +94 phone, optional email -> confirm -> booking reference + QR e-ticket + manage link (cancel/reschedule per venue policy).\
CU5 Guest checkout by default; optional customer account (email + password) for history. No SMS OTP in v1 (backlog).\
CU6 Abuse controls: rate limits, max active holds per phone/IP, Cloudflare Turnstile verified server-side (feature stays off until keys exist).\
MOTHER COMPANY (FOUXER super admin)\
AD1 One super admin, created by the Owner in the Supabase dashboard plus a documented SQL grant. No hard-coded credentials; nothing secret in git.\
AD2 Create a business: name, type, district/city, contact person, phone, email, commission %, billing terms. Server-only: supabase.auth.admin.createUser({ email, password: \<generated>, email_confirm: true, app_metadata: { role: 'business_owner', business_id } }). Generated password: crypto-random, 14+ chars. Show credentials ONCE with a copy button, a printable card (FOUXER + Bookey logos, login URL, email, temp password, support contacts) and a WhatsApp share link. Never store or log the password; audit-log "credentials issued". Force a password change at first login; an unused temp password expires after 7 days (admin can reissue).\
AD3 Business lifecycle: active -> past_due -> suspended -> revoked, plus reinstate. Every change needs a reason and an audit entry.\
AD4 Suspend/revoke as one atomic server action: set status; deactivate memberships; hide the venue from public listing; block new bookings at the database level (the booking function AND RLS both require status = 'active'); ban the business users with supabase.auth.admin.updateUserById(id, { ban_duration: '876000h' }) and lift with 'none' (Go duration units: h, m, s; never 'y' or 'd'). A ban alone is not enough because already-issued tokens can outlive it, so RLS must also deny. Existing future bookings stay valid by default; admin may bulk-cancel with a customer notice that includes FOUXER contacts. Reinstate reverses everything.\
AD5 Payments: monthly invoice per business (commission from the ledger; LKR integer minor units; server-side only); statuses draft/issued/paid/overdue/void; admin records payments manually (amount, date, method, reference, note); due date + grace days (default 7); a scheduled job flags past_due; an auto-suspend setting exists but defaults OFF (admin sees a "Suspend?" prompt instead).\
AD6 Admin dashboard: businesses by status, payments due, bookings oversight, audit log, reset credentials.\
BUSINESS (each business has its own separate dashboard; tenant isolation by business_id in RLS)\
BU1 /business/login, forced password change, then ONLY its own venue(s).\
BU2 Setup: profile, photos (Storage with RLS, type/size limits), resources, weekly hours, slot length, min/max duration, buffer, pricing (base, peak/off-peak, weekend, holiday), capacity, blackout dates.\
BU3 Availability control: block/unblock slots, close a day, temporary closure, bulk edit; the public availability reflects it within \~10 s.\
BU4 Bookings: day/week calendar + list; approve/decline (if approval mode), reschedule, cancel with reason, check-in (QR or code), no-show, walk-in/manual booking, notes. Same database overlap constraint as customers.\
BU5 Live new-booking alert in the dashboard (+ optional sound).\
BU6 Earnings and invoices page (own data only): bookings, commission due, invoices and status; banner with FOUXER contacts when past_due.\
BU7 A business cannot: see other businesses, change commission/fees/status, or hard-delete bookings.\
CROSS-CUTTING\
XC1 Live availability: Postgres trigger -> Supabase Broadcast (realtime.send) on a private channel with a PII-free payload. Where guests cannot subscribe, poll (\~10 s) while the slot picker is open. Never expose booking rows to anon.\
XC2 Store UTC; slot math in Asia/Colombo with a vetted date library, no hand-rolled offsets.\
XC3 Integrity: btree_gist exclusion constraint on (resource, tstzrange) for active bookings; bookings only through a transactional function; holds expire automatically; concurrency test (N parallel attempts -> exactly 1 winner).\
\
PART 3: VERIFIED TECH FACTS (do not "remember" otherwise)\
\- Next.js 16: middleware.ts is deprecated and renamed proxy.ts (export function proxy). Never create middleware.ts. Never rely on proxy alone for authorisation: re-check in Server Actions/Route Handlers and RLS.\
\- Before using any Next.js, Supabase, Motion, GSAP or PayHere API, read the version-matched docs/types in node_modules (next dev maintains an AGENTS.md block pointing to Next's bundled docs). Cannot verify -> label UNVERIFIED, wrap it in a thin adapter, test the adapter.\
\- Authorisation data lives in app_metadata or a memberships table, NEVER user_metadata (users can edit it). Service-role key: server-only, never NEXT_PUBLIC\_. RLS on every table; write (select auth.uid()) in policies.\
\- Supabase's built-in auth email is test-only (team addresses, \~2 emails/hour). Never depend on it: businesses are created through the admin API with email_confirm true; customers get the on-screen e-ticket + WhatsApp link; email goes through a notification adapter that stays OFF until the Owner supplies a provider key.\
\- PayHere: only behind the payment adapter, sandbox first, after the Mock provider. Take field names and signature rules from its official docs, otherwise UNVERIFIED.\
\
PART 4: TRUTH RULES (no hallucination)\
4.1 Source order: repo files and this directive > installed package types/docs > official docs (if internet) > memory (mark UNVERIFIED).\
4.2 Never invent contact data, legal/company facts, prices, commissions, API parameters, versions, statistics, reviews, or venues presented as real. Demo seed data: flag is_demo, label "DEMO", excluded from production seeds.\
4.3 Missing detail not covered here: choose the safest default, log "A-### assumption / why / how to change" in docs/ASSUMPTIONS.md, continue. Block only for secrets, legal text and live payment approval.\
4.4 Report only what you ran: counts + the last <=20 lines of output; "NOT RUN" otherwise. A WO with unmet acceptance criteria is PARTIAL with the exact gap, never "done".\
4.5 No fake integrations: stubs are named Mock\*, and the UI says Sandbox/Demo until real.\
4.6 Read before you edit; typecheck/lint the changed scope after; keep diffs small.\
\
PART 5: BUDGET RULES (finish without running out of tokens)\
5.1 One WO at a time; commit + push after each (conventional commits). The repo is your memory: after every WO update docs/PROGRESS.md (max 15 lines: done / in progress / next / exact resume commands). Every new task starts by reading it.\
5.2 Read narrowly (rg, sed -n ranges). Never cat lockfiles, large files or full logs; send long output to /tmp/\*.log and show tail -n 30.\
5.3 Patch, don't rewrite. Reuse components. Prefer generators (shadcn add, supabase migration new) over hand-typed boilerplate.\
5.4 Replies: report format only. Docs terse; ADRs <= 12 lines.\
5.5 Checkpoint: when about 70% of your run is used, or the current WO cannot finish cleanly, STOP new work: commit what is green, write the report with STATE: PARTIAL and a RESUME POINT (next file + command), push. Never leave a broken or uncommitted tree.\
5.6 Stay inside your assigned sprint. Run impacted tests while developing and the full suite once per WO. Screenshots: only new key screens, compressed.\
\
PART 6: OWNER ACCEPTANCE (yes/no on the deployed app; the Tech Lead owns the checklist file)\
1 Branded landing on a phone, FOUXER details in the footer. 2 Browse a venue, see availability, pick a slot, hold countdown, confirm, receive e-ticket. 3 Two phones cannot book the same slot. 4 FOUXER admin creates a business and sees the credentials once. 5 Business logs in with the temp password, is forced to change it, sees only its own dashboard. 6 Business edits availability and the public page updates within \~10 s. 7 Business sees a new booking live and can check in, reschedule, cancel. 8 Business A cannot reach Business B's data by URL tampering. 9 Mark an invoice overdue -> suspend -> business cannot log in, venue hidden, new bookings blocked -> reinstate -> everything works again. 10 Company details appear on every screen listed in 1.4. 11 Mobile Lighthouse >= 85; axe: 0 critical issues. 12 CI green, including RLS and concurrency tests.\
\
NOW: finish your current WO, do 1.1-1.6, then report. Do not start any story outside your assigned sprint.
