import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { PAGE_DEFINITIONS } from "@/lib/page-defaults";
import * as pagesService from "@/server/services/pages";
import { ChevronRightIcon, FileIcon } from "@/components/icons";
import { formErrorClass, headingClass } from "@/components/forms";

export const metadata: Metadata = {
  title: "Pages · GADE Admin",
  description: "Edit store page content.",
};

export const dynamic = "force-dynamic";

/**
 * Page content list (FR-ADM-2, final slice). Super Admin only, per
 * the PRD permission matrix (pages cannot be delegated).
 */
export default async function AdminPagesPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (user.role !== "super_admin") {
    return (
      <div>
        <h1 className={headingClass}>Pages</h1>
        <p className={`${formErrorClass} mt-6`} role="alert">
          Page content is Super Admin only.
        </p>
      </div>
    );
  }

  const pages = await Promise.all(
    PAGE_DEFINITIONS.map((definition) => pagesService.getPageContent(definition.slug)),
  );

  return (
    <div>
      <h1 className={headingClass}>Pages</h1>
      <p className="mt-2 max-w-2xl text-sm text-medium-grey">
        The legal and help pages of the store. The current texts are
        drafts written for launch; review each one, edit where needed,
        and every save keeps the previous version so nothing is lost.
      </p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {pages.map((page) =>
          page ? (
            <li key={page.slug}>
              <Link
                href={`/admin/pages/${page.slug}`}
                className="lift group flex h-full flex-col border border-charcoal/15 bg-white p-5 hover:border-black"
              >
                <span className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center bg-light-grey text-black">
                    <FileIcon className="h-5 w-5" />
                  </span>
                  <ChevronRightIcon className="h-4 w-4 text-medium-grey transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-black" />
                </span>
                <span className="mt-4 text-base font-bold text-black">{page.title}</span>
                <span className="mt-1 text-xs tracking-[0.12em] text-medium-grey uppercase">
                  /pages/{page.slug} {page.isDefault ? "· draft default" : "· edited"}
                </span>
              </Link>
            </li>
          ) : null,
        )}
      </ul>
    </div>
  );
}
