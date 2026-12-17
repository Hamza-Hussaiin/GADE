# GADE — Product Requirements Document (PRD)

| | |
|---|---|
| **Product** | GADE online clothing and lifestyle store |
| **Version** | 1.0 |
| **Date** | 28 November 2026 |
| **Status** | Ready for client review |
| **Companion files** | `ARCHITECTURE.md` (technical design), `AGENTS.md` (rules for developers and AI agents), `GADE_Project_Details.pdf` (full project reference) |

Requirement IDs (`FR-…`, `NFR-…`) are stable. Reference them in commits, tests and pull requests. Keywords **MUST**, **SHOULD**, **MAY** follow RFC 2119.

---

## 1. Product Summary

GADE is a minimalist, monochrome e-commerce brand for the Pakistani market. Tagline: **MORE FOR LESS.**

- **Phase 1:** "Coming Soon" teaser page.
- **Phase 2:** Full storefront with customer accounts, orders, reviews, Admin and Staff dashboard, analytics.

### 1.1 Locked Constraints (never change without written client approval)

| ID | Constraint |
|---|---|
| LC-1 | Palette is exactly: Black `#000000`, Charcoal `#252525`, White `#FFFFFF`, Light Grey `#F2F2F2`, Medium Grey `#777777`. No other interface colours. Product photos are the only coloured content. |
| LC-2 | Two phases, in this order. Phase 1 page structure is exactly as specified in section 4. |
| LC-3 | Prohibited: bright colours, gradients, heavy shadows, decorative clutter, excessive animation. |
| LC-4 | The wordmark is always the uploaded official logo file. Never recreated with a font. |
| LC-5 | Exact copy: `COMING SOON`, `MORE FOR LESS.`, `Quality you'd expect. Prices you'll appreciate.`, `© 2026 GADE. All rights reserved.` |
| LC-6 | Guests can browse and add to cart; login or signup is required at **Proceed to Checkout**. |
| LC-7 | Payment methods: COD, Easypaisa, JazzCash, Debit/Credit cards. |
| LC-8 | Customer-visible statuses: Pending/Confirmed, Packed, Shipped, Delivered, Canceled, Refunded. |

---

## 2. Users and Roles

| Role | Description |
|---|---|
| Visitor (guest) | Unauthenticated. Browses, searches, uses cart. |
| Customer | Registered. Checks out, tracks orders, reviews delivered products. |
| Staff Member | Created by Super Admin. Works with orders; other capabilities by permission flag. |
| Super Admin | Full control, analytics, staff management, brand settings. |

### 2.1 Permission Matrix

| Capability | Customer | Staff | Super Admin |
|---|---|---|---|
| Browse catalog, add to cart | Yes | Yes | Yes |
| Checkout, place orders, photo reviews | Yes | No | No |
| Track own orders | Yes | No | No |
| Update own email and password | Yes | Yes | Yes |
| View and process orders | No | Yes | Yes |
| Manage categories, products, attributes | No | Flag | Yes |
| View analytics | No | No | Yes |
| Manage staff | No | No | Yes |
| Brand settings, page content, phase switch, audit log | No | No | Yes |

### 2.2 Staff Permission Flags

`orders.view` (default on), `orders.process` (default on), `orders.cancel`, `orders.refund`, `catalog.manage`, `categories.manage`, `inventory.adjust`, `reviews.moderate` (all default off). Analytics, staff management, brand settings, pages, audit log and system settings are Super Admin only and cannot be delegated.

---

## 3. Functional Requirements

### 3.1 Authentication and Accounts (AUTH)

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-AUTH-1 | Customers MUST sign up with name, email, mobile number, password. | Validation errors shown inline; duplicate email rejected without revealing account existence in password reset flow. |
| FR-AUTH-2 | Passwords MUST be at least 10 characters, checked against a common-password list, stored with argon2id. | Weak password rejected; hash never logged or returned. |
| FR-AUTH-3 | The system MUST send an email verification link at signup. Ordering is not blocked by unverified email. | Link expires; resend available; email change and password-sensitive actions require verified email. |
| FR-AUTH-4 | Forgot-password MUST work through a single-use, time-limited email link. | Used or expired link rejected; success signs out all other sessions. |
| FR-AUTH-5 | Users MUST be able to change email (current password + confirmation link to new address) and password. | Any valid email provider accepted (not Gmail only); old email notified of change. |
| FR-AUTH-6 | Sessions MUST be server-side, HTTP-only, secure cookies; revocable instantly. | Suspending staff signs them out within one request. |
| FR-AUTH-7 | Login, signup, reset and verification endpoints MUST be rate-limited with temporary lockout. | Automated test shows lockout after threshold. |
| FR-AUTH-8 | "Continue with Google" SHOULD be available for customers. | Account linked by verified email. |
| FR-AUTH-9 | Super Admin accounts SHOULD support TOTP 2FA; a setting MAY make it mandatory. | Enrolment, recovery codes, enforcement tested. |
| FR-AUTH-10 | Staff accounts MUST be created by Super Admin with Name, Email, Initial Password and MUST force a password change on first login. | Staff cannot reach any admin page until password is changed. |
| FR-AUTH-11 | Super Admin MUST be able to list staff (name, email, status, permissions, last login) and suspend or deactivate any account. | Takes effect immediately; logged in audit log. |

### 3.2 Phase 1: Coming Soon Page (P1)

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-P1-1 | Header: White or Light Grey, 1 px Charcoal bottom border, generous horizontal padding. Left: official wordmark. Right: WhatsApp icon. | No nav links, Instagram, search, cart or account icons. |
| FR-P1-2 | WhatsApp icon MUST open `https://wa.me/<number>` with the admin-set number and prefilled message in a new tab or the WhatsApp app. | Works on iOS, Android, desktop; number change reflected within 60 s. |
| FR-P1-3 | Hero: Light Grey `#F2F2F2`, centered, finished hanger photograph hanging from the top on a thin dark line with soft shadow; no clothing shown. | Photo edges blend with background (no visible seam) on test devices. |
| FR-P1-4 | Below the hanger, in order: `COMING SOON` (uppercase, extra bold, Black, large); `MORE FOR LESS.` (uppercase, medium, Black, moderate tracking); thin divider; `Quality you'd expect. Prices you'll appreciate.` (small, regular, Charcoal). | Text is real HTML text. No extra promotional copy. Headline and tagline visible above the fold at 360 x 640. |
| FR-P1-5 | Footer: wordmark, Instagram icon, Facebook icon, copyright line. Centered on desktop, stacked on mobile. | An icon is hidden if its URL is empty. Links open in a new tab with `rel="noopener"`. |
| FR-P1-6 | Page MUST have title, meta description, Open Graph and Twitter card image. | Link preview verified in WhatsApp and Instagram. |
| FR-P1-7 | A "Notify me" form MAY exist behind a feature flag, **off by default**. | When off, DOM contains no such form. |
| FR-P1-8 | When the phase setting is `coming_soon`, every public route other than `/` MUST redirect to `/`. Admin and staff preview mode remain available. | Storefront URLs not reachable by the public or indexed. |

### 3.3 Brand Settings (BRAND) — Super Admin only

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-BRAND-1 | Super Admin MUST be able to upload a new logo (SVG preferred; PNG or WebP at least 1200 px wide, transparent). SVG max 500 KB, raster max 2 MB. | Invalid files rejected with clear message. |
| FR-BRAND-2 | SVG uploads MUST be sanitized (scripts, event handlers, external references removed). | Malicious SVG test fixtures neutralised. |
| FR-BRAND-3 | On save, the logo MUST update everywhere: Phase 1 header and footer, storefront header and footer, login and signup, admin panel, transactional emails, invoices, packing slips, favicon and social previews. | Checklist test verifies each location after a logo change, without redeploy. |
| FR-BRAND-4 | The system MUST generate a PNG for emails and documents, and favicon sizes, from the uploaded logo. | Files exist and are referenced by email templates. |
| FR-BRAND-5 | The logo MUST render with fixed height and automatic width, never stretched. | Visual test with wide and tall logos. |
| FR-BRAND-6 | The last 10 logo versions MUST be retained with one-click rollback. | Rollback restores previous logo everywhere. |
| FR-BRAND-7 | Super Admin MUST also manage: favicon, Open Graph image, hero image, WhatsApp number and prefilled message, Instagram URL, Facebook URL, contact details, phase switch. | Each validated (international phone format, URL format). |
| FR-BRAND-8 | Every brand change MUST create an audit log entry. | Entry shows who, what, when, old and new value. |

### 3.4 Catalog (CAT)

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-CAT-1 | Categories MUST support create, edit, reorder, nest one level, hide and show. Top-level groups at launch: Clothing; Accessories/Other. | Hidden category and its products vanish from storefront and sitemap. |
| FR-CAT-2 | A product MUST have name, slug, description, category, fabric/material, care notes, images, status (draft, published, archived). | Draft invisible to public. |
| FR-CAT-3 | A product MUST have one or more variants; each variant has SKU, option values (Color, Size, optional Fabric), price, optional sale price, stock, optional images. | Price and stock tracked per variant. |
| FR-CAT-4 | Product galleries MUST support multiple images, ordering and alt text. | Uploaded images converted to AVIF/WebP at several widths. |
| FR-CAT-5 | Each category SHOULD have a size guide shown on the product page. | Table in cm and inches. |
| FR-CAT-6 | Admin SHOULD support product duplication and CSV import and export. | Round-trip import/export preserves data. |
| FR-CAT-7 | Low-stock threshold per product or variant MUST trigger a dashboard alert and an email. | Alert fires once per crossing. |
| FR-CAT-8 | Stock changes MUST be recorded as movements (order, cancel, adjustment, return) with user and reason. | Current stock equals sum of movements. |

### 3.5 Storefront (SHOP)

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-SHOP-1 | Guests MUST browse all categories, filter, sort, search, view products and read reviews. | No login prompt before checkout. |
| FR-SHOP-2 | Filters: category, size, colour, fabric, price range, availability. Sort: newest, price ascending, price descending. | Filters combinable; URL reflects state. |
| FR-SHOP-3 | Search MUST match product name and category with suggestions. | Result within 300 ms typical. |
| FR-SHOP-4 | Product page MUST show gallery, colour and size selectors, stock for the chosen variant, price, fabric, care, size guide link, delivery and return summary, reviews with photos, related products. | Sold-out sizes shown but disabled. |
| FR-SHOP-5 | Cart MUST work for guests (browser storage) and merge into the account cart on login or signup. | Duplicate items combine, quantity capped by stock. |
| FR-SHOP-6 | Cart MUST re-validate price and stock on load and at checkout and tell the customer about changes. | No order can be placed above available stock. |
| FR-SHOP-7 | Storefront pages MUST include SEO metadata, canonical URLs, structured product data, sitemap. | Rich result test passes. |

### 3.6 Checkout, Shipping and Payments (CHK)

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-CHK-1 | **Proceed to Checkout** MUST send guests to login or signup, then return to checkout with the cart intact. | Cart survives auth round trip. |
| FR-CHK-2 | A Super Admin setting `allow_guest_checkout` MUST exist and be **off** by default. | When on, guest can order with name, phone, email, address. |
| FR-CHK-3 | Checkout MUST collect name, mobile, address, city, province, optional note; saved addresses reusable. | Pakistani mobile format validated. |
| FR-CHK-4 | Shipping cost MUST be computed from admin-defined zones by city or province, with optional free-delivery threshold and optional COD fee. | Totals match configuration exactly. |
| FR-CHK-5 | Starting checkout MUST reserve stock for 15 minutes; online payment reservations extend to 30 minutes while payment is in progress. | Expired reservations released automatically. |
| FR-CHK-6 | Stock deduction MUST be atomic so concurrent buyers cannot oversell. | Concurrency test: N buyers, 1 unit, exactly 1 order. |
| FR-CHK-7 | Payment methods: COD, Easypaisa, JazzCash, Debit/Credit Card. | Each selectable per admin toggle. |
| FR-CHK-8 | Card payments MUST use the provider's hosted page; GADE never receives or stores card numbers. | No card data in logs, database or requests to GADE. |
| FR-CHK-9 | The provider webhook MUST be the source of truth: verify signature, be idempotent, tolerate out-of-order and duplicate events, log every event. | Replayed webhook changes nothing. |
| FR-CHK-10 | A customer who pays but never returns to the site MUST still get a confirmed order. | Verified in sandbox by closing the browser mid-payment. |
| FR-CHK-11 | Unpaid online orders MUST expire and release stock. | Job test. |
| FR-CHK-12 | COD orders start as Pending; staff confirm by WhatsApp link or phone. Settings allow auto-confirm for repeat customers, first-order value limit, and a phone/address blocklist. | Limits enforced at checkout with a clear message. |
| FR-CHK-13 | Payment provider MUST sit behind an interface (create checkout, verify webhook, refund, query status). | Adding a provider needs no change to order logic. |

### 3.7 Orders and Fulfilment (ORD)

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-ORD-1 | Every order MUST have a sequential Internal Order Number shown only in admin, and a Public Order ID shown to the customer. New Public Order IDs are `GADE-` plus six random unambiguous characters, at least three of them letters. Orders placed before 2026-12-18 keep their existing `GADE-000009` style Public Order ID. | Admin shows both identifiers, clearly labelled; admin search accepts public ID, internal number and legacy format. |
| FR-ORD-2 | Order lines MUST snapshot product name, variant, price and image at purchase time. | Later product edits do not change past orders. |
| FR-ORD-3 | Order status transitions MUST follow the state machine (section 6). | Illegal transition returns an error and is logged. |
| FR-ORD-4 | Payment status MUST be tracked separately from order status. | Both shown on admin order page. |
| FR-ORD-5 | Staff with permission MUST update status to Confirmed, Packed, Shipped (with courier and tracking), Delivered, Canceled, Refunded. | Customer sees the update on next page load. |
| FR-ORD-6 | Cancelling MUST restore stock automatically. | Stock movement recorded. |
| FR-ORD-7 | Customers MUST be able to cancel their own order before it is Packed. | Button disappears after Packed. |
| FR-ORD-8 | After delivery, customers MUST be able to request a return or exchange (items, reason, optional photos) within the Super Admin return window. | Request appears in the admin queue. |
| FR-ORD-9 | Refunds MUST go through the original method where possible; COD refunds recorded manually with a reference. | Partial refunds supported. |
| FR-ORD-10 | Admin order list MUST filter by status, date, payment method, city and search by number, name, phone. | Bulk status update supported. |
| FR-ORD-11 | Admin order page MUST offer a printable packing slip and shipping label carrying the current logo, and a prefilled WhatsApp link to the customer. | Print layout tested. |
| FR-ORD-12 | Every status change MUST be recorded in an order event history with user and time. | Visible on order page. |

### 3.8 Reviews (REV)

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-REV-1 | Customers rate 1 to 5 stars, write a comment, upload photos of the received product. | Star rating required; text and photos optional. |
| FR-REV-2 | Only customers with a Delivered order containing the product MAY review it; one review per purchased item; editable for 7 days. | Others see no review form. Badge "Verified purchase". |
| FR-REV-3 | Up to 3 photos, 5 MB each, JPEG/PNG/WebP; files re-encoded and location metadata removed. | Non-image and oversize files rejected. |
| FR-REV-4 | Reviews MUST enter a moderation queue by default; staff with `reviews.moderate` approve or remove. A setting MAY publish text instantly and moderate photos only. | Unapproved content invisible to public. |
| FR-REV-5 | Product pages MUST show average rating, distribution and review photos. | Aggregate cached and refreshed on approval. |

### 3.9 Customer Account (ACC)

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-ACC-1 | **Orders** section lists history with live status, tracking link, invoice, cancel and return actions, and a review prompt after delivery. | Customer sees only their own orders. |
| FR-ACC-2 | Profile manages name, mobile, saved addresses. | Changes validated. |
| FR-ACC-3 | Security settings manage email and password (FR-AUTH-5). | Confirmation flows tested. |

### 3.10 Staff and Admin (ADM)

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-ADM-1 | Admin area MUST sit under `/admin`, excluded from search engines, with permission checks on every page and action. | Direct URL access without permission returns 403. |
| FR-ADM-2 | Super Admin MUST edit Return and Exchange, Shipping, Privacy, Terms, Contact and FAQ page content with version history. | Changes live within 60 s; old versions viewable. |
| FR-ADM-3 | Super Admin MUST configure shipping zones, rates, free-delivery threshold, COD fee, return window, payment method toggles, moderation mode. | Changes take effect on next checkout. |
| FR-ADM-4 | Dashboard MUST show Total Orders, Total Sales Revenue, growth versus last week and last month, top products by units and revenue (Super Admin only). | Numbers reconcile with raw orders in tests. |
| FR-ADM-5 | Analytics MUST include date range, CSV export and a definition note beside every figure; times in Asia/Karachi. | Definitions match section 7. |
| FR-ADM-6 | An append-only audit log MUST record staff, permission, brand, price, stock, order and refund changes. | Entries cannot be edited or deleted through the UI. |

### 3.11 Notifications (NTF)

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-NTF-1 | Emails MUST be sent for: verification, password reset, order placed, confirmed, packed, shipped (with tracking), delivered, canceled, refunded, return updates, payment failed. | Delivered through a queue with retry. |
| FR-NTF-2 | Staff and Super Admin MUST get dashboard alerts for new orders, low stock and reviews awaiting moderation; Super Admin also by email for new orders and low stock. | Alerts clear when handled. |
| FR-NTF-3 | Email templates MUST use the current logo and the monochrome palette. | Rendered in major email clients. |
| FR-NTF-4 | WhatsApp automated messages MAY be added in a later release. | Out of scope for launch. |

---

## 4. Phase 1 Page Specification (Reference)

```
+--------------------------------------------------------------+
| [GADE wordmark]                                  [WhatsApp]  |  white or #F2F2F2, 1px #252525 bottom border
+--------------------------------------------------------------+
|                         #F2F2F2                              |
|                            |   thin dark line                |
|                         [hanger photo + soft shadow]         |
|                                                              |
|                         COMING SOON                          |  800 weight, black, uppercase
|                       MORE FOR LESS.                         |  500 weight, black, uppercase, tracked
|                            ----                              |  thin divider
|        Quality you'd expect. Prices you'll appreciate.       |  400 weight, charcoal
+--------------------------------------------------------------+
|        [GADE wordmark]   [Instagram] [Facebook]              |
|            © 2026 GADE. All rights reserved.                 |
+--------------------------------------------------------------+
```

---

## 5. Non-Functional Requirements

| ID | Requirement | Target |
|---|---|---|
| NFR-PERF-1 | Phase 1 mobile Lighthouse | Performance 90+, Accessibility, Best Practices, SEO 95+ |
| NFR-PERF-2 | Core Web Vitals on mid-range phone, 4G | LCP 2.5 s or better, CLS 0.1 or lower, INP 200 ms or better |
| NFR-PERF-3 | Hero image on mobile | Under 150 KB, explicit dimensions, high load priority |
| NFR-A11Y-1 | Accessibility | WCAG 2.2 AA; visible focus; 44 px tap targets; reduced-motion respected |
| NFR-A11Y-2 | Medium Grey `#777777` limited to placeholders, disabled states, non-essential captions, and text 18 px or larger | Automated contrast check in CI |
| NFR-UI-1 | Palette compliance | CI check fails the build if a colour outside the five tokens (and transparent/inherit) appears in interface styles |
| NFR-UI-2 | States without extra colours | Errors, success, disabled and status shown via icons, weight, borders (see Project Details section 4.4 and 4.5) |
| NFR-SEC-1 | Security | OWASP ASVS Level 1 as baseline, Level 2 for auth and payments |
| NFR-SEC-2 | Server-side permission checks | Every mutation and every admin read |
| NFR-REL-1 | Availability | Monitored uptime; alerts to Super Admin or developer |
| NFR-REL-2 | Backups | Daily plus point-in-time recovery; restore tested before launch |
| NFR-DATA-1 | Money | Integer paisa; currency PKR |
| NFR-DATA-2 | Time | Stored in UTC; displayed and reported in Asia/Karachi |
| NFR-DATA-3 | Deletion | No hard deletion of orders, payments or audit records |
| NFR-I18N-1 | Language | English at launch; code structured so Urdu can be added |
| NFR-BROWSER-1 | Browsers | Last 2 versions of Chrome, Safari, Firefox, Edge; iOS Safari 16+; Android Chrome |

---

## 6. Order State Machine

| From | To | By |
|---|---|---|
| (new) | Pending | System |
| Pending | Confirmed | Staff (COD confirmation) or system (online payment paid, auto-confirm rule) |
| Pending, Confirmed | Canceled | Customer, or staff with `orders.cancel` |
| Confirmed | Packed | Staff |
| Packed | Shipped | Staff (courier and tracking required) |
| Packed | Canceled | Staff with `orders.cancel` or Super Admin |
| Shipped | Delivered | Staff |
| Delivered | Return requested | Customer, within return window |
| Return requested | Refunded or Delivered (declined) | Staff with `orders.refund` or Super Admin |
| Canceled (paid online) | Refunded | Staff with `orders.refund` or Super Admin |

Payment status values: `unpaid`, `pending`, `paid`, `cod_collected`, `failed`, `partially_refunded`, `refunded`.

---

## 7. Analytics Definitions

| Metric | Definition |
|---|---|
| Total Orders | Count of orders placed in the period (all statuses, with breakdown) |
| Total Sales Revenue | Sum of order totals for orders not Canceled, minus refunds |
| Delivered Revenue | Sum of order totals for Delivered orders, minus refunds |
| Growth vs Last Week | This week to date (from Monday) versus the same span of last week, value and percent |
| Growth vs Last Month | This month to date versus the same span of last month, value and percent |
| Top Products | Ranked by units sold and revenue, from non-canceled orders |
| Average Order Value | Total Sales Revenue divided by non-canceled order count |
| Time zone | Asia/Karachi |

---

## 8. Release Plan

| Release | Content |
|---|---|
| P1 | Phase 1 page, Brand Settings, production deploy |
| M1 to M8 | Foundation, catalog admin, storefront, checkout and COD, online payments, reviews and account, analytics and hardening, QA and launch |
| Launch | Flip phase setting from `coming_soon` to `live` after the launch checklist is complete |
| Later | Discount codes, wishlist, WhatsApp notifications, courier APIs, Urdu, guest checkout trial |

## 9. Open Decisions (Client)

1. Official logo files, WhatsApp number, Instagram and Facebook URLs.
2. Return, Shipping, Privacy and Terms text.
3. Payment aggregator and merchant onboarding (start immediately).
4. Staff permission defaults (proposed: orders only).
5. Courier partners and delivery rates.
6. COD fee, first-order limit, confirmation method.
7. Size charts per category.
8. Domain, business email, hosting ownership.
9. Launch dates for each phase.
10. Support and maintenance arrangement after launch.

## 10. Out of Scope for Launch

Discount codes, gift cards, wishlist, WhatsApp automation, courier API integration, Urdu interface, mobile apps, multi-warehouse inventory, marketplace features.
