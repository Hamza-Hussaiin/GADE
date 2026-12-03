import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { hasPermission } from "@/server/auth/permissions";
import * as catalog from "@/server/services/catalog";
import {
  buttonClass,
  cardClass,
  formErrorClass,
  headingClass,
  inputClass,
  labelClass,
  noticeClass,
  secondaryButtonClass,
} from "@/components/forms";
import ProductFields from "../ProductFields";
import EditProductForm from "../EditProductForm";
import {
  deleteProductImageAction,
  deleteSizeChartAction,
  deleteProductVideoAction,
  moveProductImageAction,
  saveProductAction,
  setProductImageColourAction,
  uploadProductImageAction,
  uploadSizeChartAction,
} from "../actions";
import VideoUpload from "../VideoUpload";
import { isRemoteStorage } from "@/server/storage";

export const metadata: Metadata = {
  title: "Edit product",
  description: "Edit a GADE product.",
};

export const dynamic = "force-dynamic";

/**
 * Product edit (M2): ONE form for the details, colours and variants
 * with a Save product button at the end (owner request, 2026-12-03 —
 * the page used to be a stack of per-section forms and edits were
 * lost when no section button was pressed), plus image management
 * (upload, ordering, delete), the size chart and the product video,
 * whose own buttons apply straight away. Guarded by `catalog.manage`.
 */
export default async function AdminEditProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; error?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  const { id } = await params;
  const { notice, error } = await searchParams;

  if (!hasPermission(user, "catalog.manage")) {
    return (
      <div>
        <h1 className={headingClass}>Edit product</h1>
        <p className={`${formErrorClass} mt-6`} role="alert">
          You do not have permission to manage the catalog (catalog.manage).
        </p>
      </div>
    );
  }

  const product = await catalog.getProductAdmin(id);
  if (!product) {
    notFound();
  }
  const categories = await catalog.listCategories(false);
  // The colour choices offered by every picker on this page: the
  // declared list first, then any variant colour not on it, so an
  // existing value is always selectable.
  const colourOptions = [...product.colours];
  for (const variant of product.variants) {
    if (variant.colour && !colourOptions.includes(variant.colour)) {
      colourOptions.push(variant.colour);
    }
  }
  // Position of each picture inside its own colour group (the first
  // is the front, the second the back), for the badges below.
  const groupPositions = new Map<string, number>();
  const imageBadges = new Map<string, string>();
  for (const image of product.images) {
    const key = image.colour ?? "";
    const position = (groupPositions.get(key) ?? 0) + 1;
    groupPositions.set(key, position);
    imageBadges.set(
      image.id,
      position === 1 ? "Front" : position === 2 ? "Back" : `Extra ${position}`,
    );
  }

  return (
    <div>
      <h1 className={headingClass}>{product.name}</h1>
      <p className="mt-2 text-sm text-medium-grey">
        <Link href="/admin/products" className="font-semibold text-black transition-opacity duration-200 hover:opacity-70">
          Back to products
        </Link>{" "}
        · storefront: /shop/{product.slug}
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

      <p className="mt-3 text-sm text-medium-grey">
        Change anything in the Details, Colours or Variants sections,
        then press <strong className="text-black">Save product</strong>{" "}
        at the end. One save updates everything together. Pictures, the
        size chart and the video below have their own buttons and apply
        straight away.
      </p>

      <EditProductForm
        productId={product.id}
        initialColours={product.colours}
        variants={product.variants}
      >
        <ProductFields
          categories={categories}
          product={product}
          idPrefix="edit"
        />
      </EditProductForm>

      <section className={`${cardClass} mt-8`} aria-label="Images">
        <h2 className="text-lg font-semibold text-black">
            Images · {product.images.length}
          </h2>
          <p className="mt-1 text-sm text-medium-grey">
            Pictures are grouped by colour: up to 5 for each colour,
            plus 5 shared ones. Inside a group, the first picture is
            the front and the second is the back. On the product page,
            picking a colour shows that colour&apos;s pictures; the
            shared pictures show for every colour.
          </p>
        {product.images.length > 0 ? (
          <ul className="mt-4 grid gap-4 sm:grid-cols-3">
            {product.images.map((image, index) => (
              <li key={image.id} className="border border-charcoal/20 p-3">
                <div className="relative aspect-square bg-light-grey">
                  <Image
                    src={image.url}
                    alt={image.alt}
                    fill
                    className="object-cover"
                  />
                  <span className="absolute top-2 left-2 bg-black px-2 py-0.5 text-[10px] font-semibold tracking-[0.14em] text-white uppercase">
                    {imageBadges.get(image.id)}
                  </span>
                  <span className="absolute top-2 right-2 bg-white px-2 py-0.5 text-[10px] font-semibold tracking-[0.14em] text-black uppercase ring-1 ring-charcoal/25">
                    {image.colour ?? "All colours"}
                  </span>
                </div>
                <p className="mt-2 truncate text-xs text-medium-grey">
                  {image.url}
                </p>
                <form action={setProductImageColourAction} className="mt-2 flex gap-2">
                  <input type="hidden" name="productId" value={product.id} />
                  <input type="hidden" name="imageId" value={image.id} />
                  <select
                    name="colour"
                    defaultValue={image.colour ?? ""}
                    aria-label={`Colour for picture ${index + 1}`}
                    className="min-w-0 flex-1 border border-charcoal/30 bg-white px-2 py-1.5 text-xs text-charcoal focus:border-black focus:outline-none"
                  >
                    <option value="">All colours (shared)</option>
                    {colourOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                  <button type="submit" className={secondaryButtonClass}>
                    Set colour
                  </button>
                </form>
                <div className="mt-2 flex flex-wrap gap-2">
                  <form action={moveProductImageAction}>
                    <input type="hidden" name="productId" value={product.id} />
                    <input type="hidden" name="imageId" value={image.id} />
                    <input type="hidden" name="direction" value="-1" />
                    <button
                      type="submit"
                      disabled={index === 0}
                      className={secondaryButtonClass}
                    >
                      Earlier
                    </button>
                  </form>
                  <form action={moveProductImageAction}>
                    <input type="hidden" name="productId" value={product.id} />
                    <input type="hidden" name="imageId" value={image.id} />
                    <input type="hidden" name="direction" value="1" />
                    <button
                      type="submit"
                      disabled={index === product.images.length - 1}
                      className={secondaryButtonClass}
                    >
                      Later
                    </button>
                  </form>
                  <form action={deleteProductImageAction}>
                    <input type="hidden" name="productId" value={product.id} />
                    <input type="hidden" name="imageId" value={image.id} />
                    <button type="submit" className={secondaryButtonClass}>
                      Delete
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-medium-grey">
            No images yet. The storefront shows a monochrome placeholder
            until the first image is uploaded.
          </p>
        )}
        <form
          action={uploadProductImageAction}
          encType="multipart/form-data"
          className="mt-5 flex flex-col gap-3"
        >
          <input type="hidden" name="productId" value={product.id} />
          <div>
            <label htmlFor="product-image" className={labelClass}>
              Upload an image (PNG, JPEG or WebP, max 5 MB)
            </label>
            <input
              id="product-image"
              name="image"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              required
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="product-image-colour" className={labelClass}>
              This picture belongs to
            </label>
            <select
              id="product-image-colour"
              name="colour"
              className={inputClass}
            >
              <option value="">All colours (shared)</option>
              {colourOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="product-image-alt" className={labelClass}>
              Alt text (blank = product name)
            </label>
            <input
              id="product-image-alt"
              name="alt"
              className={inputClass}
            />
          </div>
          <div>
            <button type="submit" className={buttonClass}>
              Upload image
            </button>
          </div>
        </form>
      </section>

      <section className={`${cardClass} mt-8`} aria-label="Size chart">
        <h2 className="text-lg font-semibold text-black">Size chart</h2>
        <p className="mt-2 text-sm text-medium-grey">
          One size chart picture for this product. Customers see it on
          the product page, in the Size chart section under the size
          guide. PNG, JPEG or WebP, maximum 5 MB.
        </p>
        {product.sizeChartUrl ? (
          <div className="mt-4">
            <Image
              src={product.sizeChartUrl}
              alt={`Size chart for ${product.name}`}
              width={640}
              height={480}
              className="h-auto w-full max-w-md border border-charcoal/20 object-contain"
            />
            <form action={deleteSizeChartAction} className="mt-3">
              <input type="hidden" name="productId" value={product.id} />
              <button type="submit" className={secondaryButtonClass}>
                Remove size chart
              </button>
            </form>
          </div>
        ) : (
          <p className="mt-3 text-sm text-medium-grey">No size chart yet.</p>
        )}
        <form
          action={uploadSizeChartAction}
          encType="multipart/form-data"
          className="mt-4 flex flex-col gap-3"
        >
          <input type="hidden" name="productId" value={product.id} />
          <div>
            <label htmlFor="product-size-chart" className={labelClass}>
              {product.sizeChartUrl ? "Replace the size chart" : "Upload a size chart"}
            </label>
            <input
              id="product-size-chart"
              name="sizeChart"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              required
              className={inputClass}
            />
          </div>
          <div>
            <button type="submit" className={buttonClass}>
              {product.sizeChartUrl ? "Replace size chart" : "Upload size chart"}
            </button>
          </div>
        </form>
      </section>

      <section className={`${cardClass} mt-8`} aria-label="Product video">
        <h2 className="text-lg font-semibold text-black">Product video</h2>
        <p className="mt-2 text-sm text-medium-grey">
          One video for this product. Customers see it in the photo
          gallery on the product page, after the pictures, and can
          play it there. MP4, WebM or MOV.
        </p>
        {product.videoUrl ? (
          <div className="mt-4">
            <video
              src={product.videoUrl}
              controls
              playsInline
              preload="metadata"
              className="w-full max-w-md bg-black"
            />
            <form action={deleteProductVideoAction} className="mt-3">
              <input type="hidden" name="productId" value={product.id} />
              <button type="submit" className={secondaryButtonClass}>
                Remove video
              </button>
            </form>
          </div>
        ) : (
          <p className="mt-3 text-sm text-medium-grey">No video yet.</p>
        )}
        <VideoUpload
          productId={product.id}
          direct={isRemoteStorage()}
          hasVideo={Boolean(product.videoUrl)}
        />
      </section>

      <section className={`${cardClass} mt-8`} aria-label="Save changes">
        <h2 className="text-lg font-semibold text-black">Save changes</h2>
        <p className="mt-1 text-sm text-medium-grey">
          This button saves the Details, Colours and Variants sections
          above, all together. Picture, size chart and video changes
          use their own buttons and have already applied.
        </p>
        <div className="mt-4">
          <button
            type="submit"
            form="edit-product-form"
            formAction={saveProductAction}
            className={buttonClass}
          >
            Save product
          </button>
        </div>
      </section>
    </div>
  );
}
