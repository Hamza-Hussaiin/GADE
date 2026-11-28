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

  return (
    <Link
      href={`/shop/${product.slug}`}
      className="group lift flex h-full flex-col border border-charcoal/20 bg-white hover:border-charcoal/50"
    >
      <div className="relative aspect-square overflow-hidden bg-light-grey">
        {image ? (
          <Image
            src={image.url}
            alt={image.alt}
            fill
            className="object-cover transition-transform duration-200 group-hover:scale-[1.04]"
            sizes="(max-width: 640px) 50vw, 25vw"
          />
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
      <div className="flex flex-1 flex-col gap-1 p-4">
        <h3 className="text-sm font-semibold text-black group-hover:underline group-hover:underline-offset-4">
          {product.name}
        </h3>
        <p className="text-xs tracking-wide text-medium-grey uppercase">
          {product.category.name}
        </p>
        <p className="mt-auto pt-2 text-sm font-medium text-charcoal">
          {price !== null ? formatPKR(price) : "—"}
        </p>
      </div>
    </Link>
  );
}
