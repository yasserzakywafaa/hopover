import * as cheerio from "cheerio";

import { SnapshotImage, SnapshotNavLink, SnapshotReview } from "../../snapshot";

export type Root = cheerio.CheerioAPI;

const SOCIAL_HOSTS = /(instagram|facebook|pinterest|tiktok|twitter|x\.com|youtube|linkedin|threads)\./i;

export const load = (html: string): Root => cheerio.load(html);

export const text = (value?: string | null) => (value ?? "").replace(/\s+/g, " ").trim();

export const pageSeo = ($: Root) => ({
  title: text($("title").first().text()) || undefined,
  description:
    $('meta[name="description"]').attr("content")?.trim() ||
    $('meta[property="og:description"]').attr("content")?.trim() ||
    undefined,
});

export const siteTitle = ($: Root): string =>
  text($('meta[property="og:site_name"]').attr("content")) ||
  text($(".site-title, #site-title, .header-title-text").first().text()) ||
  text($("title").first().text()).split(/[—|-]/).pop()!.trim();

export const logoUrl = ($: Root, base: string): string | undefined => {
  const src =
    $(".header-title-logo img, .site-title img, #logoImage img, .logo img, header img").first().attr("src") ??
    $(".header-title-logo img, header img").first().attr("data-src");
  return src ? new URL(src, base).toString() : undefined;
};

export const faviconUrl = ($: Root, base: string): string | undefined => {
  const href = $('link[rel="icon"], link[rel="shortcut icon"]').first().attr("href");
  return href ? new URL(href, base).toString() : undefined;
};

const linkFrom = ($: Root, el: any, base: string): SnapshotNavLink | null => {
  const $el = $(el);
  const label = text($el.text());
  const href = $el.attr("href");
  if (!label || !href || href.startsWith("#") || href.startsWith("javascript:")) return null;
  try {
    return { label, url: new URL(href, base).toString() };
  } catch {
    return null;
  }
};

/** Elements that are a navigation folder (dropdown) in 7.0 and 7.1 templates. */
const FOLDER = [
  ".Header-nav-item--folder",
  ".header-nav-item--folder",
  ".folder",
  ".nav-folder",
  ".folder-collection",
  "li:has(> ul)",
].join(", ");
/** The folder's own title element (link, button or label). */
const FOLDER_TITLE = [
  ".Header-nav-folder-title",
  ".header-nav-folder-title",
  ".folder-toggle-label",
  ".folder-toggle",
  "> a",
  "> button",
  "> label",
  "> span",
].join(", ");

/**
 * One folder: label from its title, children from the links inside it.
 * Folder URL = first child's URL ("" when empty): a Squarespace folder is not
 * a page, its own URL only redirects to the first child.
 */
const folderFrom = ($: Root, folder: any, base: string): SnapshotNavLink | null => {
  const $folder = $(folder);
  const $title = $folder.find(FOLDER_TITLE).first();
  const label = text($folder.find(".header-nav-folder-title-text").first().text()) || text($title.text());
  if (!label) return null;
  const seen = new Set<string>();
  const children = $folder
    .find("a")
    .toArray()
    .filter((el) => el !== $title.get(0))
    .map((el) => {
      const content = text($(el).find(".header-nav-folder-item-content").first().text());
      const link = linkFrom($, el, base);
      return link && content ? { ...link, label: content } : link;
    })
    .filter((link): link is SnapshotNavLink => Boolean(link) && !seen.has(link!.url) && Boolean(seen.add(link!.url)));
  return { label, url: children[0]?.url ?? "", children };
};

/** Nested navigation under one root: top-level links and folders, in document order. */
const navFromRoot = ($: Root, root: any, base: string): SnapshotNavLink[] => {
  const $root = $(root);
  const links: SnapshotNavLink[] = [];
  $root.find(`${FOLDER}, a`).each((_, el) => {
    // Skip anything inside a folder of this root (the folder handles it).
    const insideFolder = $(el).parentsUntil($root).filter(FOLDER).length > 0;
    if (insideFolder) return;
    const link = $(el).is(FOLDER) ? folderFrom($, el, base) : linkFrom($, el, base);
    if (link) links.push(link);
  });
  return links;
};

/** 7.0 mobile overlay: folder buttons point at `.Mobile-overlay-folder[data-controller-folder]`. */
const mobileOverlayNav = ($: Root, base: string): SnapshotNavLink[] => {
  const links: SnapshotNavLink[] = [];
  $(".Mobile-overlay-nav").children().each((_, el) => {
    const $el = $(el);
    const folderId = $el.attr("data-controller-folder-toggle");
    if (!folderId) {
      const link = linkFrom($, el, base);
      if (link) links.push(link);
      return;
    }
    const label = text($el.text());
    const children = $(`.Mobile-overlay-folder[data-controller-folder="${folderId}"] a`)
      .toArray()
      .map((a) => linkFrom($, a, base))
      .filter(Boolean) as SnapshotNavLink[];
    if (label) links.push({ label, url: children[0]?.url ?? "", children });
  });
  return links;
};

/** 7.1 mobile menu: root items with `data-folder-id` open `.header-menu-nav-folder[data-folder="<id>"]`. */
const headerMenuNav = ($: Root, base: string): SnapshotNavLink[] => {
  const links: SnapshotNavLink[] = [];
  $('.header-menu-nav-folder[data-folder="root"] .header-menu-nav-item > a').each((_, el) => {
    const $el = $(el);
    const folderId = $el.attr("data-folder-id");
    if (!folderId) {
      const link = linkFrom($, el, base);
      if (link) links.push(link);
      return;
    }
    const label = text($el.find(".header-menu-nav-item-content").first().text() || $el.text());
    const children = $(`.header-menu-nav-folder[data-folder="${folderId}"] .header-menu-nav-item > a`)
      .toArray()
      .map((a) => linkFrom($, a, base))
      .filter(Boolean) as SnapshotNavLink[];
    if (label) links.push({ label, url: children[0]?.url ?? "", children });
  });
  return links;
};

const dedupeNav = (links: SnapshotNavLink[]): SnapshotNavLink[] => {
  const seen = new Set<string>();
  return links.filter((link) => {
    const key = `${link.label.toLowerCase()}|${link.url}|${link.children?.length ?? 0}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

/**
 * Header navigation, nested: folders become `{ label, url, children }`.
 * Tried in order: 7.1 desktop (.header-nav-list), 7.0 (.Header-nav),
 * older 7.0 templates (#mainNavigation, .main-nav, header nav), then the
 * mobile menus (7.0 .Mobile-overlay-nav, 7.1 .header-menu-nav-folder).
 */
export const headerNav = ($: Root, base: string): SnapshotNavLink[] => {
  const attempts: (() => SnapshotNavLink[])[] = [
    () => $(".header-display-desktop .header-nav-list").toArray().flatMap((root) => navFromRoot($, root, base)),
    () => $(".Header-nav").toArray().flatMap((root) => navFromRoot($, root, base)),
    () => $("#mainNavigation, .main-nav, #topNav, header nav").first().toArray().flatMap((root) => navFromRoot($, root, base)),
    () => mobileOverlayNav($, base),
    () => headerMenuNav($, base),
  ];
  for (const attempt of attempts) {
    const links = dedupeNav(attempt());
    if (links.length) return links.slice(0, 30);
  }
  return [];
};

const isContactHref = (href: string) => /^(tel|mailto|sms):/i.test(href.trim());

/** Footer links, flat, without social, tel:, mailto: or duplicate links. */
export const footerNav = ($: Root, base: string): SnapshotNavLink[] => {
  const seen = new Set<string>();
  return ($("footer a, #footer a, .Footer a").toArray().filter((el) => !isContactHref($(el).attr("href") ?? "")).map((el) => linkFrom($, el, base)).filter(Boolean) as SnapshotNavLink[])
    .filter((link) => !SOCIAL_HOSTS.test(link.url) && !seen.has(link.url) && Boolean(seen.add(link.url)))
    .slice(0, 30);
};

/** Flattens a nested navigation (folders and their children). */
export const flattenNav = (links: SnapshotNavLink[]): SnapshotNavLink[] =>
  links.flatMap((link) => [link, ...flattenNav(link.children ?? [])]);

/**
 * Public business contact: footer/header tel: and mailto: links, the
 * Organization / LocalBusiness JSON-LD, and the business info Squarespace
 * keeps in its page context (website.location, contactPhoneNumber).
 */
export const contactInfo = ($: Root, pageHtml: string): { phone?: string; email?: string; address?: string } | undefined => {
  const hrefs = $("footer a[href], #footer a[href], .Footer a[href], header a[href]")
    .toArray()
    .map((el) => ($(el).attr("href") ?? "").trim());
  const decode = (value: string) => {
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  };
  let phone = hrefs.find((h) => /^tel:/i.test(h))?.replace(/^tel:/i, "");
  let email = hrefs.find((h) => /^mailto:/i.test(h))?.replace(/^mailto:/i, "").split("?")[0];
  let address: string | undefined;

  for (const node of jsonLd($)) {
    if (!["Organization", "LocalBusiness", "Store"].some((type) => isType(node, type))) continue;
    phone ||= text(node.telephone) || undefined;
    email ||= text(node.email) || ([] as string[]).concat(node.sameAs ?? []).find((s) => /^mailto:/i.test(s))?.replace(/^mailto:/i, "");
    if (!address && node.address) {
      address =
        typeof node.address === "string"
          ? node.address.split(/\n+/).map((line: string) => text(line)).filter(Boolean).join(", ")
          : [node.address.streetAddress, node.address.addressLocality, node.address.postalCode, node.address.addressRegion, node.address.addressCountry]
              .map((v) => text(typeof v === "string" ? v : v?.name))
              .filter(Boolean)
              .join(", ");
    }
  }

  const context = squarespaceContext(pageHtml);
  const location = context?.website?.location;
  if (!address && location?.addressLine1) {
    address = [location.addressLine1, location.addressLine2, location.addressCountry].map((v: any) => text(v)).filter(Boolean).join(", ");
  }
  phone ||= text(context?.websiteSettings?.contactPhoneNumber) || undefined;
  email ||= text(context?.website?.contactEmail ?? context?.websiteSettings?.contactEmail) || undefined;

  const contact = {
    phone: phone ? text(decode(phone)) : undefined,
    email: email ? text(decode(email)) : undefined,
    address: address?.replace(/,\s*,/g, ",").replace(/,$/, "") || undefined,
  };
  return contact.phone || contact.email || contact.address ? contact : undefined;
};

export const socialLinks = ($: Root): string[] =>
  [...new Set($("a[href]").toArray().map((el) => $(el).attr("href") ?? ""))].filter((href) =>
    SOCIAL_HOSTS.test(href),
  );

/** Main content area without Squarespace chrome, scripts or forms. */
export const mainContentHtml = ($: Root): string => {
  const candidates = ["#sections", "main", "#page", ".main-content", "#content", "article", "body"];
  const selector = candidates.find((s) => $(s).length) ?? "body";
  const $main = $(selector).first().clone();
  $main.find("script, style, noscript, iframe, form, header, footer, .sqs-announcement-bar, .header-announcement-bar-wrapper").remove();
  return ($main.html() ?? "").replace(/\s{2,}/g, " ").trim();
};

/** Images in the main content with alt text. Squarespace lazy-loads with data-src / data-image. */
export const contentImages = ($: Root, base: string): SnapshotImage[] => {
  const seen = new Set<string>();
  const images: SnapshotImage[] = [];
  $("main img, #sections img, #page img, article img").each((_, el) => {
    const $img = $(el);
    const src = $img.attr("data-src") ?? $img.attr("data-image") ?? $img.attr("src");
    if (!src || src.startsWith("data:")) return;
    const url = originalImageUrl(new URL(src, base).toString());
    if (seen.has(url)) return;
    seen.add(url);
    images.push({ url, alt: realAlt($img.attr("alt")) });
  });
  return images.slice(0, 60);
};

/** Squarespace often stores the upload filename as alt text: that is not real alt text. */
export const realAlt = (alt?: string | null): string | undefined => {
  const value = text(alt);
  if (!value || /\.(jpe?g|png|webp|gif|heic|tiff?)(\s*\(copy\))*$/i.test(value) || /^(img|dsc|image)[_-]?\d+/i.test(value)) return undefined;
  return value;
};

/** Squarespace CDN: dropping `format` returns the original upload (largest size). */
export const originalImageUrl = (url: string): string => {
  try {
    const parsed = new URL(url);
    if (/squarespace-cdn\.com|static1\.squarespace\.com/.test(parsed.host)) {
      parsed.searchParams.delete("format");
      return parsed.toString();
    }
    return url;
  } catch {
    return url;
  }
};

/** All JSON-LD blocks, flattened (handles @graph). */
export const jsonLd = ($: Root): Record<string, any>[] => {
  const out: Record<string, any>[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const parsed = JSON.parse($(el).contents().text());
      const items = Array.isArray(parsed) ? parsed : parsed["@graph"] ?? [parsed];
      out.push(...items.filter((item: unknown) => item && typeof item === "object"));
    } catch {
      // Ignore broken JSON-LD.
    }
  });
  return out;
};

const isType = (node: Record<string, any>, type: string) =>
  ([] as string[]).concat(node["@type"] ?? []).includes(type);

/**
 * Reviews present in the raw HTML: JSON-LD Review nodes and schema.org
 * microdata. Widgets that render only in the browser are picked up by the
 * Designer's rendered pass instead.
 */
export const reviews = ($: Root): SnapshotReview[] => {
  const found: SnapshotReview[] = [];
  for (const node of jsonLd($)) {
    const list = isType(node, "Review") ? [node] : ([] as Record<string, any>[]).concat(node.review ?? []);
    for (const review of list) {
      const body = text(review.reviewBody ?? review.description);
      if (!body) continue;
      found.push({
        body,
        author: text(typeof review.author === "string" ? review.author : review.author?.name) || undefined,
        rating: Number(review.reviewRating?.ratingValue) || undefined,
        title: text(review.name) || undefined,
        date: review.datePublished,
      });
    }
  }
  $('[itemprop="review"]').each((_, el) => {
    const $review = $(el);
    const body = text($review.find('[itemprop="reviewBody"], [itemprop="description"]').first().text());
    if (!body) return;
    found.push({
      body,
      author: text($review.find('[itemprop="author"]').first().text()) || undefined,
      rating: Number($review.find('[itemprop="ratingValue"]').attr("content") ?? $review.find('[itemprop="ratingValue"]').text()) || undefined,
    });
  });
  const unique = new Map(found.map((review) => [`${review.author}|${review.body}`, review]));
  return [...unique.values()].slice(0, 200);
};

/** Squarespace's per-page JSON-LD Product, used when ?format=json is unavailable. */
export const jsonLdProduct = ($: Root) => jsonLd($).find((node) => isType(node, "Product"));

/** Product gallery images (7.0 ProductItem-gallery, 7.1 product-gallery), in display order. */
export const productGalleryImages = ($: Root, base: string): SnapshotImage[] => {
  const seen = new Set<string>();
  const images: SnapshotImage[] = [];
  $(".ProductItem-gallery-slides img, .product-gallery-slides img, .ProductItem-gallery img, .product-gallery img, [data-product-gallery] img").each((_, el) => {
    const $img = $(el);
    const src = $img.attr("data-src") ?? $img.attr("data-image") ?? $img.attr("src");
    if (!src || src.startsWith("data:")) return;
    const url = originalImageUrl(new URL(src, base).toString());
    if (seen.has(url)) return;
    seen.add(url);
    images.push({ url, alt: realAlt($img.attr("alt")) });
  });
  return images;
};

/** `data-variants` JSON on .product-variants (both 7.0 and 7.1). */
export const productVariantsData = ($: Root): Record<string, any>[] => {
  const raw = $("[data-variants]").first().attr("data-variants");
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

/** Product links on a store listing page (7.0 ProductList, 7.1 product-list). */
export const productListLinks = ($: Root, base: string, segment: string): string[] => {
  const links = new Set<string>();
  const selectors = [".ProductList-item a", ".product-list-item a", ".grid-item a", "a.ProductList-item-link", "a.product-list-item-link"];
  for (const selector of selectors) {
    $(selector).each((_, el) => {
      const href = $(el).attr("href");
      if (href) links.add(new URL(href, base).toString().split("?")[0]);
    });
  }
  if (!links.size) {
    // Generic: /segment/p/slug (7.1) or /segment/slug (7.0).
    $(`a[href^="/${segment}/"]`).each((_, el) => {
      const href = ($(el).attr("href") ?? "").split("?")[0];
      if (new RegExp(`^/${segment}/(p/)?[^/]+/?$`).test(href)) links.add(new URL(href, base).toString());
    });
  }
  return [...links].filter((url) => !/[?#]/.test(url));
};

/** True when the page is a Squarespace store listing. */
export const isProductListPage = ($: Root): boolean =>
  $(".ProductList, .product-list, .products-flex-container, [data-controller='ProductListImageLoader']").length > 0;

/**
 * `Static.SQUARESPACE_CONTEXT`, inlined in every page's HTML. On product
 * pages it carries `product.variants` (SKU, price, sale price, stock, weight)
 * and on every page `websiteSettings` and the design tweaks (`tweakJSON`).
 */
export const squarespaceContext = (pageHtml: string): Record<string, any> | null => {
  const match = pageHtml.match(/Static\.SQUARESPACE_CONTEXT\s*=\s*(\{[\s\S]*?\});\s*<\/script>/);
  if (!match) return null;
  try {
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
};

/**
 * What kind of Squarespace page this is, from the `collection-type-*` body
 * class (7.0 and 7.1): "page", "index", "products", "blog", "events",
 * "gallery", "album", ... 7.1 adds the layout ("blog-basic-grid",
 * "events-stacked"), which is folded into the base type. `item` is true on
 * a single item (product, post, event) rather than the list.
 */
export const pageKind = ($: Root): { type?: string; item: boolean } => {
  const classes = ($("body").attr("class") ?? "").split(/\s+/);
  const raw = classes.find((c) => c.startsWith("collection-type-"))?.slice("collection-type-".length);
  const base = raw?.match(/^(products|blog|events|page|index|gallery|album|course|portfolio|member)/)?.[1] ?? raw;
  const item = classes.includes("view-item") || ($("body").attr("id") ?? "").startsWith("item-");
  return { type: base || undefined, item };
};

/**
 * Block types on the page: 7.0/7.1 `data-sqsp-block`, `website.components.*`
 * definitions and legacy `sqs-block-*` classes, lower-cased
 * (e.g. "form", "newsletter", "code", "embed", "donation", "acuity").
 */
export const blockTypes = ($: Root): Set<string> => {
  const types = new Set<string>();
  $("[data-sqsp-block]").each((_, el) => {
    types.add(($(el).attr("data-sqsp-block") ?? "").toLowerCase());
  });
  $("[data-definition-name]").each((_, el) => {
    const name = ($(el).attr("data-definition-name") ?? "").replace(/^website\.components\./, "");
    types.add(name.toLowerCase());
  });
  $(".sqs-block").each((_, el) => {
    for (const cls of ($(el).attr("class") ?? "").split(/\s+/)) {
      const match = cls.match(/^sqs-block-([a-z]+)$/);
      if (match && !["content", "button"].includes(match[1])) types.add(match[1]);
    }
  });
  types.delete("");
  return types;
};

/** Code the merchant injected in the page header (Settings → Code injection): what follows "End of Squarespace Headers". */
export const headerInjection = (pageHtml: string): string => {
  const match = pageHtml.match(/<!--\s*End of Squarespace Headers\s*-->([\s\S]*?)<\/head>/i);
  return (match?.[1] ?? "").replace(/<!--[\s\S]*?-->/g, "").trim();
};

/** Same slug Squarespace uses for `category-*` / `tag-*` classes and Shopify handles. */
export const slugify = (value: string): string =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Normalised path for matching URLs: lower-case, decoded, no trailing slash, no query. */
export const pathKey = (url: string): string => {
  try {
    const path = new URL(url).pathname;
    let decoded = path;
    try {
      decoded = decodeURIComponent(path);
    } catch {
      // keep encoded
    }
    return decoded.replace(/\/+$/, "").toLowerCase() || "/";
  } catch {
    return url;
  }
};

export interface ShopCategory {
  title: string;
  /** Category listing URL: 7.0 "/shop?category=Mugs", 7.1 "/shop/mugs". */
  url: string;
  slug: string;
}

const ALL_LABEL = /^(all|all products|shop all|alle|tout|tous|todo|todos|tutti)$/i;

/**
 * Product categories offered on a store listing page: 7.0 filter links
 * (`?category=`), 7.1 nested category links (`/shop/<category>`). The
 * "All" entry is skipped.
 */
export const shopCategories = ($: Root, listingUrl: string): ShopCategory[] => {
  const listing = new URL(listingUrl);
  const root = listing.pathname.replace(/\/$/, "");
  const found = new Map<string, ShopCategory>();
  const add = (title: string, url: URL) => {
    const clean = text(title);
    if (!clean || ALL_LABEL.test(clean)) return;
    const slug = slugify(clean);
    if (slug && !found.has(slug)) found.set(slug, { title: clean, url: url.toString(), slug });
  };
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href") ?? "";
    let url: URL;
    try {
      url = new URL(href, listingUrl);
    } catch {
      return;
    }
    if (url.host !== listing.host) return;
    const category = url.searchParams.get("category");
    if (category) {
      if (url.pathname.replace(/\/$/, "") === root) add(category, url);
      return;
    }
    const $el = $(el);
    const isCategoryLink =
      $el.is(".product-list-category-link, .category-link") ||
      $el.closest(".nested-category-tree-wrapper, .product-list-filter, .product-list-nav, .ProductList-filter").length > 0;
    if (!isCategoryLink) return;
    const rest = url.pathname.replace(/\/$/, "").slice(root.length);
    // 7.1: /<store>/<category>[/<sub>] (not /<store>/p/<product>, not "all").
    if (url.pathname.startsWith(root + "/") && rest && !rest.startsWith("/p/") && rest !== "/all") add($el.text(), url);
  });
  return [...found.values()];
};

/** Squarespace `hentry` classes on an item: "category-mugs" → ["mugs"]. */
const hentrySlugs = (classAttr: string | undefined, prefix: "category" | "tag"): string[] =>
  (classAttr ?? "")
    .split(/\s+/)
    .filter((c) => c.startsWith(`${prefix}-`))
    .map((c) => c.slice(prefix.length + 1))
    .filter(Boolean);

/** Tag slugs from a post's `hentry` classes ("tag-summer" → "summer"). */
export const hentryTags = ($: Root): string[] => hentrySlugs($("article.hentry, .hentry").first().attr("class"), "tag");

const dataCategories = (value: string | undefined): string[] => {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.map((v) => text(String(v))).filter(Boolean);
  } catch {
    // comma separated
  }
  return value.split(",").map((v) => text(v)).filter(Boolean);
};

/**
 * 7.0 store listings tag each item with `category-<slug>` classes (and some
 * templates with `data-categories`): product URL path → category slugs.
 * Empty on 7.1, where categories are separate listing pages.
 */
export const listingItemCategories = ($: Root, listingUrl: string): Map<string, string[]> => {
  const map = new Map<string, string[]>();
  $(".ProductList-item, .product-list-item, .hentry[data-item-id], [data-categories]").each((_, el) => {
    const $item = $(el);
    const href = $item.is("a[href]") ? $item.attr("href") : $item.find("a[href]").first().attr("href");
    if (!href) return;
    const slugs = [...hentrySlugs($item.attr("class"), "category"), ...dataCategories($item.attr("data-categories")).map(slugify)];
    if (!slugs.length) return;
    const key = pathKey(new URL(href, listingUrl).toString());
    map.set(key, [...new Set([...(map.get(key) ?? []), ...slugs])]);
  });
  return map;
};

/**
 * Categories on a product page: 7.0 `.ProductItem.hentry category-*`
 * classes (slugs), `data-categories` and breadcrumb links to a
 * `?category=` listing (titles).
 */
export const productPageCategories = ($: Root, pageUrl: string): { slugs: string[]; titles: string[] } => {
  const slugs = hentrySlugs($(".ProductItem.hentry, .ProductItem, article.hentry").first().attr("class"), "category");
  const titles = dataCategories($(".ProductItem [data-categories], .product-detail [data-categories]").first().attr("data-categories"));
  $(".ProductItem-nav-breadcrumb a[href], .product-detail .breadcrumbs a[href], .product-breadcrumbs a[href], nav.breadcrumbs a[href]").each((_, el) => {
    try {
      const category = new URL($(el).attr("href") ?? "", pageUrl).searchParams.get("category");
      if (category) titles.push(text(category));
    } catch {
      // ignore broken links
    }
  });
  return { slugs: [...new Set(slugs)], titles: [...new Set(titles)] };
};
