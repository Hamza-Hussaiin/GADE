/**
 * URL slug helper (M2): "Essential Crew-Neck Tee" ->
 * "essential-crew-neck-tee". Used for category and product slugs in
 * the admin (auto-generated from the name, editable before save).
 * Pure.
 */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
