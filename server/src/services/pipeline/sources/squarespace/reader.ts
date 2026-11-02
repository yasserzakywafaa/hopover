import * as html from "./html";

import { Snapshot, SnapshotCollection, SnapshotPage, SnapshotProduct } from "../../snapshot";
import { firstSegment, readSitemap } from "./sitemap";
import { handleFromUrl, productFromHtml, productFromJsonItem } from "./products";

import { ReadSession } from "./fetcher";
import { detectSquarespaceFromHtml } from "./detect";

const ABOUT_PATTERN = /(^|\/)(about|about-us|our-story|story|info|ueber-uns|uber-uns|a-propos|qui-sommes-nous|chi-siamo)(\/|$)/i;
const PREVIEW_PRODUCTS = 3;
const MAX_COLLECTION_CANDIDATES = 12;
const MAX_PRODUCTS_FULL = 1000;

export interface ReadOptions {
  mode: "preview" | "full";
  /** Called between phases so the merchant sees what is happening. */
  onProgress?: (done: number, total: number, label: string) => void | Promise<void>;
}

/** Reader phases, in order (shown as "2 of 5"). */
const PHASES = ["home", "sitemap", "shop", "products", "pages"] as const;

const slug = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "collection";

const pageFrom = (role: SnapshotPage["role"], url: string, pageHtml: string): SnapshotPage => {
  const $ = html.load(pageHtml);
  const seo = html.pageSeo($);
  return {
    role,
    sourceUrl: url,
    handle: role === "home" ? "home" : handleFromUrl(url),
    title: html.text($("h1").first().text()) || seo.title || role,
    seo,
    bodyHtml: html.mainContentHtml($),
    images: html.contentImages($, url),
  };
};

interface ProductCollection {
  url: string;
  title: string;
  items: Record<string, any>[];
  nextPageUrl?: string;
}

/** Finds store collections via `?format=json` (typeName "products"), checking likely segments first. */
const findProductCollections = async (
  session: ReadSession,
  candidates: string[],
  wanted: number,
): Promise<ProductCollection[]> => {
  const found: ProductCollection[] = [];
  for (const segment of candidates.slice(0, MAX_COLLECTION_CANDIDATES)) {
    const data = await session.json(`/${segment}`);
    if (data?.collection?.typeName === "products") {
      found.push({
        url: session.absolute(data.collection.fullUrl ?? `/${segment}`),
        title: html.text(data.collection.title) || segment,
        items: data.items ?? [],
        nextPageUrl: data.pagination?.nextPage ? data.pagination.nextPageUrl : undefined,
      });
      if (found.length >= wanted) break;
    }
  }
  return found;
};

/** HTML shop discovery: the first candidate segment whose page is a store listing. */
const discoverShopFromHtml = async (
  session: ReadSession,
  candidates: string[],
  sitemapUrls: string[],
): Promise<{ url: string; productUrls: string[] } | null> => {
  for (const segment of candidates.slice(0, MAX_COLLECTION_CANDIDATES)) {
    // Cheap pre-check from the sitemap: a store segment has product-like children.
    const children = sitemapUrls.filter((url) => firstSegment(url) === segment && new URL(url).pathname.split("/").filter(Boolean).length >= 2);
    if (!children.length && !["shop", "store"].includes(segment)) continue;

    const page = await session.get(`/${segment}`);
    if (!page) continue;
    const $ = html.load(page.body);
    const finalSegment = firstSegment(page.url) || segment;
    const links = html.productListLinks($, page.url, finalSegment);
    if (html.isProductListPage($) || (links.length >= 2 && links.some((link) => /\/p\/[^/]+\/?$/.test(link)))) {
      // Listing pages paginate; the sitemap has every product URL under the segment.
      const fromSitemap = sitemapUrls.filter(
        (url) => firstSegment(url) === finalSegment && new URL(url).pathname.split("/").filter(Boolean).length >= 2,
      );
      return { url: page.url, productUrls: [...new Set([...links, ...fromSitemap])] };
    }
  }
  return null;
};

export const readSquarespace = async (sourceUrl: string, options: ReadOptions): Promise<Snapshot> => {
  const started = Date.now();
  const origin = new URL(sourceUrl).origin;
  const session = new ReadSession(origin);
  const flags: Snapshot["flags"] = [];
  const phase = async (name: (typeof PHASES)[number], detail?: string) =>
    options.onProgress?.(PHASES.indexOf(name), PHASES.length, detail ? `${name}:${detail}` : name);
  let productsFound = 0;

  // 1. Home page
  await phase("home");
  const homeResponse = await session.get("/");
  if (!homeResponse) throw new Error("Home page could not be read");
  const $home = html.load(homeResponse.body);
  const detection = detectSquarespaceFromHtml(homeResponse.body);
  const header = html.headerNav($home, origin);

  // 2. Sitemap (every URL, for the redirect map)
  await phase("sitemap");
  const sitemapUrls = (await readSitemap(session)).filter((url) => session.isInternal(url));

  // 3. Store collections: nav segments first, then the most frequent sitemap segments.
  const frequency = new Map<string, number>();
  for (const url of sitemapUrls) {
    const segment = firstSegment(url);
    if (segment) frequency.set(segment, (frequency.get(segment) ?? 0) + 1);
  }
  // 7.1 product URLs look like /<store>/p/<slug>: those segments go first.
  const withProductPattern = [...new Set(sitemapUrls.filter((url) => /^\/[^/]+\/p\/[^/]+/.test(new URL(url).pathname)).map(firstSegment))];
  const candidates = [
    ...new Set([
      ...withProductPattern,
      ...header.flatMap((link) => [link, ...(link.children ?? [])]).filter((l) => session.isInternal(l.url)).map((l) => firstSegment(l.url)),
      ...[...frequency.entries()].sort((a, b) => b[1] - a[1]).map(([segment]) => segment),
      "shop",
      "store",
    ]),
  ].filter(Boolean);

  await phase("shop");
  const collections = await findProductCollections(session, candidates, options.mode === "preview" ? 1 : 10);

  // 4. Products
  let products: SnapshotProduct[] = [];
  let shopUrl: string | undefined = collections[0]?.url;

  await phase("products");
  if (collections.length) {
    const items: Record<string, any>[] = [];
    for (const collection of collections) {
      items.push(...collection.items);
      let next = options.mode === "full" ? collection.nextPageUrl : undefined;
      while (next && items.length < MAX_PRODUCTS_FULL) {
        const page = await session.json(next);
        items.push(...(page?.items ?? []));
        next = page?.pagination?.nextPage ? page.pagination.nextPageUrl : undefined;
      }
    }
    const unique = [...new Map(items.map((item) => [item.id ?? item.fullUrl, item])).values()];
    productsFound = unique.length;
    products = unique.map((item) => productFromJsonItem(item, origin));
  } else {
    const shop = await discoverShopFromHtml(session, candidates, sitemapUrls);
    if (shop) {
      shopUrl = shop.url;
      productsFound = shop.productUrls.length;
      // Preview: read a few extra in case some are gift cards or empty.
      const urls = options.mode === "preview" ? shop.productUrls.slice(0, PREVIEW_PRODUCTS + 3) : shop.productUrls.slice(0, MAX_PRODUCTS_FULL);
      for (const url of urls) {
        const page = await session.get(url);
        const product = page && productFromHtml(page.body, page.url);
        if (product) {
          products.push(product);
          await phase("products", `${products.length}`);
        }
        if (options.mode === "preview" && products.filter((p) => p.images.length).length >= PREVIEW_PRODUCTS) break;
      }
    }
  }
  if (session.jsonBlockedByRobots) {
    flags.push({ code: "json_blocked_by_robots", detail: "robots.txt disallows ?format=json; read from HTML only." });
  }

  // Preview: three products, preferring physical ones with images.
  if (options.mode === "preview") {
    products = [...products]
      .sort((a, b) => Number(b.kind === "physical" && b.images.length > 0) - Number(a.kind === "physical" && a.images.length > 0))
      .slice(0, PREVIEW_PRODUCTS);
  }

  // Enrich chosen products from their own page: reviews, alt text, SEO, full description.
  const enrichLimit = collections.length ? (options.mode === "preview" ? PREVIEW_PRODUCTS : products.length) : 0;
  for (const product of products.slice(0, enrichLimit)) {
    const page = await session.get(product.sourceUrl);
    if (!page) continue;
    const fromHtml = productFromHtml(page.body, product.sourceUrl);
    if (!fromHtml) continue;
    product.reviews = fromHtml.reviews;
    product.seo = { title: fromHtml.seo.title ?? product.seo.title, description: product.seo.description ?? fromHtml.seo.description };
    for (const image of product.images) {
      image.alt ??= fromHtml.images.find((img) => img.url === image.url)?.alt;
    }
    if (!product.descriptionHtml && fromHtml.descriptionHtml) product.descriptionHtml = fromHtml.descriptionHtml;
  }

  // 5. Pages: home, shop, about
  await phase("pages");
  const pages: SnapshotPage[] = [pageFrom("home", homeResponse.url, homeResponse.body)];
  if (shopUrl) {
    const shopPage = await session.get(shopUrl);
    if (shopPage) pages.push(pageFrom("shop", shopUrl, shopPage.body));
  }
  const aboutUrl =
    header.flatMap((l) => [l, ...(l.children ?? [])]).find((l) => session.isInternal(l.url) && ABOUT_PATTERN.test(new URL(l.url).pathname))?.url ??
    sitemapUrls.find((url) => ABOUT_PATTERN.test(new URL(url).pathname));
  if (aboutUrl) {
    const aboutPage = await session.get(aboutUrl);
    if (aboutPage) pages.push(pageFrom("about", aboutUrl, aboutPage.body));
  } else {
    flags.push({ code: "no_about_page", detail: "No about page found in the navigation or sitemap." });
  }

  // 6. Collections from categories (plus the store collections themselves)
  const snapshotCollections: SnapshotCollection[] = collections.map((collection) => ({
    sourceUrl: collection.url,
    handle: handleFromUrl(collection.url),
    title: collection.title,
    productSourceIds: products.filter((p) => collection.items.some((i) => String(i.id) === p.sourceId)).map((p) => p.sourceId),
  }));
  const categories = new Map<string, string[]>();
  for (const product of products) {
    for (const category of product.categories) categories.set(category, [...(categories.get(category) ?? []), product.sourceId]);
  }
  for (const [title, ids] of categories) {
    snapshotCollections.push({
      sourceUrl: shopUrl ? `${shopUrl}?category=${encodeURIComponent(title)}` : origin,
      handle: slug(title),
      title,
      productSourceIds: ids,
    });
  }

  // 7. Out-of-scope flags (brief §7), shown before payment
  const kinds = products.map((p) => p.kind);
  if (kinds.includes("digital")) flags.push({ code: "digital_products", detail: "Digital download products are not moved." });
  if (kinds.includes("gift_card")) flags.push({ code: "gift_cards", detail: "Gift cards are not moved." });
  if ($home('link[rel="alternate"][hreflang]').length > 1) flags.push({ code: "multilingual", detail: "Multilingual sites are out of scope." });
  if (/acuityscheduling|squarespacescheduling/i.test(homeResponse.body)) flags.push({ code: "scheduling", detail: "Scheduling/Acuity is not moved." });
  if (sitemapUrls.some((url) => /\/(account|members?|courses?)(\/|$)/.test(new URL(url).pathname)))
    flags.push({ code: "member_areas", detail: "Member areas and courses are not moved." });
  if (products.length >= MAX_PRODUCTS_FULL) flags.push({ code: "over_1000_products", detail: "More than 1,000 products: quote by a person." });
  const thirdPartyScripts = $home("script[src]")
    .toArray()
    .map((el) => $home(el).attr("src") ?? "")
    .filter((src) => src.startsWith("http") && !/squarespace|sqspcdn|typekit|use\.typekit|google-analytics|googletagmanager/.test(src));
  if (thirdPartyScripts.length) flags.push({ code: "custom_code", detail: `Third-party scripts to re-add in Shopify: ${[...new Set(thirdPartyScripts.map((s) => new URL(s).host))].join(", ")}` });

  return {
    version: 1,
    source: "squarespace",
    sourceUrl: origin,
    readAt: new Date().toISOString(),
    mode: options.mode,
    site: {
      title: html.siteTitle($home),
      squarespaceVersion: detection.version,
      currency: products[0]?.variants[0]?.price.currency,
      logoUrl: html.logoUrl($home, origin),
      faviconUrl: html.faviconUrl($home, origin),
      socialLinks: html.socialLinks($home),
    },
    navigation: { header, footer: html.footerNav($home, origin) },
    pages,
    products,
    collections: snapshotCollections,
    urls: [...new Set([origin + "/", ...sitemapUrls, ...products.map((p) => p.sourceUrl)])],
    flags,
    stats: {
      requests: session.requests,
      durationMs: Date.now() - started,
      productCollectionUrls: collections.map((c) => c.url),
      productsFound: Math.max(productsFound, products.length),
    },
  };
};
