/**
 * Seed — slices S0.3 + M1 + M2/M3.
 *
 * Creates the default site settings and the sample catalog (categories,
 * products, variants, opening stock), and, when SUPER_ADMIN_EMAIL and
 * SUPER_ADMIN_PASSWORD are set in the environment, the first Super Admin.
 * Safe to re-run: settings are upserted and an existing Super Admin email
 * is left untouched.
 *
 * Passwords are hashed with argon2id through the app's own password
 * module (src/server/auth/password.ts, FR-AUTH-2) — the M1 replacement
 * for the S0.3 scrypt placeholder. The module has no server-only
 * imports, so the seed and the app hash identically.
 */
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/server/auth/password";
import {
  SAMPLE_CATEGORIES,
  SAMPLE_PRODUCTS,
} from "../src/server/services/sample-catalog";
import { PAGE_DEFINITIONS } from "../src/lib/page-defaults";

const prisma = new PrismaClient();

/** Default site settings, mirrored by the brand service's fallbacks. */
const DEFAULT_SETTINGS: ReadonlyArray<{ key: string; value: unknown }> = [
  { key: "phase", value: "coming_soon" },
  // Client-supplied 2026-11-28: 03001896186 in international format.
  { key: "whatsapp_number", value: "923001896186" },
  {
    key: "whatsapp_prefill",
    value: "Hello GADE, I have a question about your launch.",
  },
  // Client-supplied URLs and contact email (2026-11-28).
  {
    key: "instagram_url",
    value:
      "https://www.instagram.com/gade.pk?utm_source=qr&dmpr=bDR1ZGkzMzNmY3Nk",
  },
  { key: "facebook_url", value: "https://www.facebook.com/share/1DqVC3JTDL/" },
  { key: "contact_email", value: "gade.official01@gmail.com" },
  { key: "coming_soon.notify_form", value: false },
  // Checkout (M4): guest checkout OFF by default (FR-CHK-2), no COD fee,
  // no free-delivery threshold (key absent = none), COD enabled as the
  // launch payment method (owner decision 2026-11-29), 7-day returns.
  { key: "allow_guest_checkout", value: false },
  { key: "cod_fee_paisa", value: 0 },
  { key: "pay.cod_enabled", value: true },
  { key: "return_window_days", value: 7 },
];

/**
 * Catalog seed (M2/M3): the two root categories and the sample
 * products, imported from the same SAMPLE_CATALOG the no-database
 * storefront fallback serves, so both stores are identical. Idempotent
 * by slug/SKU. Opening stock is written as an "initial" StockMovement
 * plus the variant stock update — the same invariant the inventory
 * service keeps (the ledger sums to the stock).
 */
async function seedCatalog(): Promise<void> {
  for (const category of SAMPLE_CATEGORIES) {
    await prisma.category.upsert({
      where: { slug: category.slug },
      create: {
        name: category.name,
        slug: category.slug,
        sortOrder: category.sortOrder,
        isActive: category.isActive,
      },
      update: {},
    });
  }

  let variantCount = 0;
  for (const product of SAMPLE_PRODUCTS) {
    const category = await prisma.category.findUnique({
      where: { slug: product.category.slug },
    });
    if (!category) continue;
    const row = await prisma.product.upsert({
      where: { slug: product.slug },
      create: {
        name: product.name,
        slug: product.slug,
        description: product.description,
        fabric: product.fabric,
        careNotes: product.careNotes,
        sizeGuide: product.sizeGuide,
        categoryId: category.id,
        isActive: product.isActive,
        createdAt: new Date(product.createdAt),
      },
      update: {},
    });
    for (const image of product.images) {
      // Audit MAJ-16: sample photos moved from PNG to WebP — remove
      // the exact legacy PNG row a WebP replaces so re-seeding does
      // not leave both in the gallery.
      if (image.url.endsWith(".webp")) {
        await prisma.productImage.deleteMany({
          where: {
            productId: row.id,
            url: image.url.replace(/\.webp$/, ".png"),
          },
        });
      }
      const existing = await prisma.productImage.findFirst({
        where: { productId: row.id, url: image.url },
      });
      if (!existing) {
        await prisma.productImage.create({
          data: {
            productId: row.id,
            url: image.url,
            alt: image.alt,
            sortOrder: image.sortOrder,
            colour: image.colour,
          },
        });
      } else if (existing.colour !== image.colour) {
        // Backfill the colour tag for sample pictures (quick add slice).
        await prisma.productImage.update({
          where: { id: existing.id },
          data: { colour: image.colour },
        });
      }
    }
    for (const variant of product.variants) {
      const created = await prisma.productVariant.upsert({
        where: { sku: variant.sku },
        create: {
          productId: row.id,
          sku: variant.sku,
          size: variant.size,
          colour: variant.colour,
          pricePaisa: variant.pricePaisa,
          isActive: variant.isActive,
        },
        update: {},
      });
      variantCount += 1;
      if (variant.stock > 0) {
        const movements = await prisma.stockMovement.count({
          where: { variantId: created.id },
        });
        if (movements === 0) {
          await prisma.$transaction([
            prisma.stockMovement.create({
              data: {
                variantId: created.id,
                delta: variant.stock,
                reason: "initial",
                note: "Seed opening stock",
              },
            }),
            prisma.productVariant.update({
              where: { id: created.id },
              data: { stock: variant.stock },
            }),
          ]);
        }
      }
    }
  }
  console.log(
    `Seeded catalog: ${SAMPLE_CATEGORIES.length} categories, ` +
      `${SAMPLE_PRODUCTS.length} products, ${variantCount} variants.`,
  );
}


/** Store pages (FR-ADM-2): create the drafted defaults once; admin
 * edits are never overwritten by re-running the seed. */
async function seedPages(): Promise<void> {
  for (const page of PAGE_DEFINITIONS) {
    const existing = await prisma.pageContent.findUnique({
      where: { slug: page.slug },
    });
    if (!existing) {
      await prisma.pageContent.create({
        data: { slug: page.slug, title: page.title, body: page.defaultBody },
      });
      console.log(`Seeded page: ${page.slug}`);
    }
  }
}

async function main(): Promise<void> {
  await seedPages();
  for (const setting of DEFAULT_SETTINGS) {
    await prisma.siteSetting.upsert({
      where: { key: setting.key },
      create: { key: setting.key, value: setting.value as object },
      update: {},
    });
  }
  console.log(`Seeded ${DEFAULT_SETTINGS.length} default site settings.`);

  await seedCatalog();

  // Shipping (M4, FR-CHK-4): one fallback zone so checkout can price
  // delivery before the Super Admin defines city/province zones in
  // /admin/shipping. PKR 250 flat — an editable placeholder, not a
  // client-confirmed rate.
  const fallbackZone = await prisma.shippingZone.findFirst({
    where: { matchType: "all" },
  });
  if (!fallbackZone) {
    await prisma.shippingZone.create({
      data: {
        name: "Nationwide (default)",
        matchType: "all",
        matchValue: null,
        feePaisa: 25000,
        isActive: true,
      },
    });
    console.log("Seeded default shipping zone (Nationwide, PKR 250).");
  }

  const email = process.env.SUPER_ADMIN_EMAIL;
  const password = process.env.SUPER_ADMIN_PASSWORD;
  if (!email || !password) {
    console.warn(
      "SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD are not set — skipping " +
        "Super Admin creation. Set them and re-run `pnpm db:seed` to " +
        "create the first Super Admin.",
    );
    return;
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    // Re-running the seed with SUPER_ADMIN_PASSWORD set RESETS the
    // Super Admin password to that value (owner recovery path, added
    // 2026-11-29 after a placeholder env left the owner locked out).
    // Only ever touches the account named by SUPER_ADMIN_EMAIL, and
    // only when it really is the super_admin.
    if (existing.role === "super_admin") {
      await prisma.user.update({
        where: { id: existing.id },
        data: {
          passwordHash: await hashPassword(password),
          mustChangePassword: false,
          status: "active",
        },
      });
      console.log(
        `Super Admin already exists (${email}); password reset to the ` +
          "SUPER_ADMIN_PASSWORD value from the environment.",
      );
    } else {
      console.log(`Super Admin already exists (${email}); leaving it as is.`);
    }
    return;
  }

  await prisma.user.create({
    data: {
      email,
      name: "Super Admin",
      passwordHash: await hashPassword(password),
      role: "super_admin",
      status: "active",
    },
  });
  console.log(`Created first Super Admin (${email}).`);
}

main()
  .catch((error: unknown) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
