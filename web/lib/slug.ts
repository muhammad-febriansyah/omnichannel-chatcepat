// Slug from a name, with -2, -3, … while it is taken. `fallback` when no letter or digit is left.
export async function uniqueSlug(name: string, fallback: string, taken: (slug: string) => boolean | Promise<boolean>): Promise<string> {
  const base = slugify(name) || fallback;
  for (let i = 1; ; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    if (!(await taken(slug))) return slug;
  }
}

export function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40).replace(/^-+|-+$/g, "");
}
