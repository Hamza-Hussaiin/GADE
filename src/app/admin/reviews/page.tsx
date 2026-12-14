import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { hasPermission } from "@/server/auth/permissions";
import * as reviewsService from "@/server/services/reviews";
import { StarIcon } from "@/components/icons";
import {
  formErrorClass,
  headingClass,
  secondaryButtonClass,
} from "@/components/forms";
import { deleteReviewAction, setReviewVisibilityAction } from "./actions";

export const metadata: Metadata = {
  title: "Reviews · GADE Admin",
  description: "Manage customer reviews.",
};

export const dynamic = "force-dynamic";

const STATUS_LABELS: Record<string, string> = {
  approved: "Published",
  rejected: "Hidden",
  pending: "Waiting",
};

/**
 * Review manage list (FR-REV-4, owner change 2026-12-15). Customer
 * reviews publish immediately; this page is where staff hide, unhide
 * or delete them. Reviews still marked Waiting were written before
 * the change and stay invisible until published here (or edited by
 * their author, which publishes straight away).
 */
export default async function AdminReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{
    confirmDelete?: string;
    error?: string;
    page?: string;
  }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (!hasPermission(user, "reviews.moderate")) {
    return (
      <div>
        <h1 className={headingClass}>Reviews</h1>
        <p className={`${formErrorClass} mt-6`} role="alert">
          You do not have permission to manage reviews (reviews.moderate).
        </p>
      </div>
    );
  }

  const { confirmDelete, error, page } = await searchParams;
  const { reviews, total, waiting, page: currentPage, pageCount } =
    await reviewsService.listReviewsForAdmin(Number(page) || 1);
  const toDelete = confirmDelete
    ? await reviewsService.getReviewForAdmin(confirmDelete)
    : null;

  return (
    <div>
      <h1 className={headingClass}>Reviews</h1>
      <p className="mt-2 text-sm text-medium-grey">
        Customer reviews publish immediately. Hide a review to remove it
        from the store, or delete it permanently.
      </p>

      {error ? (
        <p className={`${formErrorClass} mt-4`} role="alert">
          {error}
        </p>
      ) : null}

      {waiting > 0 ? (
        <p className="mt-4 border border-charcoal/25 bg-light-grey px-4 py-3 text-sm text-charcoal" role="status">
          {waiting} review{waiting === 1 ? "" : "s"} from before this
          change {waiting === 1 ? "is" : "are"} still waiting and not
          visible on the store. Publish {waiting === 1 ? "it" : "them"}{" "}
          below to show {waiting === 1 ? "it" : "them"}.
        </p>
      ) : null}

      {toDelete ? (
        <div
          className="mt-4 border border-black bg-white p-5"
          role="alertdialog"
          aria-label="Confirm review deletion"
        >
          <p className="text-sm font-semibold text-black">
            Delete this review permanently?
          </p>
          <p className="mt-1 text-sm text-charcoal">
            The {toDelete.rating} star review of {toDelete.productName} by{" "}
            {toDelete.authorName ?? "GADE customer"} will be removed for
            good. This cannot be undone.
          </p>
          <div className="mt-4 flex gap-2">
            <form action={deleteReviewAction}>
              <input type="hidden" name="reviewId" value={toDelete.id} />
              <input type="hidden" name="productSlug" value={toDelete.productSlug} />
              <button
                type="submit"
                className="bg-black px-4 py-2 text-[11px] font-semibold tracking-[0.12em] text-white uppercase transition-opacity duration-200 hover:opacity-85"
              >
                Confirm delete
              </button>
            </form>
            <Link href="/admin/reviews" className={secondaryButtonClass}>
              Cancel
            </Link>
          </div>
        </div>
      ) : null}

      {total === 0 ? (
        <p className="mt-8 border border-charcoal/15 bg-white p-5 text-sm text-charcoal">
          No reviews yet. Customer reviews will appear here as soon as
          they are written.
        </p>
      ) : (
        <ul className="mt-8 flex flex-col gap-4">
          {reviews.map((review) => (
            <li key={review.id} className="border border-charcoal/15 bg-white p-5">
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex items-center gap-1 text-black" aria-label={`Rated ${review.rating} out of 5`}>
                  {Array.from({ length: review.rating }, (_, i) => (
                    <StarIcon key={i} className="h-4 w-4" />
                  ))}
                </span>
                <span className="text-sm font-semibold break-words text-black">{review.productName}</span>
                <span className="bg-light-grey px-2 py-0.5 text-[10px] font-semibold tracking-[0.12em] text-charcoal uppercase">
                  {STATUS_LABELS[review.status] ?? review.status}
                </span>
                <span className="text-xs text-medium-grey">
                  by <span className="break-words">{review.authorName ?? "GADE customer"}</span> ·{" "}
                  {review.createdAt.toLocaleDateString("en-PK", { timeZone: "Asia/Karachi" })}
                </span>
              </div>
              {review.body ? (
                <p className="mt-2 text-sm leading-6 break-words text-charcoal">{review.body}</p>
              ) : null}
              {review.photoUrls.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {review.photoUrls.map((url) => (
                    <div key={url} className="relative h-24 w-24 bg-light-grey">
                      <Image src={url} alt="Customer review photo" fill className="object-cover" sizes="96px" />
                    </div>
                  ))}
                </div>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-2">
                {review.status === "approved" ? (
                  <form action={setReviewVisibilityAction}>
                    <input type="hidden" name="reviewId" value={review.id} />
                    <input type="hidden" name="productSlug" value={review.productSlug} />
                    <input type="hidden" name="visible" value="false" />
                    <button type="submit" className={secondaryButtonClass}>
                      Hide from store
                    </button>
                  </form>
                ) : (
                  <form action={setReviewVisibilityAction}>
                    <input type="hidden" name="reviewId" value={review.id} />
                    <input type="hidden" name="productSlug" value={review.productSlug} />
                    <input type="hidden" name="visible" value="true" />
                    <button
                      type="submit"
                      className="bg-black px-4 py-2 text-[11px] font-semibold tracking-[0.12em] text-white uppercase transition-opacity duration-200 hover:opacity-85"
                    >
                      {review.status === "pending" ? "Publish" : "Unhide"}
                    </button>
                  </form>
                )}
                <Link
                  href={`/admin/reviews?confirmDelete=${review.id}`}
                  className={secondaryButtonClass}
                >
                  Delete
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}

      {pageCount > 1 ? (
        <nav
          aria-label="Review pages"
          className="mt-6 flex flex-wrap items-center gap-3 text-sm text-charcoal"
        >
          {currentPage > 1 ? (
            <Link
              href={`/admin/reviews?page=${currentPage - 1}`}
              className={secondaryButtonClass}
            >
              Previous
            </Link>
          ) : null}
          <span>
            Page {currentPage} of {pageCount} · {total} reviews
          </span>
          {currentPage < pageCount ? (
            <Link
              href={`/admin/reviews?page=${currentPage + 1}`}
              className={secondaryButtonClass}
            >
              Next
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
