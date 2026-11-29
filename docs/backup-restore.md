# Backup and restore runbook

GADE's data lives in one PostgreSQL database (Neon) plus uploaded
images. Products, orders, customers and stock history are all in the
database — there is no other state to back up. This runbook covers the
three recovery paths, cheapest first. Written for the audit finding
MAJ-17 (operational readiness); the restore drill in §3 should be run
once before launch and after any major migration.

## 1. Neon point-in-time restore (primary)

Neon keeps a continuous history of the database and can branch or
restore to any point inside the retention window (check the current
plan's window in the Neon console under Project → Settings).

- **Restore to a new branch:** Neon console → Branches → Create branch
  → "From parent at a point in time" → pick the timestamp → point a
  staging deployment's `DATABASE_URL`/`DIRECT_URL` at the branch,
  verify, then swap the production env vars to it.
- **In-place restore** is also offered by Neon; prefer the branch route
  — it leaves the damaged database intact for forensics.

## 2. Logical dump (portable, provider-independent)

Run monthly (and before every production migration) from any machine
with `pg_dump`:

```bash
pg_dump "$DIRECT_URL" --format=custom --file gade-$(date +%F).dump
```

Use the DIRECT (non-pooled) URL — `pg_dump` needs a real session, not
the pooler. Store dumps outside Neon (e.g. an object-storage bucket or
an offline drive); a backup that lives only with the provider it
protects against is not a backup.

Restore into a scratch database first, never over production:

```bash
createdb gade_restore_check
pg_restore --dbname gade_restore_check --no-owner gade-YYYY-MM-DD.dump
```

## 3. Restore drill (do once before launch)

1. Take a dump per §2.
2. Restore it into a scratch database per §2.
3. Run `pnpm db:deploy` against it (should report no pending
   migrations), then start the app against it and place a test COD
   order end to end.
4. Record the date and outcome here: _(not yet run)_.

## 4. Uploaded images

With the local storage driver, uploads live under `public/` on the
host's disk and are NOT covered by database backups — another reason
to set the Cloudinary variables (`CLOUDINARY_CLOUD_NAME`,
`CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) in production: uploads
then live in Cloudinary, which keeps its own redundancy, and this
runbook's database paths cover everything else.

## 5. What is NOT data

Sessions, rate-limit counters and auth tokens live in the database and
restore with it; users will simply be asked to log in again if a
restore crosses a token rotation. `SESSION_SECRET` and the other env
vars are configuration, not data — keep a copy in the password manager,
separate from this repository.
