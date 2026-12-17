import type { CatalogCategory, CatalogProduct } from "@/server/services/catalog";
import { inputClass, labelClass } from "@/components/forms";

/**
 * Shared product fields for the create and edit forms (M2). Present
 * on both pages so the two forms can never drift apart.
 */
export default function ProductFields({
  categories,
  product,
  idPrefix,
}: {
  categories: CatalogCategory[];
  product?: CatalogProduct;
  idPrefix: string;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <label htmlFor={`${idPrefix}-name`} className={labelClass}>
          Name
        </label>
        <input
          id={`${idPrefix}-name`}
          name="name"
          required
          defaultValue={product?.name ?? ""}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-slug`} className={labelClass}>
          Slug (blank = from name)
        </label>
        <input
          id={`${idPrefix}-slug`}
          name="slug"
          defaultValue={product?.slug ?? ""}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-category`} className={labelClass}>
          Category
        </label>
        <select
          id={`${idPrefix}-category`}
          name="categoryId"
          required
          defaultValue={product?.category.id ?? ""}
          className={inputClass}
        >
          <option value="" disabled>
            Choose a category
          </option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${idPrefix}-discount`} className={labelClass}>
          Discount percentage (optional)
        </label>
        <input
          id={`${idPrefix}-discount`}
          name="discountPercent"
          type="number"
          min={0}
          max={90}
          step={1}
          inputMode="numeric"
          placeholder="0"
          defaultValue={
            product && product.discountPercent > 0
              ? product.discountPercent
              : ""
          }
          className={inputClass}
        />
        <p className="mt-1 text-xs text-medium-grey">
          Whole number from 0 to 90. Customers pay the variant price
          reduced by this percentage, rounded to the nearest rupee, and
          the shop shows the sale price with the original struck
          through. Leave blank or 0 for no discount.
        </p>
      </div>
      <div>
        <label htmlFor={`${idPrefix}-fabric`} className={labelClass}>
          Fabric (optional)
        </label>
        <input
          id={`${idPrefix}-fabric`}
          name="fabric"
          defaultValue={product?.fabric ?? ""}
          className={inputClass}
        />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor={`${idPrefix}-description`} className={labelClass}>
          Description
        </label>
        <textarea
          id={`${idPrefix}-description`}
          name="description"
          required
          rows={4}
          defaultValue={product?.description ?? ""}
          className={inputClass}
        />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor={`${idPrefix}-care`} className={labelClass}>
          Care notes (optional)
        </label>
        <textarea
          id={`${idPrefix}-care`}
          name="careNotes"
          rows={2}
          defaultValue={product?.careNotes ?? ""}
          className={inputClass}
        />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor={`${idPrefix}-size-guide`} className={labelClass}>
          Size guide (optional)
        </label>
        <textarea
          id={`${idPrefix}-size-guide`}
          name="sizeGuide"
          rows={2}
          defaultValue={product?.sizeGuide ?? ""}
          className={inputClass}
        />
      </div>
      <label className="flex items-center gap-2 text-sm text-charcoal">
        <input
          type="checkbox"
          name="isActive"
          defaultChecked={product?.isActive ?? true}
        />
        Active (visible in the storefront)
      </label>
    </div>
  );
}
