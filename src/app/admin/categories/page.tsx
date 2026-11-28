import type { Metadata } from "next";
import { redirect } from "next/navigation";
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
import {
  createCategoryAction,
  setCategoryActiveAction,
  updateCategoryAction,
} from "./actions";

export const metadata: Metadata = {
  title: "Categories",
  description: "GADE catalog categories.",
};

export const dynamic = "force-dynamic";

/**
 * Category admin (M2). Guarded by `categories.manage` here and again
 * in every action. Slug is auto-generated from the name by the schema
 * when the submitted value needs normalising.
 */
export default async function AdminCategoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; error?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  const { notice, error } = await searchParams;

  if (!hasPermission(user, "categories.manage")) {
    return (
      <div>
        <h1 className={headingClass}>Categories</h1>
        <p className={`${formErrorClass} mt-6`} role="alert">
          You do not have permission to manage categories
          (categories.manage).
        </p>
      </div>
    );
  }

  const categories = await catalog.listCategories(false);
  const byId = new Map(categories.map((c) => [c.id, c]));

  return (
    <div>
      <h1 className={headingClass}>Categories</h1>
      <p className="mt-2 text-sm text-medium-grey">
        Root categories (Clothing, Accessories) can hold sub-categories.
        Deactivated categories disappear from the storefront. Every
        change is audit-logged.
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

      <section className={`${cardClass} mt-8`} aria-label="Create category">
        <h2 className="text-lg font-semibold text-black">New category</h2>
        <form
          action={createCategoryAction}
          className="mt-4 grid gap-4 sm:grid-cols-2"
        >
          <div>
            <label htmlFor="cat-name" className={labelClass}>
              Name
            </label>
            <input id="cat-name" name="name" required className={inputClass} />
          </div>
          <div>
            <label htmlFor="cat-slug" className={labelClass}>
              Slug (blank = from name)
            </label>
            <input id="cat-slug" name="slug" className={inputClass} />
          </div>
          <div>
            <label htmlFor="cat-parent" className={labelClass}>
              Parent category
            </label>
            <select id="cat-parent" name="parentId" className={inputClass}>
              <option value="">— Root category —</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="cat-sort" className={labelClass}>
              Sort order
            </label>
            <input
              id="cat-sort"
              name="sortOrder"
              type="number"
              min={0}
              defaultValue={0}
              className={inputClass}
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-charcoal">
            <input type="checkbox" name="isActive" defaultChecked />
            Active (visible in the storefront)
          </label>
          <div>
            <button type="submit" className={buttonClass}>
              Create category
            </button>
          </div>
        </form>
      </section>

      <section className="mt-8" aria-label="All categories">
        <h2 className="text-lg font-semibold text-black">All categories</h2>
        {categories.length === 0 ? (
          <p className="mt-3 text-sm text-medium-grey">
            No categories yet. Connect a database and run the seed, or
            create the first category above (saving needs a database).
          </p>
        ) : (
          <ul className="mt-4 flex flex-col gap-4">
            {categories.map((category) => (
              <li key={category.id} className={cardClass}>
                <form
                  action={updateCategoryAction}
                  className="grid gap-4 sm:grid-cols-2"
                >
                  <input type="hidden" name="id" value={category.id} />
                  <div>
                    <label
                      htmlFor={`name-${category.id}`}
                      className={labelClass}
                    >
                      Name
                    </label>
                    <input
                      id={`name-${category.id}`}
                      name="name"
                      defaultValue={category.name}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`slug-${category.id}`}
                      className={labelClass}
                    >
                      Slug
                    </label>
                    <input
                      id={`slug-${category.id}`}
                      name="slug"
                      defaultValue={category.slug}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`parent-${category.id}`}
                      className={labelClass}
                    >
                      Parent category
                    </label>
                    <select
                      id={`parent-${category.id}`}
                      name="parentId"
                      defaultValue={category.parentId ?? ""}
                      className={inputClass}
                    >
                      <option value="">— Root category —</option>
                      {categories
                        .filter((other) => other.id !== category.id)
                        .map((other) => (
                          <option key={other.id} value={other.id}>
                            {other.name}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor={`sort-${category.id}`}
                      className={labelClass}
                    >
                      Sort order
                    </label>
                    <input
                      id={`sort-${category.id}`}
                      name="sortOrder"
                      type="number"
                      min={0}
                      defaultValue={category.sortOrder}
                      className={inputClass}
                    />
                  </div>
                  <label className="flex items-center gap-2 text-sm text-charcoal">
                    <input
                      type="checkbox"
                      name="isActive"
                      defaultChecked={category.isActive}
                    />
                    Active
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <button type="submit" className={buttonClass}>
                      Save
                    </button>
                  </div>
                </form>
                <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-charcoal/10 pt-3 text-sm">
                  <span className="text-medium-grey">
                    /{category.slug}
                    {category.parentId
                      ? ` · under ${byId.get(category.parentId)?.name ?? "—"}`
                      : " · root"}
                    {category.isActive ? "" : " · inactive"}
                  </span>
                  <form action={setCategoryActiveAction}>
                    <input type="hidden" name="id" value={category.id} />
                    <input
                      type="hidden"
                      name="isActive"
                      value={category.isActive ? "false" : "true"}
                    />
                    <button type="submit" className={secondaryButtonClass}>
                      {category.isActive ? "Deactivate" : "Activate"}
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
