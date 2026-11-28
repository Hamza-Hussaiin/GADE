import Image from "next/image";
import Link from "next/link";
import {
  productPricePaisa,
  productStock,
  type CatalogProduct,
} from "@/server/services/catalog";
import { formatPKR } from "@/lib/money";

/**
 * Storefront product card (M3): image (or a monochrome placeholder
 * block carrying the product's initial), name, category, price via
 * formatPKR, and a Sold out state when every variant is out of stock.
 */
export default function ProductCard({ product }: { product: CatalogProduct }) {
  const price = productPricePaisa(product);
  const soldOut = productStock(product) === 0;
  const image = product.images[0];
  // Picture 2 is the back (owner request 2026-11-29): when it exists,
  // hovering the card crossfades to it. Front only cards keep the
  // gentle zoom.
  const backImage = product.images[1];

  return (
    <Link
      href={`/shop/${product.slug}`}
      className="group flex h-full flex-col"
    >
      <div className="relative aspect-[4/5] overflow-hidden bg-light-grey">
        {image ? (
          <>
            <Image
              src={image.url}
              alt={image.alt}
              fill
              className={
                backImage
                  ? "object-cover"
                  : "object-cover transition-transform duration-200 group-hover:scale-[1.04]"
              }
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            />
            {backImage ? (
              <Image
                src={backImage.url}
                alt={backImage.alt}
                fill
                aria-hidden="true"
                className="object-cover opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              />
            ) : null}
          </>
        ) : (
          <div
            aria-hidden="true"
            className="flex h-full w-full items-center justify-center"
          >
            <span className="text-6xl font-extrabold tracking-tight text-charcoal/30 uppercase">
              {product.name.charAt(0)}
            </span>
          </div>
        )}
        {soldOut ? (
          <span className="absolute top-2 left-2 bg-black px-2 py-1 text-[11px] font-medium tracking-wide text-white uppercase">
            Sold out
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-0.5 pt-4">
        <p className="text-[10px] font-semibold tracking-[0.22em] text-medium-grey uppercase">
          {product.category.name}
        </p>
        <h3 className="text-sm font-medium text-black">
          {product.name}
        </h3>
        <p className="mt-auto pt-1.5 text-sm text-charcoal">
          {price !== null ? formatPKR(price) : "Unavailable"}
        </p>
      </div>
    </Link>
  );
}
