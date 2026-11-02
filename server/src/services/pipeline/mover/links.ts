import { Snapshot, SnapshotPage } from "../snapshot";

/**
 * Link mapping: where a source-site URL lives once the store is on Shopify.
 * Pure (no network): built from the snapshot, i.e. from what the Mover moves.
 * Used by menus, redirects and (later) the Designer's button links.
 */

export type LinkKind =
  | "home"
  | "catalog" // /collections/all
  | "collection"
  | "product"
  | "page"
  | "contact" // /pages/contact (Dawn's contact template)
  | "blog"
  | "article"
  | "external" // other host, mailto:, tel:, #anchor… left unchanged
  | "unmapped"; // same host, but nothing we moved lives there → "/"

export interface MappedLink {
  kind: LinkKind;
  /** Shopify path ("/products/mug"), or the URL unchanged for external links, or "/" when unmapped. */
  href: string;
  /** Shopify handle of the target resource (product, collection, page, blog or article). */
  handle?: string;
  /** For articles: the blog's handle. */
  blogHandle?: string;
}

export type LinkMapper = (url: string) => MappedLink;

/** Shopify ids of what was moved, keyed by handle (articles by "<blog>/<article>"). */
export interface MovedIds {
  products: Map<string, string>;
  collections: Map<string, string>;
  pages: Map<string, string>;
  blogs: Map<string, string>;
  articles: Map<string, string>;
}

export const emptyMovedIds = (): MovedIds => ({ products: new Map(), collections: new Map(), pages: new Map(), blogs: new Map(), articles: new Map() });

export const CONTACT_HANDLE = "contact";
export const DEFAULT_BLOG_HANDLE = "blog";

const CONTACT_PATH = /^\/(contact|contact-us|contactus|get-in-touch)(-\d+)?$/;

export const isContactPage = (page: Pick<SnapshotPage, "handle" | "sourceUrl" | "role">) =>
  page.role !== "home" && page.role !== "shop" && (CONTACT_PATH.test(`/${page.handle}`) || CONTACT_PATH.test(normPath(page.sourceUrl) ?? ""));

/** Blog a post belongs to: its own blogHandle, else the first blog, else "blog". */
export const postBlogHandle = (snapshot: Pick<Snapshot, "blogs">, page: Pick<SnapshotPage, "blogHandle">) =>
  page.blogHandle || snapshot.blogs?.[0]?.handle || DEFAULT_BLOG_HANDLE;

const bareHost = (host: string) => host.toLowerCase().replace(/^www\./, "");

/** Lower-cased pathname without trailing slash ("/" for the root); null when not parseable. */
const normPath = (url: string, base?: string): string | null => {
  try {
    const path = new URL(url, base ?? "https://x.invalid").pathname.replace(/\/+$/, "") || "/";
    return decodeURIComponent(path).toLowerCase();
  } catch {
    return null;
  }
};

const lastSegment = (path: string) => path.split("/").filter(Boolean).pop() ?? "";

export const createLinkMapper = (snapshot: Snapshot, options: { onUnmapped?: (url: string) => void } = {}): LinkMapper => {
  const base = snapshot.sourceUrl;
  const sourceHost = bareHost(new URL(base).host);
  const exact = new Map<string, MappedLink>();
  const add = (url: string | undefined, link: MappedLink) => {
    const path = url && normPath(url, base);
    if (path && !exact.has(path)) exact.set(path, link);
  };

  const productHandles = new Set(snapshot.products.map((p) => p.handle));
  const collectionHandles = new Set(snapshot.collections.map((c) => c.handle));
  const blogs = snapshot.blogs ?? [];

  exact.set("/", { kind: "home", href: "/" });
  for (const p of snapshot.products) add(p.sourceUrl, { kind: "product", href: `/products/${p.handle}`, handle: p.handle });
  for (const c of snapshot.collections) add(c.sourceUrl, { kind: "collection", href: `/collections/${c.handle}`, handle: c.handle });
  for (const b of blogs) add(b.sourceUrl, { kind: "blog", href: `/blogs/${b.handle}`, handle: b.handle });
  for (const page of snapshot.pages) {
    if (page.role === "home") add(page.sourceUrl, { kind: "home", href: "/" });
    else if (page.role === "shop") add(page.sourceUrl, { kind: "catalog", href: "/collections/all" });
    else if (page.role === "blog_post") {
      const blogHandle = postBlogHandle(snapshot, page);
      add(page.sourceUrl, { kind: "article", href: `/blogs/${blogHandle}/${page.handle}`, handle: page.handle, blogHandle });
    } else if (page.role === "product") continue; // products come from snapshot.products
    else if (isContactPage(page)) add(page.sourceUrl, { kind: "contact", href: `/pages/${CONTACT_HANDLE}`, handle: CONTACT_HANDLE });
    else add(page.sourceUrl, { kind: "page", href: `/pages/${page.handle}`, handle: page.handle });
  }
  // Product listings we read from (e.g. /shop, /shop-gift-cards) that are not collections show the catalog.
  for (const url of snapshot.stats.productCollectionUrls ?? []) add(url, { kind: "catalog", href: "/collections/all" });

  // Paths under which Squarespace serves products (/shop/p/<slug> in 7.1, /shop/<slug> in 7.0).
  const shopPaths = new Set<string>();
  for (const page of snapshot.pages) if (page.role === "shop") shopPaths.add(normPath(page.sourceUrl, base) ?? "");
  for (const url of snapshot.stats.productCollectionUrls ?? []) shopPaths.add(normPath(url, base) ?? "");
  for (const p of snapshot.products) {
    const path = normPath(p.sourceUrl, base) ?? "";
    shopPaths.add(/\/p\/[^/]+$/.test(path) ? path.replace(/\/p\/[^/]+$/, "") : path.replace(/\/[^/]+$/, ""));
  }
  shopPaths.delete("");
  shopPaths.delete("/");

  const blogPaths = blogs
    .map((b) => ({ handle: b.handle, path: normPath(b.sourceUrl, base) ?? "" }))
    .filter((b) => b.path && b.path !== "/");

  const byPattern = (path: string): MappedLink | undefined => {
    if (CONTACT_PATH.test(path)) return { kind: "contact", href: `/pages/${CONTACT_HANDLE}`, handle: CONTACT_HANDLE };
    for (const { handle, path: blogPath } of blogPaths) {
      if (!path.startsWith(`${blogPath}/`)) continue;
      const rest = path.slice(blogPath.length + 1).split("/");
      if (rest[0] === "tag" || rest[0] === "category") return { kind: "blog", href: `/blogs/${handle}`, handle };
      // /blog/<slug> or /blog/2024/3/11/<slug>
      if (rest.length === 1 || (rest.length === 4 && rest.slice(0, 3).every((s) => /^\d+$/.test(s)))) {
        const slug = rest[rest.length - 1];
        return { kind: "article", href: `/blogs/${handle}/${slug}`, handle: slug, blogHandle: handle };
      }
    }
    for (const shopPath of shopPaths) {
      if (!path.startsWith(`${shopPath}/`)) continue;
      const rest = path.slice(shopPath.length + 1).split("/");
      if ((rest.length === 2 && rest[0] === "p") || (rest.length === 1 && rest[0] !== "p")) {
        const slug = lastSegment(path);
        return { kind: "product", href: `/products/${slug}`, handle: slug };
      }
      if (rest.length === 2 && rest[0] === "category") {
        return collectionHandles.has(rest[1]) ? { kind: "collection", href: `/collections/${rest[1]}`, handle: rest[1] } : { kind: "catalog", href: "/collections/all" };
      }
    }
    // A moved product linked from elsewhere by a path we did not see.
    if (/\/p\/[^/]+$/.test(path) && productHandles.has(lastSegment(path))) return { kind: "product", href: `/products/${lastSegment(path)}`, handle: lastSegment(path) };
    return undefined;
  };

  return (url: string): MappedLink => {
    const raw = (url ?? "").trim();
    if (!raw || raw.startsWith("#") || /^(mailto|tel|sms|javascript):/i.test(raw)) return { kind: "external", href: raw };
    let parsed: URL;
    try {
      parsed = new URL(raw, base);
    } catch {
      return { kind: "external", href: raw };
    }
    if (!/^https?:$/.test(parsed.protocol) || bareHost(parsed.host) !== sourceHost) return { kind: "external", href: raw };
    const path = normPath(parsed.href) ?? "/";
    const found = exact.get(path) ?? byPattern(path);
    if (found) return found;
    options.onUnmapped?.(raw);
    return { kind: "unmapped", href: "/" };
  };
};

/** Convenience: the Shopify href for one source URL. */
export const mapLink = (snapshot: Snapshot, url: string) => createLinkMapper(snapshot)(url).href;
