/**
 * The Reader's output (brief §4): a clean, source-agnostic snapshot of a
 * store. Adapters (Squarespace now, Wix later) produce this; the Designer,
 * Mover and Redirector only ever read this shape.
 */
export interface Money {
  amount: number; // major units, e.g. 29.9
  currency: string;
}

export interface SnapshotImage {
  url: string; // original size
  alt?: string;
}

export interface SnapshotVariant {
  sku?: string;
  /** Option name → value, e.g. { Size: "M", Colour: "Blue" }. Shopify allows ≤ 3 options. */
  options: Record<string, string>;
  price: Money;
  salePrice?: Money;
  onSale: boolean;
  soldOut: boolean;
  /** Only when the source exposes it. */
  stock?: number;
  unlimitedStock?: boolean;
  weightKg?: number;
  imageUrls: string[];
}

export interface SnapshotReview {
  author?: string;
  rating?: number;
  title?: string;
  body: string;
  date?: string;
}

export type ProductKind = "physical" | "service" | "digital" | "gift_card";

export interface SnapshotProduct {
  sourceId: string;
  sourceUrl: string;
  handle: string;
  title: string;
  descriptionHtml: string;
  kind: ProductKind;
  images: SnapshotImage[];
  variants: SnapshotVariant[];
  optionNames: string[];
  categories: string[];
  tags: string[];
  reviews: SnapshotReview[];
  seo: { title?: string; description?: string };
}

export interface SnapshotCollection {
  sourceUrl: string;
  handle: string;
  title: string;
  productSourceIds: string[];
}

export type PageRole = "home" | "shop" | "about" | "page" | "blog_post" | "product";

export interface SnapshotPage {
  role: PageRole;
  sourceUrl: string;
  handle: string;
  title: string;
  seo: { title?: string; description?: string };
  /** Main content as cleaned HTML (scripts and Squarespace chrome removed). */
  bodyHtml: string;
  images: SnapshotImage[];
  /** Blog posts (role "blog_post") only. */
  blogHandle?: string;
  publishedAt?: string;
  author?: string;
  excerpt?: string;
  imageUrl?: string;
  tags?: string[];
}

export interface SnapshotNavLink {
  label: string;
  url: string;
  children?: SnapshotNavLink[];
}

export interface Snapshot {
  version: 1;
  source: "squarespace";
  sourceUrl: string;
  readAt: string;
  mode: "preview" | "full";
  site: {
    title: string;
    squarespaceVersion?: "7.0" | "7.1";
    currency?: string;
    logoUrl?: string;
    faviconUrl?: string;
    socialLinks: string[];
    contact?: { phone?: string; email?: string; address?: string };
  };
  navigation: { header: SnapshotNavLink[]; footer: SnapshotNavLink[] };
  pages: SnapshotPage[];
  products: SnapshotProduct[];
  collections: SnapshotCollection[];
  blogs?: { handle: string; title: string; sourceUrl: string }[];
  /** Every URL found (sitemap + crawl) for the redirect map. */
  urls: string[];
  /** Things we saw but will not move (brief §7), shown before payment. */
  flags: { code: string; detail: string }[];
  stats: { requests: number; durationMs: number; productCollectionUrls: string[]; /** Products listed on the shop (preview reads only a few). */ productsFound?: number };
}
