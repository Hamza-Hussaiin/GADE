import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";

/**
 * Boots a throwaway PostgreSQL for the integration suite, applies every
 * migration and loads the seed (which also creates the Super Admin used
 * as the staff actor in the tests). The database lives in a temp dir and
 * is stopped and discarded at the end of the run — nothing here touches
 * a real DATABASE_URL: the suite refuses to start if one is already set
 * to a non-local database.
 */

const PORT = 5544;
const DB_NAME = "gade_it";

let pg: EmbeddedPostgres | null = null;

export async function setup(): Promise<void> {
  const existing = process.env.DATABASE_URL;
  if (existing && !existing.includes("localhost") && !existing.includes("127.0.0.1")) {
    throw new Error(
      "Integration tests refuse to run: DATABASE_URL points at a non-local database.",
    );
  }

  // Escape hatch for containers/CI that provide their own throwaway
  // server (or where the test runner cannot spawn Postgres itself):
  // GADE_IT_DATABASE_URL points at an empty local database to use
  // instead of booting the embedded one.
  const external = process.env.GADE_IT_DATABASE_URL;
  let url: string;
  if (external) {
    if (!external.includes("localhost") && !external.includes("127.0.0.1")) {
      throw new Error("GADE_IT_DATABASE_URL must be a local database.");
    }
    url = external;
  } else {
    const databaseDir = mkdtempSync(join(tmpdir(), "gade-it-pg-"));
    pg = new EmbeddedPostgres({
      databaseDir,
      user: "gade",
      password: "gade",
      port: PORT,
      persistent: false,
    });
    await pg.initialise();
    await pg.start();
    await pg.createDatabase(DB_NAME);
    url = `postgresql://gade:gade@localhost:${PORT}/${DB_NAME}`;
  }
  process.env.DATABASE_URL = url;
  process.env.DIRECT_URL = url;
  process.env.SUPER_ADMIN_EMAIL = "admin@gade.test";
  process.env.SUPER_ADMIN_PASSWORD = "integration-admin-password";
  process.env.SUPER_ADMIN_NAME = "Integration Admin";

  // Invoke the CLIs through node directly — no reliance on npx shims.
  const run = (command: string) =>
    execSync(command, { stdio: "inherit", env: process.env });
  run("node node_modules/prisma/build/index.js migrate deploy");
  run("node node_modules/tsx/dist/cli.mjs prisma/seed.ts");
}

export async function teardown(): Promise<void> {
  await pg?.stop();
  pg = null;
}
