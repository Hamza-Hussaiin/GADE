import type { Metadata } from "next";
import Image from "next/image";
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
import { moderateReviewAction } from "./actions";

export const metadata: Metadata = {
  title: "Reviews · GADE Admin",
  description: "Moderate customer reviews.",
};

export const dynamic = "force-dynamic";

/**
 * Review moderation queue (FR-REV-4, final slice). Reviews stay
 * invisible on the storefront until a moderator approves them.
 */
export default async function AdminReviewsPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (!hasPermission(user, "reviews.moderate")) {
    return (
      <div>
        <h1 className={headingClass}>Reviews</h1>
        <p className={`${formErrorClass} mt-6`} role="alert">
          You do not have permission to moderate reviews (reviews.moderate).
        </p>
      </div>
    );
  }

  const pending = await reviewsService.listPendingReviews();

  return (
    <div>
      <h1 className={headingClass}>Reviews</h1>
      <p className="mt-2 text-sm text-medium-grey">
        New reviews wait here first. Nothing appears on the store until
        you approve it.
      </p>

      {pending.length === 0 ? (
        <p className="mt-8 border border-charcoal/15 bg-white p-5 text-sm text-charcoal">
          The moderation queue is empty. New customer reviews will appear here.
        </p>
      ) : (
        <ul className="mt-8 flex flex-col gap-4">
          {pending.map((review) => (
            <li key={review.id} className="border border-charcoal/15 bg-white p-5">
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex items-center gap-1 text-black" aria-label={`Rated ${review.rating} out of 5`}>
                  {Array.from({ length: review.rating }, (_, i) => (
                    <StarIcon key={i} className="h-4 w-4" />
                  ))}
                </span>
                <span className="text-sm font-semibold text-black">{review.productName}</span>
                <span className="text-xs text-medium-grey">
                  by {review.authorName ?? "GADE customer"} ·{" "}
                  {review.createdAt.toLocaleDateString("en-PK", { timeZone: "Asia/Karachi" })}
                </span>
              </div>
              {review.body ? (
                <p className="mt-2 text-sm leading-6 text-charcoal">{review.body}</p>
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
              <div className="mt-4 flex gap-2">
                <form action={moderateReviewAction}>
                  <input type="hidden" name="reviewId" value={review.id} />
                  <input type="hidden" name="decision" value="approved" />
                  <button type="submit" className="bg-black px-4 py-2 text-[11px] font-semibold tracking-[0.12em] text-white uppercase transition-opacity duration-200 hover:opacity-85">
                    Approve and publish
                  </button>
                </form>
                <form action={moderateReviewAction}>
                  <input type="hidden" name="reviewId" value={review.id} />
                  <input type="hidden" name="decision" value="rejected" />
                  <button type="submit" className={secondaryButtonClass}>
                    Reject
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
