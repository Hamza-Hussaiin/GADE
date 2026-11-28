# GADE — Architecture

| | |
|---|---|
| **Version** | 1.0 (28 November 2026) |
| **Scope** | Phase 1 (Coming Soon) and Phase 2 (storefront, accounts, admin) on one codebase |
| **Related** | `PRD.md` (what to build), `AGENTS.md` (how to work in the repo) |

Requirement IDs (`FR-…`, `NFR-…`) refer to `PRD.md`.

---

## 1. Goals and Principles

1. **One codebase, two phases.** A `site.phase` setting (`coming_soon` or `live`) controls what the public sees. Phase 2 is built and tested in production code before launch, hidden behind the switch.
2. **Server is the authority.** Prices, stock, permissions, payment status and order transitions are decided on the server only.
3. **Everything brand-related is data, not code.** Logo, hero, WhatsApp number, links and page text come from the database through a cached brand service.
4. **Money and stock are transactional.** Integer paisa, database transactions, append-only movement and event tables.
5. **Boring, proven technology**, kept simple enough for one developer to maintain.
6. **Palette is enforced by tooling**, not by memory (design tokens plus a CI check).

## 2. Technology Stack

| Concern | Choice | Notes |
|---|---|---|
| Framework | Next.js (App Router) + React + TypeScript (strict) | Server components, server actions, route handlers |
| Styling | Tailwind CSS with a locked 5-colour token set | Arbitrary colour values disabled |
| UI primitives | Headless components (for example Radix/shadcn) restyled to the design system | Square corners, no shadows |
| Font | Inter, self-hosted via the framework font loader | Single token to swap |
| Database | PostgreSQL 16 | Region near Pakistan |
| ORM and migrations | Prisma | Raw SQL allowed for the atomic stock query |
| Validation | Zod | Shared between client and server |
| Auth | In-house, DB-backed sessions; argon2id; optional Google OAuth; optional TOTP 2FA | Enables instant session revocation |
| File storage | S3-compatible bucket or Cloudinary behind a `StorageProvider` interface | Private area for pending review photos |
| Image processing | `sharp` for resize, re-encode, EXIF strip, SVG to PNG | Runs server-side on upload |
| Email | Transactional provider behind `EmailProvider` (Resend, Brevo or similar) | React Email or MJML templates |
| Background jobs | `jobs` table + scheduled endpoint (cron) | Reservation expiry, payment timeouts, email retries, low-stock checks |
| Rate limiting | Redis-based limiter (for example Upstash) or database fallback | Login, signup, reset, uploads |
| Observability | Sentry (errors), uptime monitor, structured JSON logs | Alerts to developer and Super Admin |
| Testing | Vitest (unit, integration), Playwright (E2E, accessibility with axe) | See section 14 |
| CI/CD | GitHub Actions: typecheck, lint, palette check, tests, build, preview deploy | Staging then production |
| Package manager | pnpm | |

## 3. System Context

```
                     +-------------------+
   Visitor/Customer  |                   |   Payment provider (hosted card page,
   Staff/Super Admin | Browser / Mobile  |   Easypaisa, JazzCash)  <---webhook---+
         |           +---------+---------+                                      |
         v                     |                                                |
   +------------------------------------------------+                           |
   |            CDN / Edge (static, images)         |                           |
   +-----------------------+------------------------+                           |
                           v                                                    |
   +------------------------------------------------+     +------------------+  |
   |   Next.js application (storefront, admin, API) |---->| Email provider   |  |
   |   - Server components and actions              |     +------------------+  |
   |   - Route handlers (webhooks, cron, brand)     |     +------------------+  |
   |   - Domain services (orders, stock, brand...)  |---->| Object storage   |  |
   +-----------------------+------------------------+     +------------------+  |
                           |                                                    |
                           v                                                    |
                +----------------------+          webhook ----------------------+
                |  PostgreSQL          |
                +----------------------+
```

## 4. Repository Layout

```
/
├─ AGENTS.md  PRD.md  ARCHITECTURE.md  README.md
├─ prisma/
│  ├─ schema.prisma
│  ├─ migrations/
│  └─ seed.ts                      # first Super Admin, default settings, sample data (dev only)
├─ src/
│  ├─ app/
│  │  ├─ (public)/
│  │  │  ├─ page.tsx               # "/" : Coming Soon when phase=coming_soon, home when live
│  │  │  ├─ shop/...               # category and product routes (live only)
│  │  │  ├─ cart/  checkout/       # live only
│  │  │  ├─ pages/[slug]/          # returns, shipping, privacy, terms, contact, faq
│  │  ├─ (auth)/login  signup  forgot-password  reset-password  verify-email
│  │  ├─ account/                  # orders, profile, security
│  │  ├─ admin/                    # dashboard, orders, catalog, reviews, staff, brand, pages, settings, audit
│  │  ├─ api/
│  │  │  ├─ webhooks/payments/[provider]/route.ts
│  │  │  ├─ cron/[job]/route.ts    # protected by secret
│  │  │  └─ brand/logo/route.ts    # stable URL for current logo (versioned)
│  │  ├─ sitemap.ts  robots.ts  manifest.ts
│  ├─ components/
│  │  ├─ ui/                       # buttons, inputs, badges (design system)
│  │  ├─ brand/                    # BrandLogo, SocialIcons, WhatsAppLink
│  │  ├─ shop/  account/  admin/
│  ├─ server/
│  │  ├─ db.ts  env.ts
│  │  ├─ auth/                     # sessions, passwords, 2FA, oauth
│  │  ├─ rbac/                     # permissions, requirePermission()
│  │  ├─ services/
│  │  │  ├─ brand.ts  settings.ts  pages.ts
│  │  │  ├─ catalog.ts  inventory.ts  cart.ts  pricing.ts  shipping.ts
│  │  │  ├─ checkout.ts  orders.ts  returns.ts  reviews.ts  analytics.ts
│  │  │  ├─ payments/              # provider interface + implementations
│  │  │  └─ notifications.ts
│  │  ├─ providers/                # storage, email
│  │  ├─ jobs/                     # job handlers
│  │  └─ audit.ts
│  ├─ lib/                         # utilities, formatting (PKR, dates in Asia/Karachi)
│  └─ styles/tokens.css            # the only place colours are defined
├─ tests/ (unit, integration, e2e)
└─ scripts/                        # palette check, break-glass admin recovery, CSV tools
```

## 5. Design System Enforcement

- `tokens.css` defines the five colours as CSS variables. The Tailwind config exposes only these (plus `transparent`, `inherit`, `current`); default Tailwind colour palettes are removed.
- A CI script scans styles and components for hex, `rgb()`, `hsl()` and Tailwind colour classes outside the tokens and fails the build.
- `box-shadow` utilities, gradients and arbitrary animation durations above 250 ms are disabled in config.
- Status badges, errors and states follow the monochrome rules in `PRD.md` and the Project Details PDF (sections 4.4 and 4.5).
- Logo only through `<BrandLogo />`. A lint rule forbids rendering the brand name as styled text in header or footer.

## 6. Phase Switch and Routing

- `site_settings.phase` is `coming_soon` or `live`.
- Middleware (edge) reads a cached value:
  - `coming_soon`: public requests to anything except `/`, `/api/brand/*`, static assets and `/admin`, `/login` (for staff) are redirected to `/`. A signed **preview cookie** (set for logged-in staff and Super Admin) allows viewing the full storefront before launch.
  - `live`: normal routing; `/` renders the store home.
- The Coming Soon page is a static, cacheable route with brand data injected; it revalidates when brand settings change (section 7).

## 7. Brand Service and Sitewide Logo Updates

### 7.1 Data

`brand_assets` (versioned): `id`, `kind` (`logo`, `favicon`, `og_image`, `hero`), `version`, `storage_key`, `mime`, `width`, `height`, `derived` (JSON: PNG logo for email, favicon sizes), `is_active`, `created_by`, `created_at`.
`site_settings` (key/value JSON): `phase`, `whatsapp_number`, `whatsapp_prefill`, `instagram_url`, `facebook_url`, `contact`, feature flags.

### 7.2 Read Path

All UI, emails and documents obtain brand data through `getBrand()` in `services/brand.ts`, cached with a tag (`brand`). The `<BrandLogo />` component renders the active logo from `/api/brand/logo?v=<version>` (immutable caching per version) at a fixed height with automatic width.

### 7.3 Write Path (logo change)

```
Super Admin uploads file
  -> requirePermission('brand.manage')
  -> validate (type, size, dimensions)
  -> if SVG: sanitize (remove scripts, event handlers, external refs)
  -> store original
  -> derive: PNG for email/invoice, favicon sizes, OG image fallback
  -> transaction: insert new version, set is_active, deactivate previous
  -> audit log entry
  -> revalidateTag('brand') + revalidatePath for static pages
  -> all locations now serve the new version
```

Rollback uses the same path with an older version. The last 10 versions are retained.

### 7.4 Where the Logo Appears

Phase 1 header and footer; storefront header and footer; login, signup and reset pages; admin sidebar; emails (PNG); invoices and packing slips (PNG); favicon and manifest icons; Open Graph image fallback.

## 8. Authentication and Authorization

### 8.1 Sessions

- Random 256-bit session tokens stored hashed in `sessions`; cookie is `HttpOnly`, `Secure`, `SameSite=Lax`, with sliding expiry and an absolute maximum.
- Each request resolves the session to a user; if the user is `suspended` or `deactivated`, the session is rejected and deleted. This gives instant suspension.
- Password change or reset deletes all other sessions.

### 8.2 Passwords and 2FA

argon2id with tuned parameters; minimum 10 characters; common-password check. Optional TOTP 2FA with recovery codes; Super Admin enforcement is a setting.

### 8.3 RBAC

```ts
// server/rbac
type Role = 'customer' | 'staff' | 'super_admin';
type Permission =
  | 'orders.view' | 'orders.process' | 'orders.cancel' | 'orders.refund'
  | 'catalog.manage' | 'categories.manage' | 'inventory.adjust' | 'reviews.moderate'
  | 'analytics.view' | 'staff.manage' | 'brand.manage' | 'pages.manage' | 'settings.manage' | 'audit.view';

requirePermission(permission): throws 403 unless
  user.role === 'super_admin'  OR  (user.role === 'staff' AND user has permission AND permission is delegable)
```

Super Admin-only permissions (`analytics.view`, `staff.manage`, `brand.manage`, `pages.manage`, `settings.manage`, `audit.view`) are not delegable. Every server action, route handler and admin page calls `requirePermission` or `requireRole`; UI hiding is cosmetic only.

### 8.4 Staff Creation

Super Admin supplies name, email and initial password. The account is created with `must_change_password = true`. All admin routes redirect to the change-password screen until done.

## 9. Domain Model (Prisma sketch)

Money fields are `BigInt` or `Int` in paisa. All tables have `id`, `created_at`, `updated_at`.

```prisma
model User {
  id String @id  email String @unique  emailVerifiedAt DateTime?
  name String  phone String?  passwordHash String?
  role Role @default(customer)  status UserStatus @default(active)
  mustChangePassword Boolean @default(false)  totpSecret String?
  lastLoginAt DateTime?
}
model StaffPermission { userId String  permission String  @@id([userId, permission]) }
model Session { id String @id  userId String  tokenHash String @unique  expiresAt DateTime  ip String?  userAgent String? }

model Category { id String @id  parentId String?  name String  slug String @unique  position Int  isVisible Boolean }
model Product  { id String @id  categoryId String  name String  slug String @unique  description String
                 fabric String?  care String?  status ProductStatus  ratingAvg Decimal?  ratingCount Int }
model Variant  { id String @id  productId String  sku String @unique  price Int  salePrice Int?
                 stockOnHand Int  stockReserved Int  lowStockThreshold Int?  options Json  position Int }
model ProductImage { id String @id  productId String  variantId String?  storageKey String  alt String  position Int }
model StockMovement { id String @id  variantId String  delta Int  reason MovementReason  orderId String?  userId String?  note String? }
model StockReservation { id String @id  variantId String  cartOrCheckoutId String  qty Int  expiresAt DateTime }

model Cart { id String @id  userId String?  guestToken String? }
model CartItem { id String @id  cartId String  variantId String  qty Int }

model Address { id String @id  userId String  name String  phone String  line1 String  city String  province String  note String? }
model Order {
  id String @id  number String @unique  userId String
  status OrderStatus  paymentStatus PaymentStatus  paymentMethod PaymentMethod
  subtotal Int  shipping Int  codFee Int  discount Int @default(0)  total Int
  addressSnapshot Json  note String?  placedAt DateTime
}
model OrderItem { id String @id  orderId String  variantId String  nameSnapshot String  optionsSnapshot Json
                  imageSnapshot String?  unitPrice Int  qty Int }
model OrderEvent { id String @id  orderId String  type String  fromStatus String?  toStatus String?  userId String?  data Json? }
model Shipment { id String @id  orderId String  courier String  trackingNumber String  trackingUrl String? }
model Payment { id String @id  orderId String  provider String  providerRef String?  amount Int  status PaymentStatus  raw Json? }
model PaymentEvent { id String @id  provider String  eventId String  payload Json  processedAt DateTime?  @@unique([provider, eventId]) }
model Refund { id String @id  orderId String  paymentId String?  amount Int  method String  reference String?  reason String  userId String }
model ReturnRequest { id String @id  orderId String  items Json  reason String  status String  photos Json? }

model ShippingZone { id String @id  name String  cities String[]  provinces String[]  rate Int  freeOver Int? }
model Review { id String @id  productId String  userId String  orderItemId String @unique  rating Int  body String?  status ReviewStatus }
model ReviewPhoto { id String @id  reviewId String  storageKey String  width Int  height Int }

model BrandAsset { ... see section 7.1 }
model SiteSetting { key String @id  value Json }
model Page { id String @id  slug String @unique  title String  body String  version Int  publishedAt DateTime? }
model PageVersion { id String @id  pageId String  version Int  body String  userId String }
model AuditLog { id String @id  userId String?  action String  entity String  entityId String?  before Json?  after Json?  ip String?  at DateTime }
model Job { id String @id  type String  payload Json  runAt DateTime  attempts Int  status String  lastError String? }
model Notification { id String @id  userId String?  kind String  payload Json  readAt DateTime? }
```

Indexes: `Order(userId, placedAt)`, `Order(status, placedAt)`, `OrderItem(variantId)`, `Variant(productId)`, `StockReservation(expiresAt)`, `PaymentEvent(provider, eventId)` unique, `AuditLog(entity, entityId)`, `Review(productId, status)`.

## 10. Critical Flows

### 10.1 Cart Merge

Guest cart is kept in a signed cookie/local storage keyed by `guestToken`. On login or signup, `cart.mergeGuestCart(userId, guestToken)` runs in a transaction: items are combined by variant, quantity capped at available stock, and the guest cart is deleted.

### 10.2 Starting Checkout (Stock Reservation)

```
BEGIN
  for each cart item:
    UPDATE variants
       SET stock_reserved = stock_reserved + :qty
     WHERE id = :variant AND (stock_on_hand - stock_reserved) >= :qty
    -- 0 rows updated => rollback and report which item is unavailable
  INSERT stock_reservations (expires_at = now() + 15 minutes)
COMMIT
```

The reservation job releases expired rows (decrementing `stock_reserved`) every minute.

### 10.3 Placing an Order

1. Re-price everything on the server from variant prices (never trust client totals); compute shipping from zone rules; add COD fee if applicable.
2. Transaction: create `Order` (status `pending`), `OrderItem` snapshots, `OrderEvent`.
3. **COD:** convert reservation to deduction (`stock_on_hand -= qty`, `stock_reserved -= qty`, `StockMovement(order)`), send "order placed" email, alert staff.
4. **Online:** keep reservation (extend to 30 min), create `Payment(pending)`, call provider `createCheckout`, redirect customer to the hosted page.
5. Customer returns to a status page that polls order status (does not rely on the redirect for truth).

### 10.4 Payment Webhook

```
POST /api/webhooks/payments/:provider
  -> verify signature (reject otherwise)
  -> insert PaymentEvent (provider, eventId) -- unique; duplicate => return 200 and stop
  -> load Payment by providerRef; map provider status to internal
  -> transaction (idempotent):
       success: payment=paid, order.paymentStatus=paid, order.status=confirmed,
                convert reservation to deduction, OrderEvent, queue emails
       failure/expired: payment=failed, release reservation, OrderEvent
  -> return 200
```

A `payment_reconcile` job queries the provider for orders stuck in `pending` payment to repair missed webhooks.

### 10.5 Order Status Update

`orders.transition(orderId, to, actor)` validates the transition against the state machine table (PRD section 6), checks permission, writes `OrderEvent` and `AuditLog`, adjusts stock on cancel, queues notification, all in one transaction.

### 10.6 Review Submission

Verify the user owns an order item in a Delivered order and no review exists for it; validate and re-encode photos (strip EXIF, max 3 files x 5 MB, JPEG/PNG/WebP only), store in the private bucket under random keys; create review `pending`; on approval, copy to public path, update product `ratingAvg`/`ratingCount`.

### 10.7 Analytics Queries

Implemented as SQL aggregates over `orders` and `order_items` using `Asia/Karachi` boundaries (`date_trunc` with time zone), with covering indexes. Definitions are in PRD section 7 and covered by tests with fixture data. For scale, nightly summary tables can be added without changing definitions.

## 11. Payment Provider Interface

```ts
interface PaymentProvider {
  id: string;                                   // 'card', 'easypaisa', 'jazzcash', ...
  createCheckout(input: { orderId: string; amount: number; customer: Customer; returnUrl: string }): Promise<{ redirectUrl: string; providerRef: string }>;
  verifyWebhook(req: Request): Promise<{ eventId: string; providerRef: string; status: 'paid' | 'failed' | 'expired' | 'refunded'; raw: unknown }>;
  refund(input: { providerRef: string; amount: number; reason: string }): Promise<{ reference: string }>;
  getStatus(providerRef: string): Promise<'pending' | 'paid' | 'failed' | 'expired' | 'refunded'>;
}
```

Registered in a provider map by configuration. Starting with `cod` (internal) and one aggregator implementation once chosen. Sandbox credentials in staging, live credentials only in production secrets.

## 12. Caching and Performance

- Storefront catalog and product pages: static generation with on-demand revalidation by tag (`product:<id>`, `category:<id>`, `catalog`) when admin edits data.
- Cart, checkout, account and admin: dynamic, no shared caching.
- Images: AVIF/WebP derivatives at fixed widths from the storage/CDN layer; immutable cache headers by content hash.
- Brand data cached with tag `brand`.
- Phase 1 page: static, minimal JavaScript (no client bundle beyond what the icons and link behaviour require).
- Database: indexes above; connection pooling.

## 13. Security Architecture

| Area | Control |
|---|---|
| Transport | HTTPS only, HSTS |
| Headers | Content-Security-Policy (strict, nonce-based), X-Frame-Options/frame-ancestors, Referrer-Policy, Permissions-Policy, X-Content-Type-Options |
| CSRF | Server actions with origin check; tokens for custom route handlers; SameSite cookies |
| Input | Zod validation on all inputs; parameterized queries only |
| Uploads | MIME sniffing, size limits, dimension limits, re-encode images, strip metadata, random object keys, private bucket for unapproved content, SVG sanitizer for logos |
| Authentication | Rate limits, lockout/backoff, generic error messages, single-use time-limited tokens |
| Authorization | `requirePermission` on every mutation and admin read; tests for escalation |
| Secrets | Environment variables per environment; none in repo; rotation documented |
| Payments | Hosted pages; webhook signature verification; idempotency; no card data stored or logged |
| Logging | No passwords, tokens, or full payment payloads in logs; PII minimised |
| Audit | Append-only `audit_logs`; DB role used by the app has no UPDATE/DELETE on that table |
| Backups | Daily plus point-in-time recovery; quarterly restore drill |
| Dependencies | Automated vulnerability alerts; lockfile; pinned versions |
| Admin hardening | `/admin` noindex, optional IP allow-list, 2FA for Super Admin |
| Recovery | `scripts/break-glass-admin.ts` creates or resets a Super Admin from the server shell with an audit entry |

## 14. Testing Strategy

| Layer | Tools | Must cover |
|---|---|---|
| Unit | Vitest | pricing, shipping zones, order state machine, RBAC matrix, analytics formulas, SVG sanitizer |
| Integration | Vitest + test database | reservation and deduction, cart merge, webhook idempotency and ordering, reservation expiry job, logo change propagation |
| E2E | Playwright | full guest-to-delivered-review journey; staff processing; Super Admin brand change; suspension logs out staff |
| Concurrency | script + integration test | N parallel checkouts for 1 unit gives exactly 1 order |
| Accessibility | axe in Playwright, manual pass | WCAG 2.2 AA |
| Visual | Playwright screenshots | Phase 1 layout on 360, 768, 1440 widths |
| Palette | CI script | only five tokens used |
| Security | targeted tests + dependency audit | privilege escalation, upload abuse, rate limits |

## 15. Environments and Deployment

| Environment | Purpose | Data |
|---|---|---|
| Local | Development | Seeded sample data, sandbox keys |
| Staging | Client review, payment sandbox, phase switch rehearsal | Copy of schema, test data |
| Production | Live | Real data, live keys, backups on |

Pipeline: pull request, CI (typecheck, lint, palette check, tests), preview deploy, merge to main deploys to staging, manual promotion to production. Database migrations run with `prisma migrate deploy` before the new version receives traffic; migrations must be backward-compatible with the previous release (expand then contract).

### 15.1 Environment Variables (names only)

`DATABASE_URL`, `APP_URL`, `SESSION_SECRET`, `CRON_SECRET`, `STORAGE_*`, `EMAIL_API_KEY`, `EMAIL_FROM`, `RATE_LIMIT_*`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `PAYMENT_<PROVIDER>_*`, `SENTRY_DSN`. Validated at startup in `server/env.ts`; the app refuses to boot with missing or malformed values.

### 15.2 Scheduled Jobs

| Job | Frequency | Purpose |
|---|---|---|
| `release_reservations` | every minute | Free expired stock reservations |
| `expire_unpaid_orders` | every 5 minutes | Fail online orders unpaid after the window |
| `payment_reconcile` | every 10 minutes | Repair stuck payments |
| `send_emails` | every minute | Process outbox with retry and backoff |
| `low_stock_check` | hourly | Alert once per threshold crossing |
| `cleanup` | daily | Expired tokens, old sessions, orphaned uploads |

## 16. Observability and Operations

- Error tracking with release tags; alerts on spike or new error type.
- Uptime monitor for `/`, `/api/health`, checkout page and webhook endpoint.
- Business alerts: payments failing above threshold, jobs failing, webhook errors.
- Runbooks (in `/docs/runbooks`): payment mismatch, restore from backup, rotate secrets, recover Super Admin, flip phase switch back to `coming_soon`.

## 17. Architecture Decision Records (summary)

| # | Decision | Reason | Alternative considered |
|---|---|---|---|
| ADR-1 | Single Next.js codebase with a phase switch | One deployment, tested Phase 2 before launch | Separate static site then rebuild (extra migration work) |
| ADR-2 | DB-backed sessions | Instant suspension; simple revocation | Stateless JWT (revocation hard) |
| ADR-3 | PostgreSQL with transactional stock | Prevents overselling | NoSQL (weaker transactions) |
| ADR-4 | Payment provider interface | Gateway not yet chosen; easy switching | Direct coupling to one provider |
| ADR-5 | Hosted card page | Avoids card data handling and heavy PCI scope | Custom card form |
| ADR-6 | Brand assets as versioned data with tag-based cache invalidation | Sitewide logo change without redeploy | Logo as static file in repo |
| ADR-7 | Variant-level stock | Real sellable units | Product-level stock |
| ADR-8 | Manual courier entry at launch | Fast to ship, no courier contracts needed | Courier APIs (later release) |
| ADR-9 | Monochrome status language | Keeps the palette locked | Adding semantic red and green |
| ADR-10 | Guest checkout switch off by default | Honors client requirement; allows later test | Guest checkout on |

## 18. Scalability Notes

Expected early traffic is modest. The design scales vertically and with caching: static catalog pages, CDN images, indexed queries. If load grows: add a read replica for analytics, move jobs to a dedicated worker, add search service (the search interface is already isolated in `services/catalog.ts`).
