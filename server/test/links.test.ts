import { createLinkMapper, emptyMovedIds, isContactPage, mapLink } from "../src/services/pipeline/mover/links";

import { Snapshot } from "../src/services/pipeline/snapshot";
import assert from "node:assert/strict";
import { menuItems } from "../src/services/pipeline/mover/menus";
import { selectRedirects } from "../src/services/pipeline/mover/redirects";
import { test } from "node:test";
import { themesToDelete } from "../src/services/pipeline/mover/cleanup";

const page = (role: any, url: string, handle: string, extra: Record<string, unknown> = {}) => ({
  role,
  sourceUrl: url,
  handle,
  title: handle,
  seo: {},
  bodyHtml: "",
  images: [],
  ...extra,
});

const snapshot = {
  version: 1,
  source: "squarespace",
  sourceUrl: "https://www.shop.com",
  readAt: "",
  mode: "full",
  site: { title: "Shop", socialLinks: [] },
  navigation: { header: [], footer: [] },
  pages: [
    page("home", "https://www.shop.com/", "home"),
    page("shop", "https://www.shop.com/store", "store"),
    page("about", "https://www.shop.com/about-us", "about-us"),
    page("page", "https://www.shop.com/contact-1", "contact-1"),
    page("blog_post", "https://www.shop.com/journal/2024/3/11/hello-world", "hello-world", { blogHandle: "journal" }),
  ],
  products: [{ sourceId: "1", sourceUrl: "https://www.shop.com/store/p/blue-mug", handle: "blue-mug" }],
  collections: [{ sourceUrl: "https://www.shop.com/store/mugs", handle: "mugs", title: "Mugs", productSourceIds: ["1"] }],
  blogs: [{ handle: "journal", title: "Journal", sourceUrl: "https://www.shop.com/journal" }],
  urls: [],
  flags: [],
  stats: { requests: 0, durationMs: 0, productCollectionUrls: ["https://www.shop.com/store"] },
} as unknown as Snapshot;

test("link mapper: moved resources", () => {
  const map = createLinkMapper(snapshot);
  assert.equal(map("https://www.shop.com/").href, "/");
  assert.equal(map("https://shop.com").kind, "home");
  assert.equal(map("https://www.shop.com/store/p/blue-mug").href, "/products/blue-mug");
  assert.equal(map("https://www.shop.com/store/mugs").href, "/collections/mugs");
  assert.deepEqual(map("https://www.shop.com/store"), { kind: "catalog", href: "/collections/all" });
  assert.equal(map("/about-us/").href, "/pages/about-us");
  assert.equal(map("https://www.shop.com/About-Us?x=1#top").href, "/pages/about-us");
  assert.equal(map("https://www.shop.com/journal").href, "/blogs/journal");
  assert.deepEqual(map("https://www.shop.com/journal/2024/3/11/hello-world"), {
    kind: "article",
    href: "/blogs/journal/hello-world",
    handle: "hello-world",
    blogHandle: "journal",
  });
});

test("link mapper: contact, patterns, external, unmapped", () => {
  const unmapped: string[] = [];
  const map = createLinkMapper(snapshot, { onUnmapped: (u) => unmapped.push(u) });
  assert.equal(map("https://www.shop.com/contact-1").href, "/pages/contact");
  assert.equal(map("https://www.shop.com/contact").kind, "contact");
  assert.equal(map("https://www.shop.com/store/p/red-mug").href, "/products/red-mug");
  assert.equal(map("https://www.shop.com/journal/another-post").href, "/blogs/journal/another-post");
  assert.equal(map("https://www.shop.com/journal/tag/clay").href, "/blogs/journal");
  assert.equal(map("https://www.shop.com/store/category/mugs").href, "/collections/mugs");
  assert.equal(map("https://instagram.com/shop").href, "https://instagram.com/shop");
  assert.equal(map("mailto:a@b.c").kind, "external");
  assert.equal(map("tel:123").kind, "external");
  assert.deepEqual(map("https://www.shop.com/events/party"), { kind: "unmapped", href: "/" });
  assert.deepEqual(unmapped, ["https://www.shop.com/events/party"]);
  assert.equal(mapLink(snapshot, "/store/p/blue-mug"), "/products/blue-mug");
});

test("link mapper: Squarespace 7.0 products live directly under the shop page", () => {
  const s70 = {
    ...snapshot,
    products: [{ sourceId: "1", sourceUrl: "https://www.shop.com/shop/blue-mug", handle: "blue-mug" }],
    collections: [],
    stats: { ...snapshot.stats, productCollectionUrls: ["https://www.shop.com/shop"] },
  } as unknown as Snapshot;
  const map = createLinkMapper(s70);
  assert.equal(map("https://www.shop.com/shop/blue-mug").href, "/products/blue-mug");
  assert.equal(map("https://www.shop.com/shop/green-bowl").href, "/products/green-bowl");
  assert.equal(map("https://www.shop.com/shop").href, "/collections/all");
  assert.equal(map("https://www.shop.com/shop-gift-cards").kind, "unmapped");
});

test("isContactPage", () => {
  assert.ok(isContactPage({ role: "page", handle: "contact-us", sourceUrl: "https://x.com/contact-us" }));
  assert.ok(!isContactPage({ role: "about", handle: "about", sourceUrl: "https://x.com/about" }));
});

test("redirect selection: maps moved URLs, skips query variants, self-maps and unknowns", () => {
  const s = {
    ...snapshot,
    urls: [
      "https://www.shop.com/",
      "https://www.shop.com/store",
      "https://www.shop.com/store/",
      "https://www.shop.com/store?category=mugs",
      "https://www.shop.com/store/p/blue-mug",
      "https://www.shop.com/journal/2024/3/11/hello-world",
      "https://www.shop.com/events/party",
      "https://www.shop.com/contact",
      "https://other.com/page",
      "https://www.shop.com/pages/about-us",
    ],
  } as Snapshot;
  const plan = selectRedirects(s, createLinkMapper(s));
  assert.deepEqual(plan.redirects, [
    { path: "/store", target: "/collections/all" },
    { path: "/store/p/blue-mug", target: "/products/blue-mug" },
    { path: "/journal/2024/3/11/hello-world", target: "/blogs/journal/hello-world" },
    { path: "/contact", target: "/pages/contact" },
  ]);
  // "/pages/about-us" is not a source URL we know: unmapped, not redirected.
  assert.deepEqual(plan.unmapped, ["https://www.shop.com/events/party", "https://www.shop.com/pages/about-us"]);
});

test("menu items: typed with moved ids, HTTP otherwise, nested children", () => {
  const ids = emptyMovedIds();
  ids.products.set("blue-mug", "gid://shopify/Product/1");
  ids.articles.set("journal/hello-world", "gid://shopify/Article/9");
  const items = menuItems(
    [
      { label: "Home", url: "https://www.shop.com/" },
      {
        label: "Shop",
        url: "https://www.shop.com/store",
        children: [
          { label: "Blue mug", url: "https://www.shop.com/store/p/blue-mug" },
          { label: "Mugs", url: "https://www.shop.com/store/mugs" },
        ],
      },
      { label: "Post", url: "https://www.shop.com/journal/2024/3/11/hello-world" },
      { label: "Insta", url: "https://instagram.com/x" },
      { label: " ", url: "https://www.shop.com/" },
    ],
    createLinkMapper(snapshot),
    ids,
  );
  assert.deepEqual(items, [
    { title: "Home", type: "FRONTPAGE", url: "/" },
    {
      title: "Shop",
      type: "CATALOG",
      url: "/collections/all",
      items: [
        { title: "Blue mug", type: "PRODUCT", resourceId: "gid://shopify/Product/1" },
        { title: "Mugs", type: "HTTP", url: "/collections/mugs" },
      ],
    },
    { title: "Post", type: "ARTICLE", resourceId: "gid://shopify/Article/9" },
    { title: "Insta", type: "HTTP", url: "https://instagram.com/x" },
  ]);
});

test("theme cleanup keeps the newest 3 unpublished Hopover themes", () => {
  const t = (id: string, name: string, role: string, createdAt: string) => ({ id, name, role, createdAt });
  const doomed = themesToDelete([
    t("1", "Hopover · A", "UNPUBLISHED", "2026-01-01"),
    t("2", "Hopover · A", "UNPUBLISHED", "2026-01-05"),
    t("3", "Hopover · A", "MAIN", "2026-01-06"),
    t("4", "Dawn", "UNPUBLISHED", "2025-01-01"),
    t("5", "Hopover · B", "UNPUBLISHED", "2026-01-03"),
    t("6", "Hopover · C", "UNPUBLISHED", "2026-01-04"),
    t("7", "Hopover · D", "UNPUBLISHED", "2026-01-02"),
  ]);
  assert.deepEqual(doomed.map((x) => x.id), ["7", "1"]);
});
