import type { PageContent, PageContentVersion } from "@prisma/client";
import { getDb } from "@/server/db";
import { AuthError } from "@/server/auth/permissions";
import { logAudit } from "@/server/auth/audit";
import { PAGE_DEFINITIONS, pageDefinition } from "@/lib/page-defaults";

/**
 * Editable store pages (FR-ADM-2, final slice). Content lives in
 * page_contents; every save first snapshots the previous content
 * into page_content_versions, so any older version can be viewed
 * and restored. Without a database (or before the seed runs) the
 * drafted defaults from page-defaults are served.
 */

export interface ResolvedPage {
  slug: string;
  title: string;
  body: string;
  isDefault: boolean;
  /** ISO 8601 for edited pages; null for untouched drafted defaults. */
  updatedAt: string | null;
}

function requireDb() {
  const db = getDb();
  if (!db) {
    throw new AuthError(
      "UNAVAILABLE",
      "Page editing is unavailable until a database is connected.",
    );
  }
  return db;
}

export async function getPageContent(slug: string): Promise<ResolvedPage | null> {
  const definition = pageDefinition(slug);
  if (!definition) return null;
  const db = getDb();
  if (db) {
    try {
      const row = await db.pageContent.findUnique({ where: { slug } });
      if (row) {
        return {
          slug,
          title: row.title,
          body: row.body,
          isDefault: false,
          updatedAt: row.updatedAt.toISOString(),
        };
      }
    } catch {
      // fall through to the drafted default
    }
  }
  return {
    slug,
    title: definition.title,
    body: definition.defaultBody,
    isDefault: true,
    updatedAt: null,
  };
}


/** Every public info page with its real edit timestamp, for the sitemap. */
export async function listResolvedPages(): Promise<ResolvedPage[]> {
  const db = getDb();
  const edited = new Map<string, PageContent>();
  if (db) {
    try {
      const rows = await db.pageContent.findMany();
      for (const row of rows) edited.set(row.slug, row);
    } catch {
      // Drafted defaults below still describe the public pages.
    }
  }
  return PAGE_DEFINITIONS.map((definition) => {
    const row = edited.get(definition.slug);
    return row
      ? {
          slug: definition.slug,
          title: row.title,
          body: row.body,
          isDefault: false,
          updatedAt: row.updatedAt.toISOString(),
        }
      : {
          slug: definition.slug,
          title: definition.title,
          body: definition.defaultBody,
          isDefault: true,
          updatedAt: null,
        };
  });
}

async function snapshot(
  db: NonNullable<ReturnType<typeof getDb>>,
  actorId: string,
  current: ResolvedPage,
): Promise<void> {
  await db.pageContentVersion.create({
    data: {
      slug: current.slug,
      title: current.title,
      body: current.body,
      createdBy: actorId,
    },
  });
}

export async function updatePageContent(
  actorId: string,
  slug: string,
  title: string,
  body: string,
): Promise<void> {
  const db = requireDb();
  const current = await getPageContent(slug);
  if (!current) throw new AuthError("VALIDATION", "Unknown page.");
  if (title.trim().length < 2) {
    throw new AuthError("VALIDATION", "Give the page a title.");
  }
  if (body.trim().length < 10) {
    throw new AuthError("VALIDATION", "The page body is too short.");
  }
  await snapshot(db, actorId, current);
  await db.pageContent.upsert({
    where: { slug },
    create: { slug, title: title.trim(), body: body.trim(), updatedBy: actorId },
    update: { title: title.trim(), body: body.trim(), updatedBy: actorId },
  });
  await logAudit({
    actorId,
    action: "page.update",
    entity: "page",
    entityId: slug,
    newValue: { title: title.trim() },
  });
}

export async function listPageVersions(
  slug: string,
): Promise<PageContentVersion[]> {
  const db = getDb();
  if (!db) return [];
  return db.pageContentVersion.findMany({
    where: { slug },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
}

export async function restorePageVersion(
  actorId: string,
  versionId: string,
): Promise<void> {
  const db = requireDb();
  const version = await db.pageContentVersion.findUnique({
    where: { id: versionId },
  });
  if (!version) throw new AuthError("VALIDATION", "Version not found.");
  const current = await getPageContent(version.slug);
  if (!current) throw new AuthError("VALIDATION", "Unknown page.");
  await snapshot(db, actorId, current);
  await db.pageContent.upsert({
    where: { slug: version.slug },
    create: {
      slug: version.slug,
      title: version.title,
      body: version.body,
      updatedBy: actorId,
    },
    update: { title: version.title, body: version.body, updatedBy: actorId },
  });
  await logAudit({
    actorId,
    action: "page.restore",
    entity: "page",
    entityId: version.slug,
    newValue: { versionId },
  });
}

export type { PageContent };
