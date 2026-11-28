# AGENTS.md — GADE

Instructions for AI coding agents and developers working in this repository. Read this file first, then `PRD.md` (what to build) and `ARCHITECTURE.md` (how it is built). If anything conflicts, the order of authority is: written client decisions, `PRD.md`, `ARCHITECTURE.md`, this file.

## 1. Project in One Paragraph

GADE is a minimalist, monochrome clothing and lifestyle e-commerce site for Pakistan (currency PKR, time zone Asia/Karachi). It ships in two phases on one codebase: **Phase 1** a "Coming Soon" page, **Phase 2** the full store with customer accounts, orders, photo reviews, an Admin and Staff dashboard, and analytics. A Super Admin setting (`site.phase`) switches between them.

## 2. Hard Rules (never break these)

### 2.1 Design (locked by the client)

1. The **only** interface colours are: Black `#000000`, Charcoal `#252525`, White `#FFFFFF`, Light Grey `#F2F2F2`, Medium Grey `#777777`. Use the tokens in `src/styles/tokens.css`. Never write another hex, `rgb()`, `hsl()` or default Tailwind colour class. Product photographs are the only coloured content.
2. **Forbidden:** bright colours, gradients, heavy shadows, `box-shadow` on UI elements, decorative clutter, parallax, autoplay, animations longer than 250 ms. Only quick fades. Respect `prefers-reduced-motion`.
3. Errors, success, disabled and status states use icons, weight, borders and the monochrome badge styles in the Project Details PDF (sections 4.4 and 4.5). Do not introduce red, green or any other colour.
4. Medium Grey `#777777` is only for placeholders, disabled states, non-essential captions, and text 18 px or larger. Anything essential uses Charcoal or Black.
5. The wordmark is **only** rendered with `<BrandLogo />` from the uploaded asset. Never type "GADE" as styled text to stand in for the logo. Never hard-code a logo file path.
6. Corners are square or at most 2 px radius. Buttons: Primary is Black fill with White text; Secondary is White with 1 px Charcoal border.

### 2.2 Phase 1 page (exact copy and structure)

- Copy, character for character: `COMING SOON`, `MORE FOR LESS.`, `Quality you'd expect. Prices you'll appreciate.`, `© 2026 GADE. All rights reserved.`
- Header: logo (left), WhatsApp icon (right). **No** nav links, Instagram, search, cart or account icons in the header.
- Hero: Light Grey `#F2F2F2`, centered, the supplied hanger photograph, then in order: heading, tagline, thin divider, supporting line. No clothing. No extra promotional text.
- Footer: logo, Instagram icon, Facebook icon, copyright.
- All text is real HTML text, never baked into images.
- Do not add a "Notify me" form unless the `coming_soon.notify_form` flag is turned on (default off).

### 2.3 Business and security

1. **Never trust the client** for prices, totals, stock, permissions, payment status or order status. Recompute on the server.
2. **Every** server action, route handler and admin page must call `requirePermission(...)` or `requireRole(...)`. Hiding a button is not security.
3. Money is **integer paisa**. Never use floats for money. Currency is PKR.
4. Stock changes only through `services/inventory.ts` using the atomic reservation and deduction queries, and always create a `StockMovement`. Never write `stockOnHand` directly elsewhere.
5. Order status changes only through `orders.transition()` (state machine in PRD section 6). No direct `UPDATE orders SET status`.
6. Payment webhooks: verify signature, insert the `PaymentEvent` first (unique constraint), be idempotent. The webhook, not the browser redirect, decides payment success.
7. **Never** store, log or transmit raw card data. Cards use the provider's hosted page.
8. Never log passwords, session tokens, reset tokens, full payment payloads or full personal data.
9. Never hard-delete orders, payments, audit logs or stock movements.
10. Uploads: validate real MIME type and size, re-encode images, strip metadata, use random storage keys, sanitize SVG, keep unapproved review photos private.
11. Do not add or change dependencies casually. Prefer what is already in `package.json`. New packages need a one-line justification in the pull request.
12. Do not commit secrets. Use environment variables and `server/env.ts` validation.

## 3. Tech Stack (summary)

Next.js (App Router) + React + TypeScript strict; Tailwind with locked tokens; PostgreSQL + Prisma; Zod; DB-backed sessions with argon2id; S3-compatible storage or Cloudinary behind an interface; transactional email provider behind an interface; jobs via a `jobs` table and cron endpoints; Vitest and Playwright; pnpm. Details in `ARCHITECTURE.md`.

## 4. Commands

```bash
pnpm install                  # install dependencies
pnpm dev                      # run locally
pnpm build                    # production build
pnpm lint                     # ESLint
pnpm typecheck                # tsc --noEmit
pnpm check:palette            # fails if any colour outside the 5 tokens is used
pnpm test                     # unit and integration (Vitest)
pnpm test:e2e                 # Playwright end-to-end and accessibility
pnpm prisma migrate dev       # create and apply a migration locally
pnpm prisma migrate deploy    # apply migrations in staging/production
pnpm db:seed                  # seed first Super Admin and defaults (development)
```

Before finishing any task run: `pnpm lint && pnpm typecheck && pnpm check:palette && pnpm test`. For changes that touch user flows also run `pnpm test:e2e`. If a command is missing from `package.json`, add it and note it in the pull request.

## 5. Repository Map

```
prisma/               schema, migrations, seed
src/app/              routes: (public), (auth), account, admin, api
src/components/       ui (design system), brand, shop, account, admin
src/server/           auth, rbac, services (business logic), providers, jobs, audit, env, db
src/lib/              utilities and formatting (PKR, Asia/Karachi dates)
src/styles/tokens.css the only place colours are defined
tests/                unit, integration, e2e
scripts/              palette check, break-glass admin recovery, CSV tools
```

Rules of placement:
- Business logic lives in `src/server/services/*`, not in components or route files. Routes and actions are thin: authenticate, authorize, validate, call a service, return.
- Components never talk to the database directly.
- Shared validation schemas (Zod) live next to the service and are reused by the form.

## 6. Coding Conventions

- TypeScript strict; no `any` without a comment explaining why. Prefer explicit return types on service functions.
- Validate all external input with Zod at the boundary (forms, route handlers, webhooks, CSV import).
- Use database transactions for anything that touches more than one table in a business operation (orders, stock, payments, refunds, brand changes).
- Dates stored UTC, displayed and aggregated in `Asia/Karachi`. Use helpers in `src/lib/time.ts`.
- Format money only with `formatPKR(paisa)`.
- Error handling: return typed errors to the UI with human messages; log technical details server-side. Never expose stack traces or whether an email is registered (password reset and login messages stay generic).
- Naming: files in kebab-case, components in PascalCase, functions in camelCase, database tables snake_case via Prisma mapping.
- Keep functions small and tested. No dead code, no commented-out blocks, no TODOs without an issue reference.
- Accessibility is part of the feature: semantic HTML, labels, `alt` text, visible focus, 44 px tap targets, keyboard operability.
- Performance: use the framework image component with explicit sizes, lazy-load below the fold, avoid adding client JavaScript to the Phase 1 page.
- SEO: every public page sets title, description, canonical and Open Graph. Admin, account and checkout are `noindex`.

## 7. Working Method for Agents

1. **Read before writing.** Open the relevant PRD requirement IDs and the related service and tests. Do not guess behaviour that the PRD defines.
2. **Plan small.** For a task, state which `FR-…` IDs you are implementing, then make the smallest coherent change.
3. **Write or update tests first or alongside**, especially for pricing, stock, permissions, state transitions, webhooks and analytics.
4. **Do not change locked decisions** (section 2) even if it seems like an improvement. Propose it in the pull request description instead.
5. **Ask when the decision belongs to the client** (see section 9). Do not invent business rules such as delivery rates, return windows or policy text. Use configurable settings with safe defaults.
6. **Migrations:** one logical change per migration, backward compatible with the previous release (expand, then contract). Never edit an applied migration.
7. **Commits:** small and descriptive, referencing requirement IDs, for example `feat(orders): enforce state machine transitions (FR-ORD-3)`.
8. **Pull request description:** what changed, which requirements, how it was tested, screenshots for UI (mobile and desktop), and any follow-ups or open questions.

## 8. Testing Expectations

| Change touches | Required tests |
|---|---|
| Pricing, shipping, totals | Unit tests with edge cases (free-delivery threshold, COD fee, rounding to paisa) |
| Stock, cart, checkout | Integration tests including the concurrency case (N buyers, 1 unit, exactly 1 order) |
| Order status | Unit tests for every allowed and disallowed transition; permission tests |
| Payments | Webhook tests: valid, invalid signature, duplicate, out of order, late success after expiry |
| Auth and RBAC | Tests that each role can and cannot do each protected action; suspended user is rejected immediately |
| Brand and logo | Test that a logo change updates every location listed in `ARCHITECTURE.md` 7.4, and that a malicious SVG is neutralised |
| UI | Accessibility check (axe), keyboard path, palette check, screenshots at 360, 768, 1440 px |
| Analytics | Fixture-based tests against the definitions in PRD section 7 |

## 9. Needs a Human Decision (do not decide alone)

- Choice of payment provider and any provider credentials.
- Final return, shipping, privacy and terms text.
- Delivery zones and rates; COD fee and limits.
- Any new colour, typeface, layout change or extra element on the Phase 1 page.
- Changing role permissions or making a Super Admin-only capability delegable.
- Dropping or weakening any security control.
- Deleting data in production, restoring backups, rotating secrets.

## 10. Definition of Done

A task is done only when all of these are true:

- Meets its `FR-…` acceptance criteria.
- Follows every rule in section 2.
- Permissions enforced on the server; inputs validated; errors handled gracefully.
- Tests added or updated and passing; lint, typecheck and palette check clean.
- Works on a 360 px wide phone and on desktop; keyboard accessible.
- No console errors or warnings; no secrets or personal data in logs.
- Audit log entries written for sensitive changes.
- Documentation updated if behaviour, settings or environment variables changed.

## 11. Common Pitfalls (avoid)

- Adding a "nice" red error or green success colour. Use icon, weight and border instead.
- Rendering the brand name in a font instead of the logo asset.
- Calculating totals in the browser and trusting them.
- Updating stock or order status with direct queries.
- Treating the payment redirect as proof of payment.
- Forgetting that Gmail is not required: accept any valid email address.
- Caching admin or checkout pages.
- Showing the full storefront to the public while `site.phase` is `coming_soon`.
- Letting the logo stretch: always fix height and let width follow.
- Using `#777777` for important small text.
