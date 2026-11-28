# GADE

GADE is a minimalist, monochrome clothing and lifestyle e-commerce site for
Pakistan (currency PKR, time zone Asia/Karachi). It ships in two phases on one
codebase: Phase 1 is a "Coming Soon" page, Phase 2 is the full store. A Super
Admin setting (`site.phase`) switches between them.

The plan, slice statuses and the complete website flow live in
[TRACK.md](TRACK.md). The requirements live in `PRD.md`, the technical design
in `ARCHITECTURE.md`, and the working rules in `AGENTS.md`.

## Prerequisites

- Node.js 20 or newer
- pnpm
- PostgreSQL — **optional for Phase 1**. Without a database the site renders
  the Coming Soon page with default brand data.

## Run locally

```bash
pnpm install
cp .env.example .env
pnpm dev
```

Then open http://localhost:3000 — the Phase 1 Coming Soon page. While the
phase is `coming_soon`, every other public route redirects to `/`
(`src/proxy.ts`).

## With a database (optional in Phase 1)

Set `DATABASE_URL` (and, for the first Super Admin, `SUPER_ADMIN_EMAIL` /
`SUPER_ADMIN_PASSWORD`) in `.env`, then:

```bash
pnpm db:migrate   # apply the Prisma schema
pnpm db:seed      # default site settings + first Super Admin
```

The brand service then reads WhatsApp number, social URLs and the site
phase from the `site_settings` table; any read failure falls back to the
defaults in `src/server/services/brand.ts`.

## Checks

Run these before opening a pull request:

```bash
pnpm lint
pnpm typecheck
pnpm check:palette
pnpm test
```

For changes that touch user flows, also run `pnpm test:e2e` once end-to-end
tests exist.

## Working method

- One branch per slice; slices are big, phase-sized chunks (owner revision,
  2026-11-28). Nothing goes straight to `main`.
- Every slice opens a pull request into `main` and is squash-merged.
- Every pull request lists the `FR-…` requirement IDs it covers and its test
  results.
- See TRACK.md for the slice list, statuses and decision notes.
