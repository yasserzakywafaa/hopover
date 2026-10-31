import assert from "node:assert/strict";
import { detectSquarespaceFromHtml } from "../src/services/pipeline/sources/squarespace/detect";
import { productFromHtml } from "../src/services/pipeline/sources/squarespace/products";
import { realAlt } from "../src/services/pipeline/sources/squarespace/html";
import { test } from "node:test";

const context = (value: object) =>
  `<script>Static.SQUARESPACE_CONTEXT = ${JSON.stringify(value)};</script>`;

test("detects Squarespace 7.0 and 7.1 from templateVersion", () => {
  assert.deepEqual(detectSquarespaceFromHtml(context({ templateVersion: "7" })), { isSquarespace: true, version: "7.0" });
  assert.deepEqual(detectSquarespaceFromHtml(context({ templateVersion: "7.1" })), { isSquarespace: true, version: "7.1" });
  assert.equal(detectSquarespaceFromHtml("<html>shopify</html>").isSquarespace, false);
});

test("filename-like alt text is not real alt text", () => {
  assert.equal(realAlt("IMG_9883.jpg"), undefined);
  assert.equal(realAlt("seaglass3pcset.png (Copy) (Copy)"), undefined);
  assert.equal(realAlt("Blue ceramic mug on a table"), "Blue ceramic mug on a table");
});

test("reads a product from HTML: context variants, gallery, JSON-LD", () => {
  const html = `<html><head><title>Cleft cabinet — Studio</title>
  <script type="application/ld+json">${JSON.stringify({
    "@type": "Product",
    name: "Cleft cabinet — Studio",
    offers: { "@type": "AggregateOffer", lowPrice: 191, highPrice: 201, priceCurrency: "GBP" },
  })}</script>
  ${context({
    templateVersion: "7.1",
    product: {
      productType: 1,
      variantAttributeNames: ["Configuration"],
      variants: [
        { sku: "A1", price: { currencyCode: "GBP", decimalValue: "201.00" }, onSale: false, stock: { unlimited: false, quantity: 0 }, attributes: { Configuration: "Shelves" }, shippingWeight: { value: 2, unit: "POUND" } },
        { sku: "A2", price: { currencyCode: "GBP", decimalValue: "191.00" }, salePrice: { currencyCode: "GBP", decimalValue: "150.00" }, onSale: true, stock: { unlimited: true }, attributes: { Configuration: "Rail" } },
      ],
    },
  })}</head><body>
  <h1 class="product-title">Cleft cabinet</h1>
  <div class="product-gallery-slides">
    <img data-src="https://images.squarespace-cdn.com/content/v1/x/a.jpg?format=750w" alt="Oak cabinet, front view">
    <img data-src="https://images.squarespace-cdn.com/content/v1/x/b.jpg" alt="b.jpg">
  </div>
  <div class="product-description"><p>Made to order.</p></div>
  </body></html>`;

  const product = productFromHtml(html, "https://example.com/shop/p/cleft-cabinet")!;
  assert.equal(product.title, "Cleft cabinet");
  assert.equal(product.handle, "cleft-cabinet");
  assert.deepEqual(product.optionNames, ["Configuration"]);
  assert.equal(product.variants.length, 2);
  assert.equal(product.variants[0].sku, "A1");
  assert.equal(product.variants[0].soldOut, true);
  assert.equal(product.variants[0].weightKg, 0.907);
  assert.deepEqual(product.variants[1].salePrice, { amount: 150, currency: "GBP" });
  assert.deepEqual(product.images, [
    { url: "https://images.squarespace-cdn.com/content/v1/x/a.jpg", alt: "Oak cabinet, front view" },
    { url: "https://images.squarespace-cdn.com/content/v1/x/b.jpg", alt: undefined },
  ]);
  assert.match(product.descriptionHtml, /Made to order/);
});

test("blog posts are not products", () => {
  assert.equal(productFromHtml("<html><h1>Recipe</h1></html>", "https://example.com/blog/x"), null);
});
