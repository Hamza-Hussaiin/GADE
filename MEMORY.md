# MEMORY.md — GADE project memory

Shared handoff file for every AI tool and developer working on this repo (Muse, Claude, Antigravity, humans).
Read this **after** `AGENTS.md` at the start of every session. Update it **before** ending every session.
Keep it under ~150 lines. No secrets, passwords, API keys, customer data or personal data in this file, ever.

---

## 1. Project Snapshot

- **What:** GADE, a minimalist monochrome clothing and lifestyle e-commerce site for Pakistan (PKR, Asia/Karachi).
- **Phases:** Phase 1 = "Coming Soon" page. Phase 2 = full store + Admin/Staff dashboard. One codebase, switched by the `site.phase` setting (`coming_soon` | `live`).
- **Source of truth docs:** `AGENTS.md` (rules), `PRD.md` (requirements, IDs `FR-…`), `ARCHITECTURE.md` (design), `docs/GADE_Project_Details.pdf` (full reference).
- **Authority order if docs disagree:** written client decision > PRD > ARCHITECTURE > AGENTS.

## 2. Locked Decisions (do not change without written client approval)

- Palette only: `#000000`, `#252525`, `#FFFFFF`, `#F2F2F2`, `#777777`. No gradients, heavy shadows, bright colours, clutter, long animations.
- Phase 1 layout and copy exactly as in PRD section 4. Header has only logo (left) and WhatsApp icon (right).
- Logo is always the uploaded asset via `<BrandLogo />`; never typed text. Admin can replace it and it updates everywhere.
- Guests browse and use cart; login/signup at checkout. Guest-checkout switch exists but is OFF.
- Payments: COD, Easypaisa, JazzCash, cards (hosted page). Provider not chosen yet, so code to the provider interface.
- Customer order statuses: Pending/Confirmed, Packed, Shipped, Delivered, Canceled, Refunded.

## 3. Tech Decisions (current)

- Next.js (App Router) + TypeScript strict + Tailwind (locked tokens) + PostgreSQL + Prisma + Zod, pnpm.
- DB-backed sessions, argon2id. Storage and email behind provider interfaces. Jobs via `jobs` table + cron endpoints.
- Money = integer paisa. Stock per variant with reservations. Order status only via `orders.transition()`.
- Staff permissions are flags (default: `orders.view`, `orders.process`). Analytics, staff, brand, pages, settings, audit are Super Admin only.

## 4. Assets and Inputs Status

| Item | Status |
| --- | --- |
| Hanger hero photo | Ready (supplied by owner) |
| Official logo files | Not yet received |
| WhatsApp number, Instagram, Facebook URLs | Not yet received |
| Return / Shipping / Privacy / Terms text | Not yet received |
| Payment provider | Not chosen; client should start merchant application now |
| Courier partners and delivery rates | Not decided |
| COD rules (fee, first-order limit) | Not decided |
| Size charts | Not received |
| Domain, hosting accounts | Not decided |

## 5. Progress

Milestones: P1 (Phase 1 + Brand Settings) > M1 Foundation > M2 Catalog admin > M3 Storefront > M4 Checkout/COD/orders > M5 Online payments > M6 Reviews/account/returns/pages > M7 Analytics/hardening > M8 QA and launch.

| Milestone | Status | Notes |
| --- | --- | --- |
| Planning docs (PDF, PRD, ARCHITECTURE, AGENTS) | Done | v1.0, 28 Nov 2026 |
| P1 | Not started | Next up |
| M1 to M8 | Not started | |

## 6. Current Task

- **Now:** set up the repo and begin P1.
- **Next 3 steps:** (1) scaffold Next.js + Tailwind tokens + palette check script, (2) Prisma schema for `site_settings` and `brand_assets` plus seed, (3) build the Phase 1 page from PRD section 4.
- **Blocked on:** logo files, WhatsApp number, social URLs (use clearly marked placeholders until received).

## 7. Decision Log (newest first)

Format: `YYYY-MM-DD | decision | reason | by`

- 2026-11-28 | Keep login/signup at checkout; add `allow_guest_checkout` setting, off | honors client spec, allows later test | owner + Claude
- 2026-11-28 | Logo managed in Brand Settings with versions and rollback | owner requirement: change once, update everywhere | owner
- 2026-11-28 | Staff permissions as flags | resolves "configurable" open item | Claude, pending client approval
- 2026-11-28 | Errors and statuses use icons/weight/borders, no new colours | palette is locked | Claude

## 8. Lessons and Gotchas

(Add short entries as they are discovered. Example format: `problem -> fix`.)

- Hero photo compression can leave a visible seam against `#F2F2F2`; match background edges and test on real phones.
- `#777777` on white is borderline for small text; use it only for placeholders, disabled, captions, or text 18 px+.

## 9. Open Questions for the Client

1. Logo files, WhatsApp number, Instagram and Facebook URLs.
2. Return, Shipping, Privacy, Terms text.
3. Payment aggregator choice and onboarding.
4. Staff permission defaults (proposed: orders only).
5. Courier partners and rates; COD fee and limits.
6. Size charts; domain and hosting ownership; launch dates; post-launch support.

## 10. Session Log (newest first, keep last ~10, summarise older ones)

Format: `date | tool | what was done | what is next`

- 2026-11-28 | Claude (chat) | Reviewed idea, produced PDF + PRD + ARCHITECTURE + AGENTS + this file | Initialise repo and start P1

---

### Rules for updating this file

1. At session start: read `AGENTS.md`, then this file, then the PRD requirements for your task.
2. At session end: update sections 5, 6, 7 (if a decision was made), 8 (if you learned something), 10.
3. Record decisions and reasons, not code. Code lives in git.
4. Never delete a decision; mark it superseded with a date instead.
5. If two tools edited this file, merge by keeping both entries; do not overwrite the other tool's lines.
