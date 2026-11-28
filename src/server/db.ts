import { PrismaClient } from "@prisma/client";
import { hasDatabaseUrl } from "./env";

/**
 * Lazy Prisma client (slice S0.3).
 *
 * Importing this module never connects to the database and never throws:
 * `getDb()` returns `null` when DATABASE_URL is not configured, which is
 * how the Phase 1 page renders statically with default brand data. The
 * client itself connects lazily on its first query.
 */
const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export function getDb(): PrismaClient | null {
  if (!hasDatabaseUrl()) {
    return null;
  }
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = new PrismaClient();
  }
  return globalForPrisma.prisma;
}
