import type { Metadata } from "next";
import { notFound } from "next/navigation";
import StorefrontShell from "@/components/storefront/StorefrontShell";
import SocialIcons from "@/components/brand/SocialIcons";
import { getBrand } from "@/server/services/brand";
import * as pagesService from "@/server/services/pages";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { headingClass } from "@/components/forms";
import {
  NO_INDEX_ROBOTS,
  buildSeoMetadata,
  pageSeoDescription,
} from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = await pagesService.getPageContent(slug);
  if (!page) {
    return { title: "Page not found", robots: NO_INDEX_ROBOTS };
  }
  return buildSeoMetadata({
    title: `${page.title} · GADE`,
    description: pageSeoDescription(
      page.body,
      `${page.title} information from GADE clothing in Pakistan.`,
    ),
    path: `/pages/${page.slug}`,
  });
}

/** Render the plain text page body: ## lines are subheadings. */
function PageBody({ body }: { body: string }) {
  const blocks = body.split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean);
  return (
    <div className="mt-6 flex flex-col gap-4">
      {blocks.map((block, index) =>
        block.startsWith("## ") ? (
          <h2
            key={index}
            className="mt-2 text-base font-bold tracking-tight text-black"
          >
            {block.replace(/^## /, "")}
          </h2>
        ) : (
          <p key={index} className="text-sm leading-7 text-charcoal">
            {block}
          </p>
        ),
      )}
    </div>
  );
}

/**
 * Public store pages (FR-ADM-2, final slice): shipping, returns,
 * privacy, terms, FAQ and contact, rendered from the editable page
 * content inside the storefront shell.
 */
export default async function StorePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = await pagesService.getPageContent(slug);
  if (!page) {
    notFound();
  }
  const brand = slug === "contact" ? await getBrand() : null;
  const whatsapp = brand
    ? buildWhatsAppUrl(brand.whatsappNumber, brand.whatsappPrefill)
    : null;

  return (
    <StorefrontShell>
      <div className="rise mx-auto w-full max-w-3xl py-2">
        <h1 className={headingClass}>{page.title}</h1>
        <PageBody body={page.body} />
        {brand ? (
          <div className="mt-8 border border-charcoal/15 bg-white p-5">
            <ul className="flex flex-col gap-2 text-sm text-charcoal">
              {whatsapp ? (
                <li>
                  WhatsApp:{" "}
                  <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="font-semibold text-black">
                    Chat with GADE
                  </a>
                </li>
              ) : null}
              {brand.email ? (
                <li>
                  Email:{" "}
                  <a href={`mailto:${brand.email}`} className="font-semibold text-black">
                    {brand.email}
                  </a>
                </li>
              ) : null}
            </ul>
            <div className="mt-4">
              <SocialIcons brand={brand} />
            </div>
          </div>
        ) : null}
      </div>
    </StorefrontShell>
  );
}
