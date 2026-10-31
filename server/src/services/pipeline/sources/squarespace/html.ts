import * as cheerio from "cheerio";

import { SnapshotImage, SnapshotNavLink, SnapshotReview } from "../../snapshot";

type Root = cheerio.CheerioAPI;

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
  return { label, url: new URL(href, base).toString() };
};

/** Header navigation for 7.1 (.header-nav) and common 7.0 templates (#mainNavigation, nav). */
export const headerNav = ($: Root, base: string): SnapshotNavLink[] => {
  const seen = new Set<string>();
  const links: SnapshotNavLink[] = [];
  const selectors = [
    ".header-display-desktop .header-nav-item > a",
    ".header-nav-item > a",
    "#mainNavigation a",
    ".main-nav a",
    "header nav a",
  ];
  for (const selector of selectors) {
    $(selector).each((_, el) => {
      const link = linkFrom($, el, base);
      if (link && !seen.has(link.url)) {
        seen.add(link.url);
        links.push(link);
      }
    });
    if (links.length) break;
  }
  // 7.1 folders: .header-nav-folder-content holds the children.
  $(".header-display-desktop .header-nav-item--folder").each((_, folder) => {
    const label = text($(folder).find(".header-nav-folder-title").first().text());
    if (!label) return;
    const children = $(folder)
      .find(".header-nav-folder-item a")
      .toArray()
      .map((el) => linkFrom($, el, base))
      .filter(Boolean) as SnapshotNavLink[];
    if (children.length) links.push({ label, url: children[0].url, children });
  });
  return links.slice(0, 30);
};

export const footerNav = ($: Root, base: string): SnapshotNavLink[] =>
  ($("footer a, #footer a, .Footer a").toArray().map((el) => linkFrom($, el, base)).filter(Boolean) as SnapshotNavLink[])
    .filter((link) => !SOCIAL_HOSTS.test(link.url))
    .slice(0, 30);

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
