import { ShopCategory, pathKey, slugify } from "./html";
import { SnapshotCollection, SnapshotProduct } from "../../snapshot";

import { handleFromUrl } from "./products";

/** What the Reader learned from one store listing page (and its category pages). */
export interface StoreListing {
  url: string;
  title: string;
  /** Product URLs listed on (or under) this store. */
  productUrls: string[];
  /** Categories offered by the store's filter / category navigation. */
  categories: ShopCategory[];
  /** 7.0: product path → category slugs, from the listing's `category-*` classes. */
  itemSlugs: Map<string, string[]>;
  /** 7.1 (and 7.0 fallback): category slug → product paths listed on that category's page. */
  members: Map<string, string[]>;
}

const humanize = (slug: string) =>
  slug
    .split("-")
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");

const storeFor = (stores: StoreListing[], key: string): StoreListing | undefined =>
  stores.find((store) => store.productUrls.some((url) => pathKey(url) === key)) ??
  stores.find((store) => key.startsWith(pathKey(store.url) + "/"));

/**
 * Fills `product.categories` (titles) from everything the Reader saw and
 * builds the collections: one per category (handle = slug of the title) and,
 * when `storeCollections` is set (several store pages), one per store page
 * (handle = the store page's slug). Categories with no product in
 * `products` are left out (preview reads a sample). No categories → [].
 */
export const applyCategories = (
  products: SnapshotProduct[],
  stores: StoreListing[],
  pageCategories: Map<string, { slugs: string[]; titles: string[] }>,
  options: { storeCollections: boolean },
): SnapshotCollection[] => {
  const titleBySlug = new Map<string, ShopCategory>();
  for (const store of stores) for (const category of store.categories) if (!titleBySlug.has(category.slug)) titleBySlug.set(category.slug, category);

  for (const product of products) {
    const key = pathKey(product.sourceUrl);
    const store = storeFor(stores, key);
    const titles = [...product.categories];
    const slugs = [...(store?.itemSlugs.get(key) ?? []), ...(pageCategories.get(key)?.slugs ?? [])];
    titles.push(...(pageCategories.get(key)?.titles ?? []));
    for (const candidate of store ? [store] : stores) {
      for (const [slug, paths] of candidate.members) if (paths.includes(key)) slugs.push(slug);
    }
    for (const slug of slugs) {
      const known = store?.categories.find((c) => c.slug === slug) ?? titleBySlug.get(slug);
      titles.push(known?.title ?? humanize(slug));
    }
    // One title per slug, first spelling wins.
    const bySlug = new Map<string, string>();
    for (const title of titles) if (title && !bySlug.has(slugify(title))) bySlug.set(slugify(title), title);
    product.categories = [...bySlug.values()];
  }

  const collections = new Map<string, SnapshotCollection>();
  const add = (handle: string, title: string, sourceUrl: string, ids: string[]) => {
    if (!handle || !ids.length) return;
    const existing = collections.get(handle);
    if (existing) existing.productSourceIds = [...new Set([...existing.productSourceIds, ...ids])];
    else collections.set(handle, { sourceUrl, handle, title, productSourceIds: [...new Set(ids)] });
  };

  if (options.storeCollections) {
    for (const store of stores) {
      const ids = products.filter((p) => storeFor(stores, pathKey(p.sourceUrl)) === store).map((p) => p.sourceId);
      add(handleFromUrl(store.url), store.title, store.url, ids);
    }
  }

  const categoryTitles = new Map<string, string>();
  for (const product of products) for (const title of product.categories) if (!categoryTitles.has(slugify(title))) categoryTitles.set(slugify(title), title);
  // Store order first (as the merchant arranged the filter), then anything else.
  const ordered = [...new Set([...stores.flatMap((s) => s.categories.map((c) => c.slug)), ...categoryTitles.keys()])].filter((slug) => categoryTitles.has(slug));
  for (const slug of ordered) {
    const title = categoryTitles.get(slug)!;
    const ids = products.filter((p) => p.categories.some((c) => slugify(c) === slug)).map((p) => p.sourceId);
    const store = stores.find((s) => s.categories.some((c) => c.slug === slug)) ?? stores[0];
    const sourceUrl = titleBySlug.get(slug)?.url ?? (store ? `${store.url.split("?")[0]}?category=${encodeURIComponent(title)}` : "");
    add(slug, title, sourceUrl, ids);
  }
  return [...collections.values()];
};
