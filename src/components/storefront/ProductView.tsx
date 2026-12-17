"use client";

import { useMemo, useState, type ReactNode } from "react";
import type {
  CatalogImage,
  CatalogVariant,
} from "@/server/services/catalog-types";
import { galleryForColour } from "@/lib/card-colours";
import ProductGallery from "./ProductGallery";
import ProductPurchase from "./ProductPurchase";

/**
 * The top of the product page (owner request, 2026-12-03): gallery
 * and purchase panel under ONE colour state. Picking a colour in the
 * purchase panel now swaps the gallery to that colour's pictures —
 * before this, the two were separate components that never spoke, so
 * the picture stayed the same whatever colour was tapped. The
 * gallery is remounted per colour (key) so it restarts at that
 * colour's front picture. The title block and the description
 * accordions stay server-rendered and arrive as props.
 */
export default function ProductView({
  images,
  videoUrl,
  productName,
  variants,
  colours,
  initialColour,
  discountPercent = 0,
  header,
  details,
  showStockCount = false,
}: {
  images: CatalogImage[];
  videoUrl: string | null;
  productName: string;
  variants: CatalogVariant[];
  colours: string[];
  initialColour: string | null;
  /** Product discount percentage for the purchase panel price. */
  discountPercent?: number;
  header: ReactNode;
  details: ReactNode;
  /** Staff/admin viewers see exact stock counts; customers do not. */
  showStockCount?: boolean;
}) {
  const [colour, setColour] = useState<string | null>(initialColour);
  const galleryImages = useMemo(
    () => galleryForColour(images, colour),
    [images, colour],
  );

  return (
    <div className="mt-4 grid gap-6 sm:mt-6 lg:grid-cols-2 lg:gap-10">
      <ProductGallery
        key={colour ?? "all"}
        images={galleryImages}
        productName={productName}
        videoUrl={videoUrl}
      />
      <div className="lg:sticky lg:top-6 lg:self-start">
        {header}
        <div className="mt-4 border-t border-charcoal/20 pt-4">
          <ProductPurchase
            variants={variants}
            colours={colours}
            colour={colour}
            onColourChange={setColour}
            discountPercent={discountPercent}
            showStockCount={showStockCount}
          />
        </div>
        {details}
      </div>
    </div>
  );
}
