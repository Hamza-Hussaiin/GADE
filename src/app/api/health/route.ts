import { NextResponse } from "next/server";
import { getDb } from "@/server/db";

/**
 * Health check (audit MAJ-17): the endpoint uptime monitors and the
 * host's health probe point at. Reports the app as up, and the
 * database as ok / not_configured (the no-database preview mode is a
 * legitimate state) / down (503, so monitors alert on it).
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const db = getDb();
  if (!db) {
    return NextResponse.json({ status: "ok", db: "not_configured" });
  }
  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", db: "ok" });
  } catch {
    return NextResponse.json(
      { status: "error", db: "down" },
      { status: 503 },
    );
  }
}
