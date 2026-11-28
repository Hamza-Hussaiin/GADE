/**
 * Seed — slices S0.3 + M1.
 *
 * Creates the default site settings and, when SUPER_ADMIN_EMAIL and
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
];

async function main(): Promise<void> {
  for (const setting of DEFAULT_SETTINGS) {
    await prisma.siteSetting.upsert({
      where: { key: setting.key },
      create: { key: setting.key, value: setting.value as object },
      update: {},
    });
  }
  console.log(`Seeded ${DEFAULT_SETTINGS.length} default site settings.`);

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
    console.log(`Super Admin already exists (${email}); leaving it as is.`);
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
