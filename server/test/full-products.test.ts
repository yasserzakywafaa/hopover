import { Snapshot, SnapshotProduct } from "../src/services/pipeline/snapshot";
import assert from "node:assert/strict";
import { mergeFullProducts } from "../src/services/pipeline/sources/squarespace/fullProducts";
import { test } from "node:test";

const product = (over: Partial<SnapshotProduct>): SnapshotProduct => ({
  sourceId: "id",
  sourceUrl: "https://shop.example.com/shop/p/item",
  handle: "item",
  title: "Item",
  descriptionHtml: "",
  kind: "physical",
  images: [],
  variants: [{ options: {}, price: { amount: 10, currency: "USD" }, onSale: false, soldOut: false, imageUrls: [] }],
  optionNames: [],
  categories: [],
  tags: [],
  reviews: [],
  seo: {},
  ...over,
});

const snapshot = (products: SnapshotProduct[], collections: Snapshot["collections"]): Snapshot => ({
  version: 1,
  source: "squarespace",
  sourceUrl: "https://shop.example.com",
  readAt: "2026-11-02T00:00:00Z",
  mode: "full",
  site: { title: "Shop", socialLinks: [] },
  navigation: { header: [], footer: [] },
  pages: [],
  products,
  collections,
  urls: [],
  flags: [],
  stats: { requests: 1, durationMs: 1, productCollectionUrls: [], productsFound: 1 },
});

test("full list replaces the public one, keeping what only the public read has", () => {
  const pub = product({
    sourceId: "item-public-id",
    sourceUrl: "https://shop.example.com/shop/p/apron",
    handle: "apron",
    title: "Apron",
    descriptionHtml: "<p>Stonewashed linen apron with two pockets and an adjustable strap.</p>",
    images: [{ url: "https://images.squarespace-cdn.com/content/v1/abc/apron.jpg?format=1500w", alt: "Linen apron on a hook" }],
    variants: [{ sku: "APR-1", options: {}, price: { amount: 48, currency: "GBP" }, onSale: false, soldOut: false, imageUrls: ["https://cdn/apron-var.jpg"] }],
    categories: ["Kitchen Textiles"],
    reviews: [{ body: "Lovely", rating: 5 }],
    seo: { title: "Apron — Shop", description: "An apron." },
  });
  const onlyPublic = product({ sourceId: "pdf", sourceUrl: "https://shop.example.com/shop/p/pdf", handle: "pdf", kind: "digital" });
  const before = snapshot([pub, onlyPublic], [
    { sourceUrl: "https://shop.example.com/shop/kitchen-textiles", handle: "kitchen-textiles", title: "Kitchen Textiles", productSourceIds: ["item-public-id"] },
  ]);

  const fullApron = product({
    sourceId: "6650a1",
    sourceUrl: "/shop/apron", // CSV path: Product Page + Product URL
    handle: "apron",
    title: "Apron",
    descriptionHtml: "<p>Linen apron.</p>",
    images: [{ url: "https://images.squarespace-cdn.com/content/v1/abc/apron.jpg" }],
    variants: [{ sku: "APR-1", options: {}, price: { amount: 48, currency: "GBP" }, onSale: false, soldOut: false, stock: 7, unlimitedStock: false, imageUrls: [] }],
    categories: ["Kitchen Textiles", "Gifts"],
    tags: ["linen"],
    seo: { title: "Apron | Studio" },
  });
  const hiddenCandle = product({ sourceId: "6650a2", sourceUrl: "/shop/candle", handle: "candle", hidden: true, categories: ["Gifts"] });

  const after = mergeFullProducts(before, {
    products: [fullApron, hiddenCandle],
    collections: [
      { sourceUrl: "/gifts", handle: "gifts", title: "Gifts", productSourceIds: ["6650a1", "6650a2"] },
      { sourceUrl: "/kitchen-textiles", handle: "kitchen-textiles", title: "Kitchen textiles", productSourceIds: ["6650a1"] },
    ],
    hidden: 1,
  });

  assert.notEqual(after, before);
  assert.equal(before.products.length, 2); // input untouched
  assert.deepEqual(after.products.map((p) => p.sourceId), ["6650a1", "6650a2", "pdf"]);
  assert.equal(after.stats.productsFound, 3);

  const apron = after.products[0];
  assert.equal(apron.sourceUrl, "https://shop.example.com/shop/p/apron"); // the live URL
  assert.equal(apron.descriptionHtml, pub.descriptionHtml); // richer
  assert.equal(apron.images[0].alt, "Linen apron on a hook");
  assert.deepEqual(apron.variants[0].imageUrls, ["https://cdn/apron-var.jpg"]);
  assert.equal(apron.variants[0].stock, 7);
  assert.deepEqual(apron.reviews, [{ body: "Lovely", rating: 5 }]);
  assert.deepEqual(apron.seo, { title: "Apron | Studio", description: "An apron." });
  assert.deepEqual(apron.categories, ["Kitchen Textiles", "Gifts"]);
  assert.deepEqual(apron.tags, ["linen"]);

  const candle = after.products[1];
  assert.equal(candle.hidden, true);
  assert.equal(candle.sourceUrl, "https://shop.example.com/shop/candle");

  assert.deepEqual(
    after.collections.map((c) => [c.handle, c.title, c.sourceUrl, c.productSourceIds]),
    [
      ["kitchen-textiles", "Kitchen Textiles", "https://shop.example.com/shop/kitchen-textiles", ["6650a1"]],
      ["gifts", "Gifts", "https://shop.example.com/gifts", ["6650a1", "6650a2"]],
    ],
  );
});

test("matches by URL path when handles differ", () => {
  const pub = product({ sourceId: "p1", sourceUrl: "https://shop.example.com/shop/p/blue-mug", handle: "blue-mug-1", reviews: [{ body: "Nice" }] });
  const full = product({ sourceId: "f1", sourceUrl: "https://shop.example.com/shop/p/blue-mug", handle: "blue-mug" });
  const after = mergeFullProducts(snapshot([pub], []), { products: [full], collections: [], hidden: 0 });
  assert.equal(after.products.length, 1);
  assert.deepEqual(after.products[0].reviews, [{ body: "Nice" }]);
  assert.equal(after.products[0].handle, "blue-mug");
});
