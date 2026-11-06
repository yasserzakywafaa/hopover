import * as html from "./html";

import { Snapshot, SnapshotBlog, SnapshotPage, SnapshotProduct } from "../../snapshot";
import { StoreListing, applyCategories } from "./categories";
import { blogPostFromHtml, blogPostLinks, isPostUrl } from "./blog";
import { firstSegment, readSitemap } from "./sitemap";
import { handleFromUrl, productFromHtml, productFromJsonItem } from "./products";

import { PoliteResponse } from "../../http/politeFetch";
import { ReadSession } from "./fetcher";
import { detectSquarespaceFromHtml } from "./detect";
import { MAX_PAID_PRODUCTS } from "../../../../models/types";

const ABOUT_PATTERN = /(^|\/)(about|about-us|our-story|story|info|ueber-uns|uber-uns|a-propos|qui-sommes-nous|chi-siamo)(\/|$)|^\/about-[^/]+$/i;
/** Navigation labels that name the about page whatever its URL. */
const ABOUT_LABEL = /^(about|about us|our story|über uns|ueber uns|à propos|a propos|qui sommes-nous|chi siamo|sobre nosotros|over ons|om oss)$/i;
/** Free preview limits (shown to the merchant as PREVIEW_LIMITS): enough to judge, fast and cheap. */
export const PREVIEW_LIMITS = { products: 8, pages: 8, posts: 3 } as const;
const PREVIEW_PRODUCTS = PREVIEW_LIMITS.products;
const MAX_COLLECTION_CANDIDATES = 12;
const MAX_PRODUCTS_FULL = MAX_PAID_PRODUCTS;
/** Internal pages linked from header/footer navigation. */
const MAX_NAV_PAGES = { preview: PREVIEW_LIMITS.pages, full: 100 } as const;
/** Blog posts, all blogs together. */
const MAX_POSTS = { preview: PREVIEW_LIMITS.posts, full: 500 } as const;
/** Category listing pages read to learn which product is in which category (7.1). */
const MAX_CATEGORY_PAGES = { preview: 6, full: 60 } as const;
/** Index pages of large sitemap sections outside the navigation, read once to classify them (events, blog, store). */
const MAX_SECTION_CHECKS = 6;
/** Paths that are never content pages. */
const NOT_A_PAGE = /^\/(cart|checkout|account|search|commerce|api|config|static|s|login|logout)(\/|$)|\.(pdf|jpe?g|png|gif|webp|zip|mp[34]|docx?|xlsx?)$/i;
const SCHEDULING = /acuityscheduling\.com|squarespacescheduling\.com|website\.components\.acuity|sqs-block-acuity|\bas\.me\//i;
const FORM_LIKE_PATH = /(^|[-/])(forms?|survey|questionnaire|application)([-/]|$)/i;
const CONTACT_LIKE = /contact|kontakt|contacto|contatti|newsletter|subscribe|mailing/i;

export interface ReadOptions {
  mode: "preview" | "full";
  /** Called between phases so the merchant sees what is happening. */
  onProgress?: (done: number, total: number, label: string) => void | Promise<void>;
}

/**
 * Reader phases, in order (shown as "2 of 6"). Labels are i18n keys on the
 * web status page: `<phase>` and, with a running count, `<phase>N`
 * ("products:4" → productsN, "pages:3" → pagesN, "blog:2" → blogN).
 */
const PHASES = ["home", "sitemap", "shop", "pages", "products", "blog"] as const;

const pageFrom = (role: SnapshotPage["role"], url: string, $: html.Root): SnapshotPage => {
  const seo = html.pageSeo($);
  return {
    role,
    sourceUrl: url,
    handle: role === "home" ? "home" : handleFromUrl(url),
    title: html.text($("h1").first().text()) || seo.title?.replace(/\s+[—|]\s+[^—|]+$/, "") || role,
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

const depth = (url: string) => new URL(url).pathname.split("/").filter(Boolean).length;

/**
 * Product URLs under a store segment in the sitemap. 7.1 stores put
 * products at /<store>/p/<slug> and categories at /<store>/<category>, so
 * when /p/ URLs exist only those count.
 */
const sitemapProductUrls = (sitemapUrls: string[], segment: string): string[] => {
  const children = sitemapUrls.filter((url) => firstSegment(url) === segment && depth(url) >= 2);
  const withP = children.filter((url) => new URL(url).pathname.startsWith(`/${segment}/p/`));
  return withP.length ? withP : children;
};

/** A store listing page → its products, categories and per-item categories. */
const storeListingFrom = (page: PoliteResponse, $: html.Root, sitemapUrls: string[]): StoreListing => {
  const segment = firstSegment(page.url);
  const categories = html.shopCategories($, page.url);
  const categoryPaths = new Set(categories.map((c) => html.pathKey(c.url)));
  const links = html.productListLinks($, page.url, segment).filter((url) => !categoryPaths.has(html.pathKey(url)));
  const context = html.squarespaceContext(page.body);
  return {
    url: page.url.split("?")[0],
    title: html.text(context?.collection?.title) || html.text($("h1").first().text()) || html.pageSeo($).title || segment,
    productUrls: [...new Set([...links, ...sitemapProductUrls(sitemapUrls, segment)])],
    categories,
    itemSlugs: html.listingItemCategories($, page.url),
    members: new Map(),
  };
};

/** HTML shop discovery: the first candidate segment whose page is a store listing. */
const discoverShopFromHtml = async (
  session: ReadSession,
  candidates: string[],
  sitemapUrls: string[],
  get: (url: string) => Promise<PoliteResponse | null>,
): Promise<StoreListing | null> => {
  for (const segment of candidates.slice(0, MAX_COLLECTION_CANDIDATES)) {
    // Cheap pre-check from the sitemap: a store segment has product-like children.
    const children = sitemapUrls.filter((url) => firstSegment(url) === segment && depth(url) >= 2);
    if (!children.length && !["shop", "store"].includes(segment)) continue;

    const page = await get(`/${segment}`);
    if (!page) continue;
    const $ = html.load(page.body);
    const finalSegment = firstSegment(page.url) || segment;
    const links = html.productListLinks($, page.url, finalSegment);
    if (html.isProductListPage($) || html.pageKind($).type === "products" || (links.length >= 2 && links.some((link) => /\/p\/[^/]+\/?$/.test(link)))) {
      if (html.pageKind($).item) continue; // a product page, not the listing
      return storeListingFrom(page, $, sitemapUrls);
    }
  }
  return null;
};

/** Round-robin over several lists (so a preview sample covers every store). */
const interleave = <T>(lists: T[][]): T[] => {
  const out: T[] = [];
  for (let i = 0; lists.some((list) => i < list.length); i++) for (const list of lists) if (i < list.length) out.push(list[i]);
  return out;
};

const listPaths = (urls: string[], max = 5) => {
  const paths = [...new Set(urls.map((url) => (url.startsWith("http") ? decodeURIComponent(new URL(url).pathname + new URL(url).search) : url)))];
  return paths.slice(0, max).join(", ") + (paths.length > max ? ` and ${paths.length - max} more` : "");
};

export const readSquarespace = async (sourceUrl: string, options: ReadOptions): Promise<Snapshot> => {
  const started = Date.now();
  const origin = new URL(sourceUrl).origin;
  const session = new ReadSession(origin);
  const flags: Snapshot["flags"] = [];
  const phase = async (name: (typeof PHASES)[number], detail?: string) =>
    options.onProgress?.(PHASES.indexOf(name), PHASES.length, detail ? `${name}:${detail}` : name);
  let productsFound = 0;

  // Signals for "things we can't move", gathered from every HTML page read.
  const signals = {
    scheduling: new Set<string>(),
    forms: new Set<string>(),
    donations: new Set<string>(),
    codeBlocks: new Set<string>(),
    events: new Map<string, number>(),
    members: new Set<string>(),
    subscriptions: new Set<string>(),
  };
  const inspect = (url: string, body: string, $: html.Root) => {
    const path = new URL(url).pathname;
    if (SCHEDULING.test(body)) signals.scheduling.add(path);
    const blocks = html.blockTypes($);
    if ((blocks.has("form") || $(".sqs-block-form, .form-block").length) && !CONTACT_LIKE.test(`${path} ${html.pageSeo($).title ?? ""}`)) signals.forms.add(path);
    if ([...blocks].some((b) => b.startsWith("donation"))) signals.donations.add(path);
    if (blocks.has("code") || $(".sqs-block-code, .code-block").length || $(".sqs-block-embed script, .embed-block script, .sqs-block-embed iframe, .embed-block iframe").length) signals.codeBlocks.add(path);
    const kind = html.pageKind($);
    if (kind.type === "member" || kind.type === "course" || /\/account\/login|member-area/i.test(url)) signals.members.add(path);
  };

  /** GET a page that may be disallowed by robots.txt: skip it instead of failing the read. */
  const get = async (url: string): Promise<PoliteResponse | null> => {
    try {
      return await session.get(url);
    } catch (error) {
      if ((error as Error)?.name === "RobotsDisallowedError") return null;
      throw error;
    }
  };

  // 1. Home page
  await phase("home");
  const homeResponse = await session.get("/");
  if (!homeResponse) throw new Error("Home page could not be read");
  const $home = html.load(homeResponse.body);
  const homeLinks = new Set(
    $home("a[href]")
      .toArray()
      .map((a) => { try { return html.pathKey(new URL($home(a).attr("href") ?? "", homeResponse.url).toString()); } catch { return ""; } })
      .filter(Boolean),
  );
  inspect(homeResponse.url, homeResponse.body, $home);
  const detection = detectSquarespaceFromHtml(homeResponse.body);
  const header = html.headerNav($home, origin);
  const footer = html.footerNav($home, origin);
  const navLinks = [...html.flattenNav(header), ...footer];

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
      ...navLinks.filter((l) => l.url && session.isInternal(l.url)).map((l) => firstSegment(l.url)),
      ...[...frequency.entries()].sort((a, b) => b[1] - a[1]).map(([segment]) => segment),
      "shop",
      "store",
    ]),
  ].filter(Boolean);

  await phase("shop");
  const collections = await findProductCollections(session, candidates, options.mode === "preview" ? 1 : 10);
  const primaryStore = collections.length ? null : await discoverShopFromHtml(session, candidates, sitemapUrls, get);
  let shopUrl: string | undefined = collections[0]?.url ?? primaryStore?.url;

  // 4. Pages linked from the header and footer navigation
  await phase("pages");
  const pages: SnapshotPage[] = [pageFrom("home", homeResponse.url, $home)];
  const pagePaths = new Set<string>(["/"]);
  const stores: StoreListing[] = primaryStore ? [primaryStore] : [];
  const blogListings: { url: string; title: string; $: html.Root }[] = [];
  const navPostUrls: string[] = [];
  let about: SnapshotPage | undefined;

  const navTargets = [
    ...new Map(
      navLinks
        .filter((link) => link.url && /^https?:/.test(link.url) && session.isInternal(link.url))
        .map((link) => [html.pathKey(link.url), link] as const)
        .filter(([path]) => path !== "/" && !NOT_A_PAGE.test(path) && !/\/p\/[^/]+$/.test(path)),
    ).values(),
  ];
  const navPagesFound = navTargets.length;
  let navRead = 0;
  for (const link of navTargets.slice(0, MAX_NAV_PAGES[options.mode])) {
    const page = await get(link.url);
    // Squarespace answers 401 on password-protected pages (member areas, private pages).
    if (!page && [401, 403].includes(session.failedStatus.get(session.absolute(link.url)) ?? 0)) signals.members.add(new URL(link.url).pathname);
    if (!page || !/html/.test(page.contentType || "text/html")) continue;
    const path = html.pathKey(page.url);
    if (pagePaths.has(path)) continue;
    const $ = html.load(page.body);
    inspect(page.url, page.body, $);
    const kind = html.pageKind($);
    navRead += 1;
    await phase("pages", `${navRead}`);

    if (kind.type === "products") {
      if (!kind.item && !stores.some((s) => html.pathKey(s.url) === path) && !collections.some((c) => html.pathKey(c.url) === path)) {
        stores.push(storeListingFrom(page, $, sitemapUrls));
        shopUrl ??= page.url;
      }
      continue;
    }
    if (kind.type === "blog") {
      if (kind.item) navPostUrls.push(page.url);
      else blogListings.push({ url: page.url.split("?")[0], title: html.text(html.squarespaceContext(page.body)?.collection?.title) || link.label, $ });
      continue;
    }
    if (kind.type === "events") {
      if (!kind.item) signals.events.set(page.url.split("?")[0], 0);
      continue;
    }
    pagePaths.add(path);
    const role = !about && (ABOUT_PATTERN.test(new URL(page.url).pathname) || ABOUT_LABEL.test(link.label)) ? "about" : "page";
    const snapshotPage = pageFrom(role, page.url, $);
    if (role === "about") about = snapshotPage;
    pages.push(snapshotPage);
  }

  // Large sitemap sections outside the navigation: read their index once to spot events, blogs and stores.
  const knownSegments = new Set([
    ...pages.map((p) => firstSegment(p.sourceUrl)),
    ...stores.map((s) => firstSegment(s.url)),
    ...collections.map((c) => firstSegment(c.url)),
    ...blogListings.map((b) => firstSegment(b.url)),
    ...[...signals.events.keys()].map(firstSegment),
  ]);
  const sections = [...frequency.entries()]
    .filter(([segment, count]) => count >= 3 && !knownSegments.has(segment))
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_SECTION_CHECKS);
  for (const [segment] of sections) {
    const page = await get(`/${segment}`);
    if (!page) continue;
    const $ = html.load(page.body);
    inspect(page.url, page.body, $);
    const kind = html.pageKind($);
    if (kind.item) continue;
    if (kind.type === "events") signals.events.set(page.url.split("?")[0], 0);
    if (kind.type === "blog") blogListings.push({ url: page.url.split("?")[0], title: html.text(html.squarespaceContext(page.body)?.collection?.title) || segment, $ });
  }
  for (const eventsUrl of signals.events.keys()) {
    signals.events.set(eventsUrl, sitemapUrls.filter((url) => isPostUrl(url, eventsUrl)).length);
  }

  // Shop page and about page (from the sitemap when the navigation has none).
  if (shopUrl && !pages.some((p) => html.pathKey(p.sourceUrl) === html.pathKey(shopUrl!))) {
    const shopPage = await get(shopUrl);
    if (shopPage) pages.splice(1, 0, pageFrom("shop", shopUrl, html.load(shopPage.body)));
  }
  if (!about) {
    const aboutUrl = sitemapUrls.find((url) => ABOUT_PATTERN.test(new URL(url).pathname) && !pagePaths.has(html.pathKey(url)));
    const aboutPage = aboutUrl ? await get(aboutUrl) : null;
    if (aboutUrl && aboutPage) {
      about = pageFrom("about", aboutUrl, html.load(aboutPage.body));
      pages.push(about);
    } else {
      flags.push({ code: "no_about_page", detail: "No about page found in the navigation or sitemap." });
    }
  }

  // 5. Products
  let products: SnapshotProduct[] = [];
  const pageCategories = new Map<string, { slugs: string[]; titles: string[] }>();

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
  } else if (stores.length) {
    // Products shown on the home page (e.g. "Best Sellers") first, so the preview grid matches.
    const all = [...new Set(interleave(stores.map((s) => s.productUrls)))];
    const featured = all.filter((u) => homeLinks.has(html.pathKey(u)));
    const urls = [...new Set([...featured, ...all])];
    productsFound = urls.length;
    // Preview: read a few extra in case some are gift cards or empty.
    const toRead = options.mode === "preview" ? urls.slice(0, PREVIEW_PRODUCTS + 6) : urls.slice(0, MAX_PRODUCTS_FULL);
    for (const url of toRead) {
      const page = await get(url);
      const product = page && productFromHtml(page.body, page.url);
      if (page && product) {
        products.push(product);
        pageCategories.set(html.pathKey(product.sourceUrl), html.productPageCategories(html.load(page.body), page.url));
        if (/"subscribable"\s*:\s*true/.test(page.body)) signals.subscriptions.add(new URL(page.url).pathname);
        await phase("products", `${products.length}`);
      }
      if (options.mode === "preview" && products.filter((p) => p.images.length).length >= PREVIEW_PRODUCTS) break;
    }
  }
  if (session.jsonBlockedByRobots) {
    flags.push({ code: "json_blocked_by_robots", detail: "robots.txt disallows ?format=json; read from HTML only." });
  }

  // Preview: a sample, preferring physical products with images.
  if (options.mode === "preview") {
    const onHome = (p: SnapshotProduct) => Number(homeLinks.has(html.pathKey(p.sourceUrl)));
    products = [...products]
      .sort((a, b) => onHome(b) - onHome(a) || Number(b.kind === "physical" && b.images.length > 0) - Number(a.kind === "physical" && a.images.length > 0))
      .slice(0, PREVIEW_PRODUCTS);
  }

  // Enrich chosen products from their own page: reviews, alt text, SEO, full description.
  const enrichLimit = collections.length ? (options.mode === "preview" ? PREVIEW_PRODUCTS : products.length) : 0;
  for (const product of products.slice(0, enrichLimit)) {
    const page = await get(product.sourceUrl);
    if (!page) continue;
    const fromHtml = productFromHtml(page.body, product.sourceUrl);
    if (!fromHtml) continue;
    if (/"subscribable"\s*:\s*true/.test(page.body)) signals.subscriptions.add(new URL(page.url).pathname);
    product.reviews = fromHtml.reviews;
    product.seo = { title: fromHtml.seo.title ?? product.seo.title, description: product.seo.description ?? fromHtml.seo.description };
    for (const image of product.images) {
      image.alt ??= fromHtml.images.find((img) => img.url === image.url)?.alt;
    }
    if (!product.descriptionHtml && fromHtml.descriptionHtml) product.descriptionHtml = fromHtml.descriptionHtml;
  }

  // 7.1 (no per-item category data): read each category page to learn its products.
  const hasItemData = stores.some((s) => s.itemSlugs.size) || [...pageCategories.values()].some((c) => c.slugs.length || c.titles.length);
  if (!collections.length && !hasItemData) {
    let budget: number = MAX_CATEGORY_PAGES[options.mode];
    for (const store of stores) {
      for (const category of store.categories) {
        if (budget-- <= 0) break;
        const page = await get(category.url);
        if (!page) continue;
        const $ = html.load(page.body);
        store.members.set(category.slug, html.productListLinks($, page.url, firstSegment(store.url)).map(html.pathKey));
      }
    }
  }

  // 6. Collections from categories (plus the store pages when there are several)
  const snapshotCollections = collections.length
    ? applyCategories(
        products,
        collections.map((c) => ({ url: c.url, title: c.title, productUrls: c.items.map((i) => new URL(i.fullUrl ?? "/", origin).toString()), categories: [], itemSlugs: new Map(), members: new Map() })),
        pageCategories,
        { storeCollections: true },
      )
    : applyCategories(products, stores, pageCategories, { storeCollections: stores.length > 1 });

  // 7. Blog posts
  await phase("blog");
  const blogs: SnapshotBlog[] = [];
  const blogsByPath = new Map<string, { handle: string; posts: string[] }>();
  for (const listing of blogListings) {
    const path = html.pathKey(listing.url);
    if (blogsByPath.has(path)) continue;
    const handle = handleFromUrl(listing.url);
    const posts = [...new Set([...blogPostLinks(listing.$, listing.url), ...sitemapUrls.filter((url) => isPostUrl(url, listing.url))])];
    blogsByPath.set(path, { handle, posts });
    blogs.push({ handle, title: listing.title || handle, sourceUrl: listing.url });
  }
  for (const url of navPostUrls) {
    const blogPath = html.pathKey(url).split("/").slice(0, 2).join("/");
    const blog = blogsByPath.get(blogPath);
    if (blog && !blog.posts.includes(url)) blog.posts.unshift(url);
  }
  const postUrls = interleave([...blogsByPath.values()].map((b) => b.posts.map((url) => ({ url, handle: b.handle }))));
  const blogPostsFound = postUrls.length;
  let postsRead = 0;
  for (const { url, handle } of postUrls.slice(0, MAX_POSTS[options.mode] + 2)) {
    if (postsRead >= MAX_POSTS[options.mode]) break;
    const page = await get(url);
    if (!page) continue;
    const $ = html.load(page.body);
    if (!html.pageKind($).item && html.pageKind($).type) continue; // a listing (pagination, category), not a post
    pages.push(blogPostFromHtml(page.body, page.url, handle));
    postsRead += 1;
    await phase("blog", `${postsRead}`);
  }

  // Unique page handles (Shopify needs them unique per type).
  const handles = new Set<string>();
  for (const page of pages) {
    const scope = page.role === "blog_post" ? `blog:${page.blogHandle}` : "page";
    let handle = page.handle;
    for (let i = 2; handles.has(`${scope}|${handle}`); i++) handle = `${page.handle}-${i}`;
    handles.add(`${scope}|${handle}`);
    page.handle = handle;
  }

  // 8. Out-of-scope flags (brief §7), shown before payment
  const sample = options.mode === "preview" ? ` (in the ${products.length} products read for the preview)` : "";
  const digital = products.filter((p) => p.kind === "digital");
  if (digital.length) flags.push({ code: "digital_products", detail: `${digital.length} digital download product(s) are not moved${sample}: ${listPaths(digital.map((p) => p.sourceUrl))}.` });
  const giftCardHints = [
    ...products.filter((p) => p.kind === "gift_card").map((p) => p.sourceUrl),
    ...navLinks.filter((l) => /gift[\s-]?cards?/i.test(`${l.label} ${l.url}`) && l.url).map((l) => l.url),
    ...stores.flatMap((s) => s.categories.filter((c) => /gift[\s-]?cards?/i.test(c.title)).map((c) => c.url)),
  ];
  if (giftCardHints.length) flags.push({ code: "gift_cards", detail: `Gift cards are not moved (Shopify has its own gift cards): ${listPaths(giftCardHints)}.` });
  if ($home('link[rel="alternate"][hreflang]').length > 1) flags.push({ code: "multilingual", detail: "Multilingual sites are out of scope." });
  const schedulingLinks = navLinks.filter((l) => SCHEDULING.test(l.url)).map((l) => l.url);
  if (signals.scheduling.size || schedulingLinks.length) {
    flags.push({ code: "scheduling", detail: `Squarespace Scheduling / Acuity is not moved; booking stays on Acuity: ${listPaths([...signals.scheduling, ...schedulingLinks])}.` });
  }
  if (signals.events.size) {
    const parts = [...signals.events].map(([url, count]) => `${new URL(url).pathname} (${count} event${count === 1 ? "" : "s"})`);
    flags.push({ code: "events", detail: `Events collections are not moved (Shopify has no events): ${parts.join(", ")}.` });
  }
  const memberSitemap = sitemapUrls.filter((url) => /\/(account|members?|member-area|courses?)(\/|$)/.test(new URL(url).pathname));
  if (memberSitemap.length || signals.members.size) {
    flags.push({ code: "member_areas", detail: `Member areas, courses and password-protected pages are not moved: ${listPaths([...signals.members, ...memberSitemap])}.` });
  }
  const formLikeUrls = sitemapUrls.filter((url) => FORM_LIKE_PATH.test(new URL(url).pathname) && !CONTACT_LIKE.test(url) && !signals.forms.has(new URL(url).pathname));
  if (signals.forms.size || formLikeUrls.length) {
    const read = signals.forms.size ? `Form blocks on ${listPaths([...signals.forms])}` : "";
    const likely = formLikeUrls.length ? `${read ? "; " : ""}pages that look like forms: ${listPaths(formLikeUrls)}` : "";
    flags.push({ code: "custom_forms", detail: `Forms other than contact/newsletter need a Shopify form app. ${read}${likely}.` });
  }
  if (signals.donations.size) flags.push({ code: "donations", detail: `Donation blocks are not moved: ${listPaths([...signals.donations])}.` });
  if (signals.subscriptions.size) flags.push({ code: "subscriptions", detail: `Subscription products need a Shopify subscriptions app${sample}: ${listPaths([...signals.subscriptions])}.` });
  if (products.length >= MAX_PRODUCTS_FULL) flags.push({ code: "over_1000_products", detail: `More than ${MAX_PRODUCTS_FULL.toLocaleString("en-US")} products: fixed quote.` });
  const injected = html.headerInjection(homeResponse.body);
  if (injected || signals.codeBlocks.size) {
    const parts = [
      injected ? `header code injection (${injected.length} characters)` : "",
      signals.codeBlocks.size ? `code/embed blocks on ${listPaths([...signals.codeBlocks])}` : "",
    ].filter(Boolean);
    flags.push({ code: "code_injection", detail: `Custom code is not moved and must be re-added in Shopify: ${parts.join("; ")}.` });
  }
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
      contact: html.contactInfo($home, homeResponse.body),
    },
    navigation: { header, footer },
    pages,
    products,
    collections: snapshotCollections,
    blogs,
    urls: [...new Set([origin + "/", ...sitemapUrls, ...pages.map((p) => p.sourceUrl), ...products.map((p) => p.sourceUrl)])],
    flags,
    stats: {
      requests: session.requests,
      durationMs: Date.now() - started,
      productCollectionUrls: collections.map((c) => c.url),
      productsFound: Math.max(productsFound, products.length),
      navPagesFound,
      blogPostsFound,
    },
  };
};
