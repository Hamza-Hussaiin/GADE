# TRACK.md — GADE build tracker

The plan for building GADE, slice by slice. Read this with `AGENTS.md`
(rules), `PRD.md` (requirements, IDs `FR-…`) and `ARCHITECTURE.md` (design).
If anything conflicts, the order of authority is: written client decisions,
`PRD.md`, `ARCHITECTURE.md`, `AGENTS.md`.

GADE is a minimalist, monochrome clothing and lifestyle e-commerce site for
Pakistan (currency PKR, time zone Asia/Karachi), built with Next.js
(App Router) + React + TypeScript strict, Tailwind CSS with locked tokens,
PostgreSQL + Prisma, Zod, pnpm, Vitest and Playwright.

Locked palette — the only interface colours, anywhere:
`#000000`, `#252525`, `#FFFFFF`, `#F2F2F2`, `#777777`.

## Working method

- **One branch per slice**, for example `slice/S0.1-repo-tooling`.
- Every slice opens a **pull request into `main`** and is **squash-merged**.
- **Nothing goes straight to `main`.**
- Every pull request lists the **`FR-…` requirement IDs** it covers and its
  **test results** (`pnpm lint`, `pnpm typecheck`, `pnpm check:palette`,
  `pnpm test`, plus `pnpm test:e2e` for changes that touch user flows).
- **Revised by the owner, 2026-11-28: slices are BIG.** A slice is a whole
  phase-sized chunk (for example the Phase P1 slice below combines S0.2,
  S0.3, P1.1, P1.2 and P1.3 in one branch and one pull request). Work does
  not stop at each sub-part; it stops at the end of the big slice for the
  owner's review. This supersedes the original "one short branch per small
  slice" rule above.

## Slice and milestone plan

### Phase S0 — Foundations for Phase 1

| ID | Slice | Status |
| --- | --- | --- |
| S0.1 | Repo tooling — Next.js + TypeScript strict scaffold, lint, typecheck, palette-check script, Vitest smoke test, CI, this tracker | Done (PR #1) |
| S0.2 | Design tokens + palette enforcement — `src/styles/tokens.css` with the five locked colours, Tailwind wired to the tokens only | In progress — part of the big Phase P1 slice |
| S0.3 | Database foundation — Prisma schema for `site_settings` and `brand_assets`, seed for the first Super Admin and default settings | In progress — part of the big Phase P1 slice |

Notes on sequencing: S0.2, S0.3 and all of Phase P1 are delivered together
in one big slice (owner revision, 2026-11-28 — see Working method). Zod
lands in S0.3 for environment validation. The database is optional for the
Phase 1 page: with no `DATABASE_URL` set, the brand service serves typed
defaults and the page renders statically.

### Phase P1 — Coming Soon + Brand Settings

| ID | Slice | Status |
| --- | --- | --- |
| P1.1 | Brand service + `<BrandLogo />` + brand assets — `getBrand()`, the received logo and hero assets committed, logo served at a fixed height with automatic width, never typed text | In progress — part of the big Phase P1 slice |
| P1.2 | Coming Soon page — FR-P1-1 to FR-P1-8: header (logo left, WhatsApp icon right, no nav/search/cart/account), hero with the hanger photograph, exact locked copy, footer (logo, Instagram, Facebook, copyright), SEO/Open Graph, every other public route redirects to `/` while `site.phase` is `coming_soon`, "Notify me" form only behind its flag (default off) | In progress — part of the big Phase P1 slice |
| P1.3 | Brand Settings admin + phase switch — Super Admin only (`brand.manage`): logo upload with versions and rollback, WhatsApp number, social URLs, hero image, and the `site.phase` switch (`coming_soon` / `live`), all audit-logged | Done — delivered with Big Slice 2 (M1), 2026-11-28: `/admin/brand` (settings form incl. phase switch, logo upload with versioned files under `public/brand/`, last 10 versions kept, one-click rollback), all mutations audit-logged. The proxy phase switch and settings-backed brand service landed in the Phase P1 slice; the admin save mirrors the phase into the `gade_phase` cookie the proxy reads |

### Phase 2 milestones

Each milestone is split into small slices when it is started.

| ID | Milestone | Status |
| --- | --- | --- |
| M1 | Foundation — auth (DB-backed sessions, argon2id), RBAC (`requirePermission(...)` / `requireRole(...)` on every server action, route handler and admin page), staff permission flags, audit log, environment validation | Done — Big Slice 2 (2026-11-28), together with the deferred P1.3 Brand Settings admin. TOTP fields are schema-only (enrolment UI is a later slice); the mailer is a logging stub until an email provider is chosen |
| M2 | Catalog admin — categories, products, variants (SKU, price in integer paisa, stock), product images, stock movements only through `services/inventory.ts` | Done — Big Slice 3 (2026-11-28), together with M3: schema + migration `20261128233000_m2_catalog`, `/admin/categories`, `/admin/products` (+ new/edit, variants, images), `/admin/inventory` (adjustments, movement history, low stock), all `requirePermission`-guarded and audit-logged |
| M3 | Storefront — browse, search, filters, sort, product page, reviews display, guest cart in browser storage | Done — Big Slice 3 (2026-11-28), together with M2: `/shop` (URL-param filters/search/sort, no JS required), `/shop/[slug]` (gallery, variant selectors, approved reviews, related), guest cart in localStorage with server-side price/stock re-validation on `/cart`, phase-aware `/` (storefront home when `live`). Checkout itself is M4 — Proceed to Checkout goes to `/login?next=/checkout` |
| M4 | Checkout / COD / orders — login or signup at Proceed to Checkout (guest-checkout setting exists, default off), addresses, shipping zones, stock reservations, COD rules, order state machine via `orders.transition()` only | Done — Big Slice 4 (2026-11-29): `/checkout` (login-at-checkout round trip, guest mode behind `allow_guest_checkout`), saved addresses, shipping zones + COD fee + free-delivery threshold in `/admin/shipping`, 15-min stock reservations, orders with snapshot lines + event history, `/admin/orders` processing per the PRD state machine, customer cancel/return in `/account/orders`, packing slip/label print. COD only — online payments deferred to M5 by owner decision 2026-11-29 |
| M5 | Online payments — payment provider behind an interface, Easypaisa, JazzCash, cards on the provider's hosted page only, signed and idempotent webhooks as the source of truth for payment success | Interface stub landed in Big Slice 4 (`PaymentProvider`, COD provider, per-method admin toggles default off); providers + webhooks not started — owner chose COD-only launch 2026-11-29 |
| M6 | Reviews / account / returns / pages — photo reviews after delivery, customer account, returns flow, shipping/returns/privacy/terms pages | Done — Final slice (2026-11-29): reviews with up to 3 photos (EXIF stripped), delivered-only + one per product + 7 day edit window, moderation queue at /admin/reviews (reviews.moderate), rating summary + verified purchase badge on product pages; return requests with items/reason/photo, staff refund (restocks) or decline from the admin order page; editable pages (shipping, returns, privacy, terms, FAQ, contact) at /pages/<slug> with Super Admin editor + version history at /admin/pages; TOTP two factor (FR-AUTH-9) with enrolment at /account/security, recovery codes and a /login/verify challenge |
| M7 | Analytics / hardening — Super Admin analytics, security and performance hardening | Done — Final slice (2026-11-29): /admin/analytics with PRD section 7 definitions printed beside every figure (total orders + status breakdown, sales revenue minus refunds, delivered revenue, AOV, week and month growth in Asia/Karachi, top products by units and revenue), date ranges and orders CSV export; login + password reset rate limiting with lockout (FR-AUTH-7); security headers on every response. A full CSP is deferred (needs nonce plumbing with Next inline scripts) |
| M8 | QA and launch — full end-to-end and accessibility testing, mobile (360 px) and desktop checks, flip `site.phase` from `coming_soon` to `live` | QA done — Final slice (2026-11-29): A to Z runtime verification of the production build (50 route checks across both phases, all internal links, all image assets, security headers, sitemap + robots + product JSON-LD added where missing). Order tracking progress steps added to the account order page; dashboard alert for reviews awaiting moderation (FR-NTF-2). The phase flip itself stays with the owner at launch (Brand Settings) |

## Complete website flow

### Visitor and customer flow

1. **Phase 1 (`site.phase` = `coming_soon`):** a visitor sees only the
   Coming Soon page at `/`. Every other public route redirects to `/`.
   Header: logo (left), WhatsApp icon (right). Hero: hanger photograph, then
   the locked copy in order. Footer: logo, Instagram, Facebook, copyright.
   Staff and Super Admin can still reach login and admin, and can preview
   the storefront with a signed preview cookie.
2. **Phase switch:** the Super Admin sets `site.phase` to `live` in Brand /
   Site Settings. The storefront becomes public; `/` renders the store home.
3. **Browse (Phase 2, guest):** the visitor browses categories (Clothing;
   Accessories/Other), and can filter (category, size, colour, fabric, price
   range, availability), sort (newest, price ascending, price descending)
   and search by product name and category — no login prompt before
   checkout.
4. **Product page:** gallery, colour and size selectors, stock for the
   chosen variant (sold-out sizes shown but disabled), price, fabric, care
   notes, size guide, delivery and return summary, reviews with photos, and
   related products.
5. **Guest cart:** the visitor adds items to a cart stored in the browser.
   Price and stock are re-validated when the cart loads and again at
   checkout. On login or signup the guest cart merges into the account cart,
   duplicates combine, and quantities are capped by stock.
6. **Login / signup at checkout:** Proceed to Checkout sends a guest to
   login or signup, then returns them to checkout with the cart intact. A
   Super Admin setting `allow_guest_checkout` exists and is off by default.
   Signup takes name, email (any valid provider), mobile number and a
   password of at least 10 characters, stored with argon2id; an email
   verification link is sent, and ordering is not blocked by an unverified
   email.
7. **Checkout:** the customer confirms name, mobile, address, city and
   province (saved addresses can be reused), plus an optional note. Shipping
   is computed on the server from admin-defined zones by city or province,
   with an optional free-delivery threshold and an optional COD fee. All
   totals are recomputed on the server — the browser's totals are never
   trusted. Money is always integer paisa, formatted with `formatPKR(paisa)`.
8. **Stock reservation:** starting checkout reserves stock for 15 minutes;
   an online payment in progress extends the reservation to 30 minutes.
   Deduction is atomic, so concurrent buyers cannot oversell — with one unit
   left, exactly one order succeeds. Expired reservations are released by a
   background job.
9. **Payment:** the customer pays by Cash on Delivery (COD), Easypaisa,
   JazzCash, or Debit/Credit Card. Cards are paid on the provider's hosted
   page — GADE never receives, stores or logs card data. COD orders start
   as Pending and staff confirm them by WhatsApp link or phone.
10. **Payment webhook:** the provider's webhook — never the browser
    redirect — decides payment success. The signature is verified, the
    `PaymentEvent` is inserted first (unique constraint), and handling is
    idempotent against duplicate and out-of-order events. A customer who
    pays and never returns to the site still gets a confirmed order. Unpaid
    online orders expire and release their stock.
11. **Order placed:** the customer gets a human-readable order number (for
    example `GADE-000123`). Order lines snapshot the product name, variant,
    price and image at purchase time, so later product edits never change a
    past order. Payment status is tracked separately from order status.
12. **Order state machine:** status changes only through
    `orders.transition()`, following the customer-visible states:
    Pending/Confirmed → Packed → Shipped → Delivered, with Canceled and
    Refunded as the other terminal outcomes. An illegal transition returns
    an error and is logged.
13. **Tracking, reviews and returns:** the customer tracks their own order
    in their account. After delivery they can leave a review with photos;
    unapproved review photos stay private until moderated. Returns follow
    the returns flow and policy pages (returns, shipping, privacy, terms,
    contact, FAQ).

### Staff flow

1. The Super Admin creates a staff account with name, email and an initial
   password.
2. The staff member must change their password on first login before they
   can reach any admin page.
3. Staff permissions are flags. Defaults on: `orders.view`,
   `orders.process`. Defaults off: `orders.cancel`, `orders.refund`, plus
   the catalog, categories, inventory and review-moderation flags.
4. Staff view and process orders within their flags: confirm COD orders,
   move orders through the state machine, and — only with the matching
   flag — cancel or refund.
5. Suspending or deactivating a staff account takes effect immediately:
   their session is rejected on the next request, and the change is written
   to the audit log.

### Super Admin flow

1. Full control of the store, with optional TOTP two-factor authentication
   (a setting can make it mandatory for Super Admin accounts).
2. **Analytics:** sales and store analytics — Super Admin only, never
   delegable.
3. **Catalog:** categories, products, variants, inventory adjustments and
   low-stock alerts.
4. **Staff:** create, list (name, email, status, permissions, last login),
   set permission flags, suspend or deactivate staff.
5. **Brand settings:** upload a new logo once and it updates everywhere —
   Phase 1 header and footer, storefront header and footer, login and
   signup pages, admin panel, transactional emails, invoices, packing
   slips, favicon and social previews — with the last 10 versions retained
   and one-click rollback. Also manages favicon, Open Graph image, hero
   image, WhatsApp number and prefilled message, Instagram and Facebook
   URLs, and contact details.
6. **Phase switch:** flips `site.phase` between `coming_soon` and `live`.
7. **Pages and settings:** policy page content, shipping zones and rates,
   COD fee and limits, payment method toggles and feature flags.
8. **Audit log:** every sensitive change — brand, staff, permissions,
   settings, order actions — is recorded with who, what, when, and the old
   and new value. Super Admin only, never delegable.

## Decision notes

1. **2026-11-28 — Coming Soon supporting line: the design wins (owner
   decision).** The owner instructed that the Coming Soon page be made
   "exactly the same" as the supplied design image. That is a written
   owner decision, which outranks the PRD per the authority order in
   `AGENTS.md`. The page therefore uses the design's supporting line,
   **"A new perspective on everyday fashion."**, and NOT the PRD LC-5 /
   `AGENTS.md` section 2.2 line
   "Quality you'd expect. Prices you'll appreciate." A unit test guards
   this: the page source must contain the design's line and must not
   contain the superseded line.
2. **2026-11-28 — Supporting line REVERSED (owner decision).** Later the
   same day the owner instructed the supporting line to be the PRD line
   after all: **"Quality you'd expect. Prices you'll appreciate."** This
   supersedes decision note 1 above. The unit test guard was flipped to
   match: the page must contain the PRD line and must not contain the
   design's line.
3. **2026-11-28 — Big slices (owner revision).** Slices are phase-sized
   chunks delivered in one branch/PR without stopping at sub-parts. See
   Working method.

## Open conflicts for the client — do not resolve without a client decision

These are flagged, not decided. Work that depends on them must not guess.

1. **Logo format (still open).** The supplied logo (1600 x 665 JPEG,
   received 2026-11-28) has cream lettering on a black background and is
   not transparent. FR-BRAND-1 prefers SVG, or PNG/WebP with
   transparency. The supplied file is used as-is in the Phase P1 slice; a
   transparent / SVG version, or written client approval of this version,
   is still wanted.

Both assets were received on 2026-11-28 and their files live in
`public/brand/` from the Phase P1 slice. They are binary files: the
per-file GitHub API used to push S0.1 cannot carry binaries, so they need
a normal `git push` to reach the repo. See `public/assets/README.md`.

Other inputs still not received (from `MEMORY.md`): official logo files in
final form, WhatsApp number, Instagram and Facebook URLs, return / shipping
/ privacy / terms text, payment provider choice, courier partners and
delivery rates, COD rules, size charts, domain and hosting decisions. Use
clearly marked placeholders until they arrive; never invent business rules.

## Status log

| Date | Slice | What happened | Next |
| --- | --- | --- | --- |
| 2026-11-28 | S0.1 | Repo tooling slice: scaffold, checks, CI and this tracker. Opened as PR #1 on branch `slice/S0.1-repo-tooling` | Squash-merge PR #1 |
| 2026-11-28 | S0.2 + S0.3 + P1.1 + P1.2 + P1.3 (one big Phase P1 slice) | Owner revised the working method to big slices. Delivered: Tailwind v4 wired to the five locked tokens only; Prisma schema (`site_settings`, `brand_assets`, minimal `users`) + seed with default settings and first Super Admin; Zod env validation (lazy); brand service with no-database defaults; `<BrandLogo />`, WhatsApp and social icon components; the Coming Soon page matching the approved design (supporting line per owner decision, see Decision notes); proxy phase switch redirecting public routes to `/` while `coming_soon`. The two brand JPEGs exist locally in `public/brand/` and need a normal git push (binaries cannot go through the per-file GitHub API) | Owner review; then Phase 2 milestone M1 |
| 2026-11-28 | Big Slice 2 — M1 Foundation + P1.3 Brand Settings admin | Delivered: Prisma M1 schema (User auth fields incl. staff `permissions` Json and TOTP placeholders, `sessions`, `audit_logs`, `auth_tokens`) + hand-written migration `20261128221000_m1_auth`; argon2id password hashing via `@node-rs/argon2` (the `argon2` package's native build is blocked by pnpm build-script approval in this environment), also used by the seed (scrypt placeholder removed); DB-backed sessions (SHA-256 token hashes, 30-day httpOnly cookie, status checked on every request so suspension is immediate); RBAC in `src/server/auth/permissions.ts` (staff defaults per the staff flow: `orders.view`/`orders.process` on, rest off; Super Admin all, customer none); audit log service + Super-Admin-only `/admin/audit`; hashed single-use email-verify/reset tokens; Zod validation (signup password ≥ 10 chars per the visitor flow); auth service (signup + verification email via a stub mailer — no provider chosen yet, login with generic credential errors, logout, change password revoking other sessions, verify email); pages `/login`, `/signup`, `/change-password`, `/account`, `/verify-email/[token]`, and the guarded `/admin` shell with dashboard, `/admin/staff` (create with forced first-login password change, suspend/activate/deactivate, permission flags — all audit-logged) and `/admin/brand` (P1.3: settings + phase switch, logo versions/rollback); proxy now also allows the auth/account/admin routes during `coming_soon` and lets session-cookie holders preview. Checks: lint, typecheck, palette pass; 52 unit tests pass (13 existing + 39 new); production build passes; `/`, `/login`, `/signup` return 200 with no database connected | Owner review; then M2 catalog admin |
| 2026-11-28 | Big Slice 3 — M2 Catalog admin + M3 Storefront | Delivered: Prisma catalog schema (Category tree, Product, ProductVariant with integer-paisa prices, ProductImage, StockMovement ledger, Review) + hand-written migration `20261128233000_m2_catalog`; `src/lib/money.ts` (`formatPKR`, `parseRupeesToPaisa`); inventory service as the ONLY stock path (transactional movement + stock update, negative stock rejected, low-stock list); catalog service with a PURE filter/sort/search function shared by the DB wrapper and the built-in SAMPLE_CATALOG no-DB fallback (mirrored by the seed: Clothing + Accessories, 4 products, 17 variants, opening stock as `initial` movements); admin `/admin/categories`, `/admin/products` (list/new/edit, variant editor, image upload/ordering/delete) and `/admin/inventory` (signed-delta adjustments, per-variant movement history, low stock) — all `requirePermission`-guarded (`categories.manage` / `catalog.manage` / `inventory.manage`) and audit-logged; storefront chrome (header with cart-count badge, brand footer) on shop pages only; `/shop` server-rendered grid + GET-form filters (category, size, colour, fabric, price range, availability, search, 3 sorts); `/shop/[slug]` gallery, colour/size selectors (sold-out sizes disabled), fabric/care/size-guide, delivery & returns summary, approved reviews, related products; guest cart (`src/lib/cart.ts` pure logic + localStorage hook, key `gade-cart`) with `/cart` re-validating price/stock server-side via a Server Action and Proceed to Checkout → `/login?next=/checkout` (checkout is M4); phase-aware `/` renders a storefront home (logo, locked tagline, Shop now, New arrivals) when the phase is `live`, Coming Soon page unchanged otherwise. Checks: lint, typecheck, palette pass; 83 unit tests pass (52 existing + 31 new: money, inventory, catalog filters, cart); production build passes; no-DB runtime verified (`/` 200, `/shop` 307 during `coming_soon`, 200 with `SITE_PHASE=live`, `/admin/products` → `/login`) | Owner review; then M4 checkout / COD / orders |

| 2026-11-29 | Polish pass (owner request, before M6) | Visual/UX pass within the locked palette: new `rise` + `lift` motion utilities (<=250ms, reduced-motion safe); Coming Soon gets a small eye-icon testing shortcut (`/?preview=live` pins the per-browser `gade_phase` preview cookie in the proxy; storefront footer shows an Exit preview link while the real phase is coming_soon); checkout + confirmation + account routes now sit inside the storefront shell (header/footer/cart) instead of bare pages; shop filters collapse behind a "Filters & sort" toggle on mobile so products start near the top; product cards lift + image zoom on hover; live home gains category tiles and a COD/returns/delivery strip; product page purchase column is sticky on desktop; auth cards rise in; admin dashboard Orders card now links (M4) and a Shipping & checkout card was added. Full route smoke in both phases incl. the preview-cookie flow. Checks: lint, typecheck, palette pass; 97 tests pass; build passes |

| 2026-11-29 | Design pass 2 — editorial redesign (owner: "professionally perfect") | Design system rebuilt around editorial minimalism within the locked palette: uppercase letter-spaced micro-labels, hairline borders, sharp corners, extrabold display type (src/components/forms.ts + globals nav-link underline animation). Sticky translucent store header with animated-underlined nav; structured 3-column footer (brand/shop/help); live home hero is now a black typographic block ("MORE FOR LESS." + locked tagline + white CTA) with category tiles and refined section headers; product cards are borderless with 4:5 portrait imagery; shop uses a sticky filter sidebar on desktop (mobile toggle kept) and a 3-up grid; product page details (fabric/care/size/delivery) became accordions and the gallery went 4:5; cart/checkout gained eyebrow titles and the checkout total sits in a black bar. Coming Soon page untouched (design locked by FR-P1). Checks: lint, typecheck, palette pass; 97 tests pass; build passes; both-phase smoke incl. preview flow |

| 2026-11-29 | Fix — Coming Soon is the default again everywhere (owner report) | Root cause: the `SITE_PHASE` env override participated in phase resolution, so any environment carrying `SITE_PHASE=live` showed the store to EVERY visitor, bypassing the Coming Soon page. Removed the env tier from `resolvePhase` (proxy + home page): the only pre-launch way to see the store is now the per-browser `gade_phase` cookie set by the eye icon (or a signed-in session); the real launch switch remains the database `phase` setting in Brand Settings. Verified with SITE_PHASE=live set on the server: `/` still renders COMING SOON, `/shop` 307s to `/`, and the eye-icon cookie alone reveals the store |

| 2026-11-29 | Visual system pass (owner: pages looked unfinished, underlined text links, no icons) | New stroke icon set (`src/components/icons.tsx`: search, account, bag, package, lock, truck, returns, banknote, arrows). Header rebuilt: slim bar, centred logo, icon buttons for search/account/bag, smaller nav. Home hero rebuilt as an editorial split (white type block + hanger photo) replacing the black box; category tiles compacted; trust strip gained icons. Account is now a dashboard with icon action cards; orders are cards with status pills; order detail polished. Every plain underlined text link across storefront + admin replaced with styled links/buttons. All visible dashes removed from website copy (em dashes became middots or full stops; hyphenated product copy dehyphenated; identifiers like order numbers and SKUs unchanged). Sample products now carry real photos: 4 AI generated monochrome PNGs in `public/products/` wired into the sample catalog and the seed (binaries placed locally by the owner, same as brand images) |

| 2026-11-29 | Shop toolbar + email connected + forgot password (owner requests) | Shop: sidebar removed, category chips and the full filter bar (search, size, colour, fabric, price, sort, in stock) now sit at the TOP of the product list, grid is full width. Email is real now: SMTP mailer (nodemailer) sends verification and password reset emails when SMTP_HOST/SMTP_USER/SMTP_PASS are set (Gmail app password for gade.official01@gmail.com), links built from APP_URL; log fallback otherwise. Forgot password flow: /forgot-password (silent about account existence) emails a single use 1 hour reset link to /reset-password/[token]; resetting revokes every session. Links added on the login form, the change password page and the account dashboard. Proxy allowlist gained both routes so the pages work during coming_soon. Seed fix: re-running `pnpm db:seed` now RESETS the Super Admin password to SUPER_ADMIN_PASSWORD (recovery path after a placeholder env locked the owner out); owner must also replace the placeholder SESSION_SECRET and SUPER_ADMIN_PASSWORD in BOTH .env.local and .env |

| 2026-11-29 | Correction: email provider is Resend, not Gmail SMTP (owner) | The owner rejected the Gmail app password approach (customer mail must not run through the admin's personal mailbox) and asked for a proper email service. Mailer rewritten on the Resend API (RESEND_API_KEY + EMAIL_FROM); nodemailer removed. Until the store domain is verified in Resend, delivery is limited to the account owner's inbox (Resend test mode), which is enough to test the full reset flow personally |

| 2026-11-29 | Design pass 3, modern editorial (owner: site still felt like simple HTML) | Black announcement bar over the header (MORE FOR LESS · COD · nationwide shipping); footer inverted to black with light social icons (SocialIcons gained a tone prop, Coming Soon keeps the default); login/signup/forgot/reset pages get black header bands. Home hero photo replaced with a new high resolution editorial rail photograph (`public/brand/home-hero.png`, generated; binary placed locally by the owner) that fills its frame sharply instead of the pixelated cropped plate, headline scaled up; category tiles are now photo tiles; a black full collection CTA band closes the home page. Account area: black profile band with initial tile, name and email over the light grey shell background |

| 2026-11-29 | Owner feedback round + admin redesign (owner: remove announcement strip and the black/white/grey band, soften the account band, admin felt like plain HTML) | Announcement strip removed; home CTA band removed; account profile band softened from pure black to charcoal. Admin rebuilt: black sidebar with icon navigation and active section highlighting (horizontal scroll row on mobile), user identity and sign out pinned in the sidebar, every admin page animates in. Dashboard is now live: orders, revenue, products and low stock stat cards, recent orders with status pills, low stock warnings, icon section cards and a New product shortcut. Products list shows a picture thumbnail per product with status pills and compact Edit/Activate actions; picture upload, reorder and delete already live on each product's edit page and the list now leads straight there. The hydration console error the owner saw is caused by a browser security extension injecting bis_* attributes (not site code) |

| 2026-11-29 | Product pictures round (owner: add pictures while creating a product, front + back slots, up to 5 per product, hover flips to the back on the shop) | The New Product form has a Pictures section with five labelled slots (Front, Back, Extra 3 to 5), validated before creation and saved with the product. saveProductImage enforces the 5 picture cap for every path. The edit page labels each picture Front, Back or Extra, shows the count of 5, and blocks uploads at the cap. Shop product cards crossfade to the back picture on hover when one exists (front only cards keep the gentle zoom). Generated studio back photographs for the Essential Crew Neck Tee and the Slim Fit Oxford Shirt and wired them as picture 2 in the sample catalog and seed |

| 2026-11-29 | Final slice (M6 + M7 + M8) | Reviews end to end (FR-REV-1..5): write after delivery only, up to 3 photos with JPEG metadata stripped, one per product, 7 day edit window, moderation queue, rating summary with distribution and verified purchase badges. Returns completed (FR-ORD-8/9): itemised requests with reason + photo, admin approve (refund + restock via the new `return` stock movement) or decline. Editable store pages with version history (FR-ADM-2) and drafted default texts for owner approval. TOTP two factor (FR-AUTH-9): hand rolled RFC 6238 implementation with RFC test vectors, enrolment + recovery codes, signed challenge cookie at login. Rate limiting with lockout (FR-AUTH-7). Analytics per PRD section 7 with CSV export (FR-ADM-4/5). Security headers; sitemap, robots and product JSON-LD (FR-SHOP-7). A to Z verification: 122 tests pass, lint/typecheck/palette pass, build passes, 50/50 runtime route checks pass in both phases, all internal links and image assets verified. Remaining before launch: owner flips the phase in Brand Settings, APP_URL/domain for absolute sitemap URLs and Resend, uploads to cloud storage for Vercel, full CSP (nonce plumbing), FR-NTF order lifecycle emails |

| 2026-11-29 | Quick add + colour swatches (owner request, after a reference card he shared) | Shop cards rebuilt: hovering a product picture slides up an Add to Basket bar (round bag button on touch screens); the bar opens a size strip and picking a size adds that variant to the basket without opening the product page (sold out sizes are struck through and disabled; one size products add in a single tap). Colour swatches under the price use the colour's own photo as the swatch and swap the card picture, name label included; per colour, picture 1 is the front and picture 2 the back, keeping the hover crossfade where a back exists and the zoom where it does not. Pictures gained an optional colour tag (ProductImage.colour + migration 20261129210000_image_colour); admins set it per picture on the product edit page (validated against the product's variant colours, audited). Sample catalog: the tee now shows Black, White and Charcoal photos (white and charcoal fronts generated), the sweater Charcoal and Black; seed backfills colour tags by URL. 130 tests pass (8 new card colour tests), lint/typecheck/palette/build pass, shop smoke verified (bar + swatches in the grid, all new photos serving). Note: PR #21 (final slice) also touches catalog.ts and TRACK.md in different areas; if both are open, merge #21 first and this branch may need a small conflict tidy in TRACK.md only |

| 2026-11-29 | Card hover fix (owner feedback) | The back picture crossfade (and front zoom) now triggers only while the pointer is over the picture itself (named group on the image area), not when hovering the name, price or colour swatches below it. The Add to Basket bar is slimmer (vertical padding reduced on the bar, the added state and the size strip) to match the owner's reference |

| 2026-11-29 | Strict QA pass (owner request) | Full audit of auth, staff and email with a real database harness (16 integration scenarios, all passing) plus HTTP session checks. FIXED: (1) a failed verification email (for example Resend test mode refusing a non-owner address) threw AFTER the account row was created, so signup showed an error while the account silently existed and retrying only said the email was taken — signup now completes and logs the failure; (2) there was no way to resend a verification email, stranding unverified accounts — new resendVerification service (silent, enumeration safe), a rate limited action, and a Resend button on the account page; (3) a staff member holding staff.manage could suspend or deactivate the Super Admin and lock the owner out — the staff service now refuses Super Admin targets for non-Super Admin actors, refuses self status changes, and refuses permission writes on non-staff accounts; (4) the login lockout message could read "2 minute" — pluralisation fixed. VERIFIED HEALTHY: single use + rotating email tokens, reset flow revokes all sessions, suspension kills live sessions on the next request, forced first-login password change is enforced by the admin layout with no loop, guest checkout rule enforced in the action AND the service, address/return ownership scoping, per-transition order permissions, no stock writes outside the inventory service, confirmation page leaks no order data, email links reachable in the Coming Soon phase |
| 2026-11-29 | Transparent logo fix (owner report: logo shows as a black box on the website) | Root cause: the original logo is cream lettering baked onto a solid black JPEG (`public/brand/gade-logo.jpg`), so on light surfaces it rendered as a black rectangle. Fix: the artwork was re-cut as transparent PNGs (wordmark 1202x274 in near-black and cream #EFE9DB, plus full 1202x547 and mark-only 324x291 variants in both tones). New pure helper `resolveLogoSrc(logoSrc, tone)` + `isBuiltInLogo` in `src/lib/logo.ts`: built-in assets (new default, light cutting, and the legacy JPEG a stored `logo_src` may still hold) map to the tone's transparent wordmark; admin-uploaded logos (`/brand/logo-vN.*`) render as-is. `<BrandLogo />` gained a `tone` prop (default `"dark"` for light surfaces, `"light"` for dark/black surfaces) and renders built-ins at the 1202x274 aspect (custom uploads keep 1600x665). Tone set at all 14 usage sites: light on the black bands (login, signup, forgot password, reset password, login verify, admin sidebar, store footer), dark on light surfaces (store header, Coming Soon header + footer over the light design plates, change password, verify email, admin brand preview, print page). `DEFAULT_BRAND.logoSrc` is now `/brand/gade-logo-wordmark-black.png` with `DEFAULT_LOGO_SRC_LIGHT` documented in the brand service; Coming Soon OG/Twitter images point at the transparent wordmark; `public/assets/README.md` asset table updated and the FR-BRAND-1 logo-format item closed. The PNGs are binaries and cannot go through the per-file GitHub API: the owner places `gade-logo-wordmark-black.png` and `gade-logo-wordmark-cream.png` (plus the optional full/mark variants) into `D:\GADE\public\brand\` locally. No schema change, so no migrate/seed steps after pulling; a stored `logo_src` pointing at the legacy JPEG is upgraded in code, no data change needed |
| 2026-11-30 | Audit fix pass 1 of 5 — security core (production readiness audit, 29 Nov 2026) | CRIT-01: the two-factor challenge cookie was HMAC-signed with an EMPTY key whenever SESSION_SECRET was unset — the signer now refuses to run without a secret of at least 32 characters, and env validation fails fast in production when DATABASE_URL is missing or SESSION_SECRET is missing/short (MIN-29). MAJ-08: the analytics CSV export now neutralises spreadsheet formula injection (customer fields starting with = + - @ are quote-prefixed) and quotes the date column so its comma cannot shift columns. MIN-01: product JSON-LD escapes "<" so a crafted product name cannot break out of the script block. MIN-03: login verifies against a dummy argon2id hash when the account does not exist, removing the timing side channel that revealed registered emails. MIN-04: TOTP codes can no longer be replayed inside their validity window — new User.totpLastCounter (migration 20261130000000_totp_last_counter), matchTotpCounter helper, verifySecondFactor records the accepted counter and rejects repeats. 137 tests pass (3 new), lint/typecheck/palette/build pass. After merging: pnpm db:deploy for the new migration, then restart |
| 2026-11-30 | Audit fix pass 2 of 5 — rate limiting, uploads, sessions | MAJ-07: rate limiting rebuilt — counters now live in a new rate_limit_counters table (migration 20261130010000_rate_limit_and_session_activity) so limits hold across serverless instances, with the in-memory Map kept only as the no-database fallback; login and 2FA attempts count against the email AND the client IP (per-IP ceiling 25 vs 5 for the account key, so an attacker locks out their own network instead of the victim's account); signup is now limited too (5 attempts per email, 10 per IP per window) closing the account-spam and verification-email abuse path; stale keys are cleaned opportunistically. MIN-02: all upload paths (customer photos, product pictures, logo) now share src/server/image-data.ts — the real format is sniffed from magic bytes (the browser MIME type is never trusted and a mismatch is rejected), metadata is stripped for PNG (chunk filter) and WebP (EXIF/XMP chunk drop + VP8X flag clear) as it already was for JPEG, customer photo filenames use crypto random bytes, and SVG logos are no longer accepted. MIN-09: password changes now rotate the session (all sessions revoked, a fresh token issued) and staff/super-admin sessions idle out after 24h via a new sessions.last_used_at column (touched at most every 15 minutes); customer sessions keep the 30 day absolute expiry. 143 tests pass (6 new/updated), lint/typecheck/palette/build pass. After merging: pnpm db:deploy, then restart |
| 2026-11-30 | Audit fix pass 3 of 5 — order and stock integrity | MAJ-01: stock decrements are now a single atomic conditional UPDATE (new adjustStockTx core in the inventory service) so concurrent checkouts can no longer oversell or desync the movement ledger, and reserveStock checks availability INSIDE its transaction under per-variant row locks (SELECT ... FOR UPDATE, sorted to avoid deadlocks). MAJ-02: checkout is idempotent — Order gained a unique checkout_id (migration 20261130020000_order_checkout_id); placeOrder returns the existing order on a replayed submit, and a raced duplicate create resolves to the winner's order via the P2002 path. MAJ-03: order creation, all stock decrements and reservation consumption now commit in ONE transaction (the old manual compensation loop is gone). MAJ-04: transitionOrder applies the status write, the event and all restocks in one transaction, guarded on the validated status (updateMany count must be 1). MAJ-05: a refund out of a return request now restocks ONLY the items on that request and marks the payment partially_refunded when the request covers part of the order (previously every line was restocked and the payment marked fully refunded). MAJ-06: createReturnRequest validates status, the return window and a non-empty item selection BEFORE creating anything, and deletes its row if the transition still fails — no more permanent orphan requests blocking future returns; zero-item requests are rejected. RUNTIME VERIFIED against a real PostgreSQL (all 10 migrations + seed): concurrent decrements on stock 1 give exactly one success in 3 of 3 rounds with the ledger summing to the stock; a replayed placeOrder returns the same order with stock decremented once; a 1-of-2-item return restocks only the returned variant and lands on partially_refunded; rejected return attempts leave zero request rows. 143 tests pass, lint/typecheck/palette/build pass. After merging: pnpm db:deploy, then restart |
| 2026-11-30 | Audit fix pass 4 of 5 — frontend, accessibility, SEO | MAJ-09 (owner approved palette adjustment): medium grey darkened from the original value to #6B6B6B in tokens.css and the palette checker — small text measured 4.48:1 on white and 4.00:1 on light grey, below WCAG AA 4.5:1; the new value measures 5.4:1 / 4.9:1 in the same grey family (one-line revert in tokens.css if the owner prefers the original). MAJ-10: the admin sidebar is now print:hidden, so packing slips print clean (the page always claimed the chrome was hidden on paper; now it is). MAJ-11: branded not-found, error (with retry) and loading pages added at the root, plus shop and account loading skeletons — bad product URLs no longer land on the framework default. MAJ-12: metadataBase is set from APP_URL and product pages emit full Open Graph + Twitter cards with the product photo and a canonical URL. MIN-10: the dead text-grey class (17 uses, rendered no colour at all) replaced with text-medium-grey. MIN-11: skip-to-content links in the storefront shell and admin layout. MIN-12: form inputs no longer suppress the global focus outline. MIN-13: the reduced-motion block now neutralises Tailwind transitions/animations too, not just the custom classes. MIN-14: Inter is actually loaded via next/font (self-hosted, --font-inter variable wired into the theme) instead of silently falling back to system fonts. MIN-15: mobile nav landmark renamed to distinguish it from the desktop nav. MIN-16: the header search icon is honestly labelled "Browse the shop". MIN-17: the bag link's accessible name carries the item count ("Your bag, 3 items") via a new CartLink client component; the badge bubble is aria-hidden. MIN-18: footer column headings are h2 (no more h1 to h3 jump). MIN-19: return photos render through next/image at 96x96 on the account and admin order pages. MIN-20: password hints are tied to their inputs with aria-describedby on signup and change-password. MIN-21: the decorative back-view card image uses an empty alt. 143 tests pass, lint/typecheck/palette/build pass. After merging: restart only |
| 2026-11-30 | Audit fix pass 5 of 5 — platform, DevOps and the remaining minors | MAJ-13 (partial, owner action remains): CI and the lockfile still cannot be pushed through the per-file GitHub API — the owner pushes pnpm-lock.yaml and .github/workflows/ci.yml from his clone (exact commands in the PR). MAJ-14: Prisma datasource gained directUrl (DIRECT_URL in .env.example) so migrations stop stalling on Neon's pooled endpoint (the P1002 failures). MAJ-15: pnpm audit is now CLEAN — pnpm-workspace.yaml overrides pin deepmerge-ts ^8.0.0 and effect ^3.22.1 (the fixed lines inside Prisma's config chain; a bare >= range first pulled effect 4.x and broke prisma generate, caught and corrected during this pass). MAJ-16: all 9 product photos and the home hero re-encoded from PNG to WebP q80 — 11.9 MB down to 467 KB total; sample catalog and the home hero reference the .webp files and the seed removes the exact legacy PNG row each WebP replaces; the binaries are placed by the owner (they cannot go through the API). MAJ-17: new /api/health endpoint (status + database ok/not_configured/down with 503). MAJ-18: uploads now go through src/server/storage.ts — local disk by default, Cloudinary (signed upload, no SDK) when CLOUDINARY_* env vars are set, so production on an ephemeral host keeps its files; next/image allows res.cloudinary.com. MAJ-19: order lifecycle emails built (FR-NTF-1) — confirmation on placement, shipped with courier/tracking, delivered; failures are logged and never break checkout or a transition, and the idempotent replay path never double-sends. MIN-05: the Coming Soon gate's dotted-path bypass now only allows known asset extensions. MIN-06: getVariantDetails fetches only the requested variants from the database and never substitutes sample products on a database failure (sample fallback remains only for the no-database preview mode). MIN-07: order history capped at 100, the review moderation queue at 200 (analytics aggregation deliberately left uncapped, it computes totals). MIN-08: review bodies capped at 1000 characters and the edit-window check now runs before any photo is saved (no more orphaned files from rejected edits). MIN-22: Playwright is installed with a config and four smoke specs (home, health, branded 404, shop through the preview gate) — pnpm test:e2e is real now; browsers install once per machine. MIN-23: .nvmrc pins Node 22 and package.json declares engines >=20. MIN-25: next.config drops X-Powered-By and serves AVIF then WebP. MIN-27: /public/reviews/ and /public/returns/ are gitignored. MIN-28: a Content-Security-Policy-Report-Only header ships (enforcement still needs nonce plumbing). NOT in this pass: MIN-24 (Prisma 7) stays a separate migration project — Prisma 7 requires driver adapters and is not a drop-in fix. 143 tests pass, lint/typecheck/palette/build pass, pnpm audit clean, runtime smoke verified (health endpoint, shop serving .webp images, hero 200). After merging: pnpm install (new dev dependency + overrides), set DIRECT_URL in both env files (direct host, no -pooler), place the 10 WebP files from chat into public/products and public/brand, pnpm db:seed (swaps the sample image rows to WebP), restart |
| 2026-11-30 | Audit follow-up 1 of 2 — permanent integration suite, backup runbook, CI attempt | The audit's one-off money-path reproductions are now a permanent suite: tests/integration (vitest.integration.config.mts, `pnpm test:integration`) boots a throwaway PostgreSQL via embedded-postgres, applies all migrations + seed, and runs TC-01 (concurrent decrements: exactly one winner, ledger agrees), TC-02 (replayed checkout: one order, stock decremented once), TC-03 (partial return restocks/refunds only its items, partially_refunded) and TC-05 (rejected return attempts leave zero rows) against the REAL services — 5 tests, all passing at delivery; GADE_IT_DATABASE_URL is supported for containers that provide their own local server. docs/backup-restore.md documents the Neon point-in-time restore path, portable pg_dump backups and a pre-launch restore drill (MAJ-17's documentation gap). MAJ-13: this PR also attempts to carry .github/workflows/ci.yml; the lockfile still needs the owner's git push. After merging: pnpm install, then pnpm test:integration to verify |
| 2026-11-30 | Audit follow-up 2 of 2 — CSP enforced, TOTP enrolment QR | MIN-28 closed for real: the Content-Security-Policy is now ENFORCED, generated per request in src/proxy.ts with a script nonce + 'strict-dynamic' (the report-only header in next.config.ts is gone). The root layout reads the request headers so every page renders per request and Next stamps the nonce onto its scripts — statically prerendered shells (cart, checkout, 404) shipped nonceless scripts the policy blocked, verified with Playwright (headless Chromium console capture across home, shop, product, login, cart, checkout, admin and 404: 50 violations before the layout change, 0 after). TOTP enrolment now shows a scannable QR code (qrcode package, server-rendered SVG) on /account/security, both on first setup and when returning to a pending enrolment, with the manual key kept as fallback. 143 unit tests pass, lint/typecheck/palette/build pass. After merging: pnpm install, restart. Merge AFTER follow-up 1 (package.json and TRACK.md in this PR are supersets of that PR's versions — on conflict, take this PR's) |
| 2026-11-30 | Hotfix — CSP allows eval in development only | The enforced CSP from follow-up 2/2 broke `pnpm dev`: React's development build uses eval() to reconstruct component stacks (and Turbopack's dev runtime needs it), so every dev page raised the eval() error. src/proxy.ts now appends 'unsafe-eval' to script-src ONLY when NODE_ENV=development; production keeps the strict policy (verified: dev header carries 'unsafe-eval', production does not). After merging: restart the dev server |
| 2026-11-30 | Owner request — Home nav link + floating WhatsApp button | The storefront nav (desktop and mobile) now starts with a Home link to the landing page, alongside the logo link. New WhatsAppFloat component in the storefront shell: a small round black button fixed to the bottom corner of every storefront page with the official WhatsApp glyph (Simple Icons path), deep-linking to the store's WhatsApp chat via the same buildWhatsAppUrl + Brand Settings number/prefill as the footer (renders nothing when no number is set). Kept in the locked palette (black disc, white glyph) rather than WhatsApp green. 143 tests pass, lint/typecheck/palette/build pass, runtime smoke verified (Home in both navs, float link wa.me/923001896186 on /shop). After merging: restart only |
| 2026-12-01 | Owner request — eye icon removed from Coming Soon | The visible eye-icon preview button is removed from the Coming Soon page (owner asked after deploying to Vercel). The private preview mechanism itself is unchanged: the owner can still reveal the store per-browser by visiting /?preview=live once (and /?preview=off to clear it), and /admin + /login were never gated. Comments in page.tsx, site.ts and proxy.ts updated to describe the URL instead of the icon. 143 tests pass, lint/typecheck/palette/build pass, runtime smoke verified (no preview link in the Coming Soon HTML, ?preview=live still sets the cookie and reveals the store). After merging: Vercel redeploys automatically on push |
| 2026-12-03 | Owner fixes — variants, stock entry, password eye | Owner reported after go-live that variants could not be added completely, stock could not be typed into its box, and admin/staff felt broken; a full runtime reproduction against a real PostgreSQL (Playwright, seeded DB) separated real defects from design friction. REAL DEFECTS FIXED: (1) reusing a SKU or slug threw an unhandled Prisma P2002 and landed on the generic error page, losing the whole form — products and categories actions now translate it into a plain "already exists, change it" message. (2) A create-form variant row with size/colour/price but no SKU was silently skipped; it now errors by name. (3) The create form's five fixed variant rows are replaced by dynamic rows (add/remove up to 24) whose SKU auto-fills from colour + size (BLACK-M) and can be typed over; the action reads the submitted row count. STOCK, THE OWNER'S WAY: stock used to be a read-only box on the product page and only +/− deltas on the Inventory page, so typing the number on hand added it on top. New inventory.setStock computes the delta to an exact target inside one transaction and records it in the ledger (reason "adjustment", note "Stock set to N"); the product page variant rows and the Inventory page both gained a Set stock control next to the existing one. The set-stock schema parses the raw string so a cleared field errors instead of silently zeroing stock. PASSWORDS: every password field (login, signup, reset, change password, staff create, 2FA disable) now uses a shared PasswordInput with an eye show/hide toggle (new EyeIcon/EyeOffIcon in the locked stroke style). VERIFIED WORKING, UNCHANGED: admin login/dashboard, product create with distinct SKUs + initial stock, add-variant, delta adjustments, staff create + permission save/persistence, signup with mobile, unverified-email login (FR-AUTH-3), guest-checkout gate (FR-CHK-1/2, setting in Shipping), cart surviving the auth round trip, checkout, order placement with stock decrement (5 to 4 in the repro), admin order list/detail/transitions and totals. 148 unit tests pass (5 new), lint/typecheck/palette/build pass; full Playwright E2E of every fixed flow run twice on fresh seeds. After merging: restart only (no migrations) |
