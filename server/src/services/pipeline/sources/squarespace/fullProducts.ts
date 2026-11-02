import { Snapshot, SnapshotCollection, SnapshotImage, SnapshotProduct } from "../../snapshot";
import { pathKey, slugify } from "./html";

import type { FullProductsSource } from "./commerceApi";

const textLength = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().length;

/** Same image whatever the CDN query or host: the last path segment, lower-cased. */
const imageKey = (url: string) => {
  try {
    const path = new URL(url).pathname;
    return decodeURIComponent(path.split("/").filter(Boolean).pop() ?? path).toLowerCase();
  } catch {
    return url.toLowerCase();
  }
};

const absolute = (url: string, base: string) => {
  try {
    return new URL(url, base).toString();
  } catch {
    return url;
  }
};

/** The full source's product, completed with what only the public read has. */
const mergeOne = (full: SnapshotProduct, pub: SnapshotProduct): SnapshotProduct => {
  const altByKey = new Map<string, string>();
  for (const image of pub.images) if (image.alt) altByKey.set(imageKey(image.url), image.alt);
  const images: SnapshotImage[] = full.images.length
    ? full.images.map((image) => (image.alt ? image : { ...image, alt: altByKey.get(imageKey(image.url)) }))
    : pub.images;

  const pubVariantImages = new Map(pub.variants.filter((v) => v.sku && v.imageUrls.length).map((v) => [v.sku!, v.imageUrls]));
  const variants = full.variants.map((variant) =>
    !variant.imageUrls.length && variant.sku && pubVariantImages.has(variant.sku) ? { ...variant, imageUrls: pubVariantImages.get(variant.sku)! } : variant,
  );

  // Public titles first: they are the real category names (the CSV only has slugs).
  const categories = new Map<string, string>();
  for (const title of [...pub.categories, ...full.categories]) if (title && !categories.has(slugify(title))) categories.set(slugify(title), title);

  return {
    ...full,
    sourceUrl: pub.sourceUrl || full.sourceUrl,
    descriptionHtml: textLength(pub.descriptionHtml) > textLength(full.descriptionHtml) ? pub.descriptionHtml : full.descriptionHtml,
    images,
    variants,
    categories: [...categories.values()],
    tags: full.tags.length ? full.tags : pub.tags,
    reviews: full.reviews.length ? full.reviews : pub.reviews,
    seo: { title: full.seo.title || pub.seo.title, description: full.seo.description || pub.seo.description },
  };
};

/**
 * Paid full move: replaces `snapshot.products` with the full source's list
 * (Commerce API or product CSV: hidden products included, exact stock) and
 * returns the new snapshot (the input is not modified).
 *
 * A full product matched to a public one (same handle, or same URL path)
 * keeps the public read's reviews, image alt text, variant images (by SKU),
 * category titles, and its description / SEO / tags when the full source
 * has none or a shorter description. Public products the full source does
 * not list (the CSV export has no download or gift-card products) are kept.
 * Collections: the public read's first (product ids remapped to the merged
 * products), then the source's, deduplicated by handle.
 * `stats.productsFound` becomes the merged product count.
 */
export const mergeFullProducts = (snapshot: Snapshot, source: FullProductsSource): Snapshot => {
  const base = snapshot.sourceUrl;
  const byHandle = new Map<string, SnapshotProduct>();
  const byPath = new Map<string, SnapshotProduct>();
  for (const product of snapshot.products) {
    if (!byHandle.has(product.handle)) byHandle.set(product.handle, product);
    const key = pathKey(absolute(product.sourceUrl, base));
    if (!byPath.has(key)) byPath.set(key, product);
  }

  const idMap = new Map<string, string>();
  const used = new Set<SnapshotProduct>();
  const products: SnapshotProduct[] = [];
  const seen = new Set<string>();
  for (const raw of source.products) {
    if (seen.has(raw.sourceId)) continue;
    seen.add(raw.sourceId);
    const full = { ...raw, sourceUrl: absolute(raw.sourceUrl, base) };
    const pub = byPath.get(pathKey(full.sourceUrl)) ?? byHandle.get(full.handle);
    if (pub && !used.has(pub)) {
      used.add(pub);
      idMap.set(pub.sourceId, full.sourceId);
      products.push(mergeOne(full, pub));
    } else products.push(full);
  }
  for (const pub of snapshot.products) {
    if (used.has(pub) || seen.has(pub.sourceId)) continue;
    idMap.set(pub.sourceId, pub.sourceId);
    products.push(pub);
  }

  const present = new Set(products.map((p) => p.sourceId));
  const collections = new Map<string, SnapshotCollection>();
  const add = (collection: SnapshotCollection, ids: string[]) => {
    const productSourceIds = ids.filter((id) => present.has(id));
    const existing = collections.get(collection.handle);
    if (existing) existing.productSourceIds = [...new Set([...existing.productSourceIds, ...productSourceIds])];
    else collections.set(collection.handle, { ...collection, sourceUrl: absolute(collection.sourceUrl, base), productSourceIds: [...new Set(productSourceIds)] });
  };
  for (const collection of snapshot.collections) add(collection, collection.productSourceIds.map((id) => idMap.get(id) ?? id));
  for (const collection of source.collections) add(collection, collection.productSourceIds);

  return {
    ...snapshot,
    products,
    collections: [...collections.values()].filter((c) => c.productSourceIds.length),
    stats: { ...snapshot.stats, productsFound: products.length },
  };
};
