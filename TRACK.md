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

- **One short branch per slice**, for example `slice/S0.1-repo-tooling`.
  A milestone is 5 to 12 slices; a milestone never gets one long-lived
  branch or one huge pull request.
- Every slice opens a **pull request into `main`** and is **squash-merged**.
- **Nothing goes straight to `main`.**
- Every pull request lists the **`FR-…` requirement IDs** it covers and its
  **test results** (`pnpm lint`, `pnpm typecheck`, `pnpm check:palette`,
  `pnpm test`, plus `pnpm test:e2e` for changes that touch user flows).
- Each milestone below will be split into small slices of its own when it is
  started, following the same rule.

## Slice and milestone plan

### Phase S0 — Foundations for Phase 1

| ID | Slice | Status |
| --- | --- | --- |
| S0.1 | Repo tooling — Next.js + TypeScript strict scaffold, lint, typecheck, palette-check script, Vitest smoke test, CI, this tracker | In progress |
| S0.2 | Design tokens + palette enforcement — `src/styles/tokens.css` with the five locked colours, Tailwind wired to the tokens only | Not started |
| S0.3 | Database foundation — Prisma schema for `site_settings` and `brand_assets`, seed for the first Super Admin and default settings | Not started |

Notes on sequencing: Tailwind lands in S0.2 (not S0.1), Prisma lands in S0.3
(not S0.1), and Zod lands with the first slice that validates input. This
keeps every slice small, testable and reviewable on its own.

### Phase P1 — Coming Soon + Brand Settings

| ID | Slice | Status |
| --- | --- | --- |
| P1.1 | Brand service + `<BrandLogo />` + brand assets — `getBrand()`, the received logo and hero assets committed, logo served at a fixed height with automatic width, never typed text | Not started |
| P1.2 | Coming Soon page — FR-P1-1 to FR-P1-8: header (logo left, WhatsApp icon right, no nav/search/cart/account), hero with the hanger photograph, exact locked copy, footer (logo, Instagram, Facebook, copyright), SEO/Open Graph, every other public route redirects to `/` while `site.phase` is `coming_soon`, "Notify me" form only behind its flag (default off) | Not started |
| P1.3 | Brand Settings admin + phase switch — Super Admin only (`brand.manage`): logo upload with versions and rollback, WhatsApp number, social URLs, hero image, and the `site.phase` switch (`coming_soon` / `live`), all audit-logged | Not started |

### Phase 2 milestones

Each milestone is split into small slices when it is started.

| ID | Milestone | Status |
| --- | --- | --- |
| M1 | Foundation — auth (DB-backed sessions, argon2id), RBAC (`requirePermission(...)` / `requireRole(...)` on every server action, route handler and admin page), staff permission flags, audit log, environment validation | Not started |
| M2 | Catalog admin — categories, products, variants (SKU, price in integer paisa, stock), product images, stock movements only through `services/inventory.ts` | Not started |
| M3 | Storefront — browse, search, filters, sort, product page, reviews display, guest cart in browser storage | Not started |
| M4 | Checkout / COD / orders — login or signup at Proceed to Checkout (guest-checkout setting exists, default off), addresses, shipping zones, stock reservations, COD rules, order state machine via `orders.transition()` only | Not started |
| M5 | Online payments — payment provider behind an interface, Easypaisa, JazzCash, cards on the provider's hosted page only, signed and idempotent webhooks as the source of truth for payment success | Not started |
| M6 | Reviews / account / returns / pages — photo reviews after delivery, customer account, returns flow, shipping/returns/privacy/terms pages | Not started |
| M7 | Analytics / hardening — Super Admin analytics, security and performance hardening | Not started |
| M8 | QA and launch — full end-to-end and accessibility testing, mobile (360 px) and desktop checks, flip `site.phase` from `coming_soon` to `live` | Not started |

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

## Open conflicts for the client — do not resolve without a client decision

These are flagged, not decided. Work that depends on them must not guess.

1. **Coming Soon supporting line.** The supplied Coming Soon design image
   (1600 x 900, received 2026-11-28) uses the supporting line
   "A new perspective on everyday fashion." The locked copy in PRD LC-5 and
   `AGENTS.md` section 2.2 is
   "Quality you'd expect. Prices you'll appreciate."
   A client decision is needed **before slice P1.2**.
2. **Logo format.** The supplied logo (1600 x 665 JPEG, received
   2026-11-28) has cream lettering on a black background and is not
   transparent. FR-BRAND-1 prefers SVG, or PNG/WebP with transparency.
   A transparent / SVG version, or written client approval of this version,
   is needed **before slice P1.1**.

Both assets were received on 2026-11-28. Their binary files will be
committed in slice P1.1 — GitHub snapshot pushes are text-only, so binaries
are deliberately not part of S0.1. See `public/assets/README.md`.

Other inputs still not received (from `MEMORY.md`): official logo files in
final form, WhatsApp number, Instagram and Facebook URLs, return / shipping
/ privacy / terms text, payment provider choice, courier partners and
delivery rates, COD rules, size charts, domain and hosting decisions. Use
clearly marked placeholders until they arrive; never invent business rules.

## Status log

| Date | Slice | What happened | Next |
| --- | --- | --- | --- |
| 2026-11-28 | S0.1 | Repo tooling slice started: scaffold, checks, CI and this tracker | Finish S0.1 checks, open its pull request, then S0.2 |
