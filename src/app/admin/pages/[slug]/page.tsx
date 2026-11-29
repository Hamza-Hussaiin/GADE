import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import * as pagesService from "@/server/services/pages";
import {
  buttonClass,
  formErrorClass,
  headingClass,
  inputClass,
  labelClass,
  noticeClass,
  secondaryButtonClass,
} from "@/components/forms";
import { restorePageVersionAction, updatePageAction } from "../actions";

export const metadata: Metadata = {
  title: "Edit page · GADE Admin",
  description: "Edit a store page and its version history.",
};

export const dynamic = "force-dynamic";

/**
 * Page editor with version history (FR-ADM-2, final slice). Saving
 * snapshots the previous content; any snapshot can be restored.
 * Lines starting with ## render as subheadings on the store.
 */
export default async function AdminPageEditor({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ notice?: string; error?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  const { slug } = await params;
  const { notice, error } = await searchParams;
  if (user.role !== "super_admin") {
    return (
      <div>
        <h1 className={headingClass}>Edit page</h1>
        <p className={`${formErrorClass} mt-6`} role="alert">
          Page content is Super Admin only.
        </p>
      </div>
    );
  }
  const page = await pagesService.getPageContent(slug);
  if (!page) {
    notFound();
  }
  const versions = await pagesService.listPageVersions(slug);

  return (
    <div className="mx-auto w-full max-w-3xl">
      <p className="text-xs font-semibold tracking-[0.2em] text-medium-grey uppercase">
        <Link href="/admin/pages" className="transition-colors duration-200 hover:text-black">
          Pages
        </Link>{" "}
        / {page.slug}
      </p>
      <h1 className={`${headingClass} mt-2`}>{page.title}</h1>
      <p className="mt-2 text-sm text-medium-grey">
        Live at /pages/{page.slug}.{" "}
        {page.isDefault
          ? "This is the drafted default text, not yet edited."
          : "This page has been edited and saved."}{" "}
        Lines starting with ## become subheadings; blank lines separate paragraphs.
      </p>

      {notice ? (
        <p className={`${noticeClass} mt-6`} role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className={`${formErrorClass} mt-6`} role="alert">
          {error}
        </p>
      ) : null}

      <form action={updatePageAction} className="mt-8 flex flex-col gap-4">
        <input type="hidden" name="slug" value={page.slug} />
        <div>
          <label htmlFor="page-title" className={labelClass}>
            Title
          </label>
          <input id="page-title" name="title" defaultValue={page.title} className={inputClass} />
        </div>
        <div>
          <label htmlFor="page-body" className={labelClass}>
            Body
          </label>
          <textarea
            id="page-body"
            name="body"
            rows={18}
            defaultValue={page.body}
            className={`${inputClass} leading-6`}
          />
        </div>
        <div>
          <button type="submit" className={buttonClass}>
            Save page
          </button>
        </div>
      </form>

      <section aria-label="Version history" className="mt-12">
        <h2 className="text-[11px] font-semibold tracking-[0.25em] text-black uppercase">
          Version history
        </h2>
        {versions.length === 0 ? (
          <p className="mt-3 text-sm text-medium-grey">
            No previous versions yet. The first save will snapshot the current text here.
          </p>
        ) : (
          <ul className="mt-4 flex flex-col gap-3">
            {versions.map((version) => (
              <li key={version.id} className="border border-charcoal/15 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-charcoal">
                    <span className="font-semibold text-black">{version.title}</span> · saved{" "}
                    {version.createdAt.toLocaleString("en-PK", { timeZone: "Asia/Karachi" })}
                  </p>
                  <form action={restorePageVersionAction}>
                    <input type="hidden" name="slug" value={page.slug} />
                    <input type="hidden" name="versionId" value={version.id} />
                    <button type="submit" className={secondaryButtonClass}>
                      Restore this version
                    </button>
                  </form>
                </div>
                <p className="mt-2 line-clamp-3 text-sm text-medium-grey">{version.body}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
