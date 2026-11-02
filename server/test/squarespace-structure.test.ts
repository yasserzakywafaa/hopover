import * as html from "../src/services/pipeline/sources/squarespace/html";

import { SnapshotProduct } from "../src/services/pipeline/snapshot";
import { applyCategories } from "../src/services/pipeline/sources/squarespace/categories";
import assert from "node:assert/strict";
import { blogPostFromHtml } from "../src/services/pipeline/sources/squarespace/blog";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const fixture = (name: string) => readFileSync(join(__dirname, "fixtures", "squarespace", name), "utf8");

const product = (path: string, id: string, categories: string[] = []): SnapshotProduct => ({
  sourceId: id,
  sourceUrl: `https://example.com${path}`,
  handle: path.split("/").pop()!,
  title: id,
  descriptionHtml: "",
  kind: "physical",
  images: [],
  variants: [],
  optionNames: [],
  categories,
  tags: [],
  reviews: [],
  seo: {},
});

test("7.0 header folders become nested links (folder url = first child)", () => {
  const $ = html.load(fixture("home-7.0.html"));
  const nav = html.headerNav($, "https://jarsofdust.com");
  assert.deepEqual(nav, [
    { label: "Home", url: "https://jarsofdust.com/" },
    {
      label: "Shop",
      url: "https://jarsofdust.com/shop",
      children: [
        { label: "Shop All", url: "https://jarsofdust.com/shop" },
        { label: "Shop Gift Cards", url: "https://jarsofdust.com/shop-gift-cards" },
      ],
    },
    {
      label: "Contact",
      url: "https://jarsofdust.com/contact",
      children: [
        { label: "Contact Us", url: "https://jarsofdust.com/contact" },
        { label: "Newsletter", url: "https://jarsofdust.com/newsletter" },
      ],
    },
    { label: "About", url: "https://jarsofdust.com/about" },
  ]);
});

test("7.0 mobile overlay is used when the desktop nav is missing", () => {
  const $ = html.load(fixture("home-7.0.html"));
  $(".Header-nav").remove();
  assert.deepEqual(html.headerNav($, "https://jarsofdust.com"), [
    { label: "Home", url: "https://jarsofdust.com/" },
    {
      label: "Shop",
      url: "https://jarsofdust.com/shop",
      children: [
        { label: "Shop All", url: "https://jarsofdust.com/shop" },
        { label: "Shop Gift Cards", url: "https://jarsofdust.com/shop-gift-cards" },
      ],
    },
  ]);
});

test("7.1 header folders (button titles) keep document order; empty folder has url ''", () => {
  const $ = html.load(fixture("home-7.1.html"));
  const nav = html.headerNav($, "https://www.themindfulpotter.com");
  assert.deepEqual(
    nav.map((l) => [l.label, l.url, l.children?.map((c) => c.label)]),
    [
      ["Made to Order", "https://www.themindfulpotter.com/preorder", undefined],
      ["Shop", "https://www.themindfulpotter.com/shop-mugs", ["Mugs & Cups", "Teapots"]],
      ["Empty folder", "", []],
      ["About", "https://www.themindfulpotter.com/about-the-mindful-potter", undefined],
    ],
  );
  // 7.1 mobile menu fallback
  $(".header-display-desktop").remove();
  assert.deepEqual(
    html.headerNav($, "https://www.themindfulpotter.com").map((l) => [l.label, l.children?.map((c) => c.url)]),
    [
      ["Made to Order", undefined],
      ["Shop", ["https://www.themindfulpotter.com/shop-mugs"]],
    ],
  );
});

test("footer stays flat, drops social/tel/mailto and duplicates; contact details are collected", () => {
  const page = fixture("home-7.0.html");
  const $ = html.load(page);
  assert.deepEqual(
    html.footerNav($, "https://jarsofdust.com").map((l) => l.label),
    ["all pottery", "FAQ", "blog"],
  );
  assert.deepEqual(html.contactInfo($, page), {
    phone: "(757) 677-6700",
    email: "hello@jarsofdust.com",
    address: "607 19th St, Unit C, Virginia Beach, VA, 23451, United States",
  });
  const page71 = fixture("home-7.1.html");
  assert.deepEqual(html.contactInfo(html.load(page71), page71), { phone: undefined, email: "julie@themindfulpotter.com", address: undefined });
});

test("7.0 shop: categories from filter links and item classes → product categories and collections", () => {
  const $ = html.load(fixture("shop-7.0.html"));
  const url = "https://example.com/shop";
  const categories = html.shopCategories($, url);
  assert.deepEqual(
    categories.map((c) => [c.title, c.slug]),
    [
      ["Butter Dishes", "butter-dishes"],
      ["Mugs", "mugs"],
      ["Tableware Sets", "tableware-sets"],
    ],
  );
  const itemSlugs = html.listingItemCategories($, url);
  assert.deepEqual(itemSlugs.get("/shop/mug-and-plate-set"), ["mugs", "tableware-sets"]);
  assert.equal(itemSlugs.has("/shop/tote-bag"), false);

  const products = [product("/shop/classic-mug", "a1"), product("/shop/mug-and-plate-set", "a2"), product("/shop/butter-dish", "a3"), product("/shop/tote-bag", "a4")];
  const store = { url, title: "Shop", productUrls: products.map((p) => p.sourceUrl), categories, itemSlugs, members: new Map() };
  const collections = applyCategories(products, [store], new Map(), { storeCollections: false });

  assert.deepEqual(products.map((p) => p.categories), [["Mugs"], ["Mugs", "Tableware Sets"], ["Butter Dishes"], []]);
  assert.deepEqual(collections, [
    { sourceUrl: "https://example.com/shop?category=Butter+Dishes", handle: "butter-dishes", title: "Butter Dishes", productSourceIds: ["a3"] },
    { sourceUrl: "https://example.com/shop?category=Mugs", handle: "mugs", title: "Mugs", productSourceIds: ["a1", "a2"] },
    { sourceUrl: "https://example.com/shop?category=Tableware+Sets", handle: "tableware-sets", title: "Tableware Sets", productSourceIds: ["a2"] },
  ]);
});

test("7.1 shop: nested category links (no 'All'), membership from category pages, one collection per store page", () => {
  const $ = html.load(fixture("shop-7.1.html"));
  const url = "https://example.com/shop-mugs";
  const categories = html.shopCategories($, url);
  assert.deepEqual(
    categories.map((c) => [c.title, c.url]),
    [
      ["New Arrivals", "https://example.com/shop-mugs/new-arrivals"],
      ["Limited Edition", "https://example.com/shop-mugs/limited-edition"],
    ],
  );
  assert.deepEqual(html.productListLinks($, url, "shop-mugs"), ["https://example.com/shop-mugs/p/deej-mug", "https://example.com/shop-mugs/p/om-mug"]);

  const products = [product("/shop-mugs/p/deej-mug", "m1"), product("/shop-mugs/p/om-mug", "m2"), product("/teapots/p/aigosthena", "t1")];
  const mugs = {
    url,
    title: "Mugs & Cups",
    productUrls: [products[0].sourceUrl, products[1].sourceUrl],
    categories,
    itemSlugs: new Map(),
    members: new Map([["new-arrivals", ["/shop-mugs/p/deej-mug"]], ["limited-edition", []]]),
  };
  const teapots = { url: "https://example.com/teapots", title: "Teapots", productUrls: [products[2].sourceUrl], categories: [], itemSlugs: new Map(), members: new Map() };
  const collections = applyCategories(products, [mugs, teapots], new Map(), { storeCollections: true });

  assert.deepEqual(products[0].categories, ["New Arrivals"]);
  assert.deepEqual(
    collections.map((c) => [c.handle, c.title, c.productSourceIds]),
    [
      ["shop-mugs", "Mugs & Cups", ["m1", "m2"]],
      ["teapots", "Teapots", ["t1"]],
      ["new-arrivals", "New Arrivals", ["m1"]],
    ],
  );
});

test("no categories → no collections (the Mover adds 'All products')", () => {
  const products = [product("/shop/a", "a")];
  const store = { url: "https://example.com/shop", title: "Shop", productUrls: [products[0].sourceUrl], categories: [], itemSlugs: new Map(), members: new Map() };
  assert.deepEqual(applyCategories(products, [store], new Map(), { storeCollections: false }), []);
});

test("page kind from body classes; blog post fields from meta and JSON-LD", () => {
  assert.deepEqual(html.pageKind(html.load('<body class="collection-type-events view-list"></body>')), { type: "events", item: false });
  assert.deepEqual(html.pageKind(html.load('<body id="item-1" class="collection-type-blog-basic-grid view-item"></body>')), { type: "blog", item: true });

  const post = blogPostFromHtml(
    `<html><head><title>High Tide Vase — Jars of Dust</title>
    <meta name="description" content="How we make it.">
    <meta property="og:image" content="//static1.squarespace.com/static/a/b.jpg?format=1500w">
    <meta itemprop="author" content="Mallorie Terranova">
    <meta itemprop="datePublished" content="2024-06-14T11:57:37-0400">
    </head><body class="collection-type-blog view-item">
    <article class="BlogItem hentry tag-studio"><h1 class="BlogItem-title">Making of the High Tide Vase</h1>
      <div class="Blog-meta"><a href="/blog?tag=Behind+the+scenes">Behind the scenes</a></div>
      <div class="BlogItem-content"><p>Clay first.</p><script>x()</script></div>
    </article></body></html>`,
    "https://jarsofdust.com/blog/2024/6/14/making-of-the-high-tide-vase",
    "blog",
  );
  assert.equal(post.role, "blog_post");
  assert.equal(post.handle, "making-of-the-high-tide-vase");
  assert.equal(post.title, "Making of the High Tide Vase");
  assert.equal(post.blogHandle, "blog");
  assert.equal(post.publishedAt, "2024-06-14T15:57:37.000Z");
  assert.equal(post.author, "Mallorie Terranova");
  assert.equal(post.excerpt, "How we make it.");
  assert.equal(post.imageUrl, "https://static1.squarespace.com/static/a/b.jpg");
  assert.deepEqual(post.tags, ["Behind the scenes"]);
  assert.equal(post.bodyHtml, "<p>Clay first.</p>");
});
