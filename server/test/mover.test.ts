import { productInput, resolveRefs } from "../src/services/pipeline/mover/mover";
import { strToU8, unzipSync, zipSync } from "fflate";

import assert from "node:assert/strict";
import { repackTheme } from "../src/services/shopify/dawnZip";
import { test } from "node:test";

const base = {
  sourceId: "1",
  sourceUrl: "https://x.com/p/a",
  handle: "a",
  title: "A",
  descriptionHtml: "<p>x</p>",
  kind: "physical" as const,
  images: [{ url: "https://img/1.jpg", alt: "one" }],
  categories: [],
  tags: [],
  reviews: [],
  seo: {},
};

test("single-variant product gets Title / Default Title and its price", () => {
  const input = productInput({
    ...base,
    optionNames: [],
    variants: [{ options: {}, price: { amount: 25, currency: "USD" }, onSale: false, soldOut: false, imageUrls: [], stock: 3 }],
  } as any, "gid://shopify/Location/1");
  assert.deepEqual(input.productOptions, [{ name: "Title", values: [{ name: "Default Title" }] }]);
  assert.equal(input.variants[0].price, "25");
  assert.deepEqual(input.variants[0].inventoryQuantities, [{ locationId: "gid://shopify/Location/1", name: "available", quantity: 3 }]);
  assert.equal(input.files[0].originalSource, "https://img/1.jpg");
});

test("sale price becomes price with compareAt; options collect unique values", () => {
  const input = productInput({
    ...base,
    optionNames: ["Size"],
    variants: [
      { options: { Size: "S" }, price: { amount: 30, currency: "USD" }, salePrice: { amount: 20, currency: "USD" }, onSale: true, soldOut: false, imageUrls: [], unlimitedStock: true },
      { options: { Size: "M" }, price: { amount: 30, currency: "USD" }, onSale: false, soldOut: false, imageUrls: [], unlimitedStock: true },
    ],
  } as any);
  assert.equal(input.variants[0].price, "20");
  assert.equal(input.variants[0].compareAtPrice, "30");
  assert.equal(input.variants[0].inventoryItem.tracked, false);
  assert.deepEqual(input.productOptions, [{ name: "Size", values: [{ name: "S" }, { name: "M" }] }]);
});

test("theme placeholders resolve to Shopify refs", () => {
  const images = new Map([["https://img/logo.png", "shopify://shop_images/logo.png"]]);
  const out = resolveRefs({ a: "hopover-image:https://img/logo.png", b: ["hopover-collection:shop"], c: "hopover-image:https://missing" }, images);
  assert.deepEqual(out, { a: "shopify://shop_images/logo.png", b: ["shop"], c: "" });
});

test("theme archive is re-packed with files at the root", () => {
  const archive = zipSync({
    "dawn-main/layout/theme.liquid": strToU8("<html>"),
    "dawn-main/config/settings_schema.json": strToU8("[]"),
    "dawn-main/README.md": strToU8("readme"),
  });
  const files = Object.keys(unzipSync(new Uint8Array(repackTheme(archive)))).sort();
  assert.deepEqual(files, ["config/settings_schema.json", "layout/theme.liquid"]);
});
