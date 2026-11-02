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
  /**
   * True when the product is not for sale on the source site: hidden or
   * unpublished (scheduled products included), or on a disabled store page.
   * Only the paid move's full sources (Commerce API, product CSV) see such
   * products; the public read never sets it. Absent means visible.
   */
  hidden?: boolean;
}

/**
 * A Shopify collection to create. Built from Squarespace product categories
 * (handle = slug of the category title) and, on sites with several store
 * pages, from the store pages themselves (handle = the store page's slug).
 * Empty when the source has no categories: the Mover then creates its own
 * "All products" collection.
 */
export interface SnapshotCollection {
  sourceUrl: string;
  handle: string;
  title: string;
  /** Only products present in `Snapshot.products` (preview reads a sample). */
  productSourceIds: string[];
}

export type PageRole = "home" | "shop" | "about" | "page" | "blog_post" | "product";

/**
 * A page of the source site. The Reader reads the home page, the shop page,
 * every internal page linked from the header/footer navigation (role "page",
 * or "about"; capped at 20 in preview, 100 in full mode) and blog posts
 * (role "blog_post", with the optional blog fields below filled).
 * Store listings, blog listings and events listings are not pages: they
 * become `collections`, `blogs` and `flags`.
 */
export interface SnapshotPage {
  role: PageRole;
  sourceUrl: string;
  handle: string;
  title: string;
  seo: { title?: string; description?: string };
  /** Main content as cleaned HTML (scripts and Squarespace chrome removed). */
  bodyHtml: string;
  images: SnapshotImage[];
  /** blog_post only: handle of the blog it belongs to (see `Snapshot.blogs`), e.g. "blog". */
  blogHandle?: string;
  /** blog_post only: publication date, ISO 8601. */
  publishedAt?: string;
  /** blog_post only: author display name. */
  author?: string;
  /** blog_post only: short plain-text summary. */
  excerpt?: string;
  /** blog_post only: featured image (original size). */
  imageUrl?: string;
  /** blog_post only: tag names as shown on the site. */
  tags?: string[];
}

/**
 * A navigation link. Squarespace folders (dropdowns) are one link with
 * `children`. A folder is not a page on Squarespace (its own URL, e.g.
 * "/shop-1", only redirects to its first child), so a folder's `url` is its
 * first child's URL, or "" when the folder is empty. Children never nest
 * further (Squarespace folders are one level deep).
 */
export interface SnapshotNavLink {
  label: string;
  url: string;
  children?: SnapshotNavLink[];
}

/** A blog collection; its posts are `pages` with role "blog_post" and this `handle` as `blogHandle`. */
export interface SnapshotBlog {
  handle: string;
  title: string;
  sourceUrl: string;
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
    /** Public business contact details (footer tel:/mailto: links, business info). */
    contact?: { phone?: string; email?: string; address?: string };
  };
  /**
   * Header: nested (folders carry `children`). Footer: flat, without social,
   * tel: or mailto: links (those go to `site.socialLinks` / `site.contact`).
   */
  navigation: { header: SnapshotNavLink[]; footer: SnapshotNavLink[] };
  pages: SnapshotPage[];
  products: SnapshotProduct[];
  collections: SnapshotCollection[];
  /** Blog collections found (posts are in `pages`). */
  blogs?: SnapshotBlog[];
  /** Every URL found (sitemap + crawl) for the redirect map. */
  urls: string[];
  /**
   * Things we saw but will not move (brief §7), shown before payment.
   * Codes: json_blocked_by_robots (internal), no_about_page, multilingual,
   * custom_code, code_injection, scheduling, events, member_areas,
   * custom_forms, donations, subscriptions, digital_products, gift_cards,
   * over_1000_products. `detail` is English, with counts and URLs.
   */
  flags: { code: string; detail: string }[];
  stats: {
    requests: number;
    durationMs: number;
    productCollectionUrls: string[];
    /** Products listed on the shop (preview reads only a sample). */
    productsFound?: number;
    /** Internal pages linked from the navigation (preview reads up to 20). */
    navPagesFound?: number;
    /** Blog posts found (preview reads up to 5). */
    blogPostsFound?: number;
  };
}
