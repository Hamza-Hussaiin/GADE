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

## Run locally

```bash
pnpm install
pnpm dev
```

Then open http://localhost:3000. At slice S0.1 this shows a scaffold
placeholder page only — the Coming Soon page arrives in slice P1.2.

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

- One short branch per slice, for example `slice/S0.1-repo-tooling`. Nothing
  goes straight to `main`.
- Every slice opens a pull request into `main` and is squash-merged.
- Every pull request lists the `FR-…` requirement IDs it covers and its test
  results.
- See TRACK.md for the slice list and statuses.
