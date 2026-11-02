import assert from "node:assert/strict";
import { checkApiKey, CommerceApiProgress, readProductsFromApi, retryAfterMs } from "../src/services/pipeline/sources/squarespace/commerceApi";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const fixture = (name: string) => JSON.parse(readFileSync(join(__dirname, "fixtures", "squarespace-api", name), "utf8"));
const SITE = "https://studio-example.squarespace.com";
const CURSOR = fixture("products-page-1.json").pagination.nextPageCursor;

interface Call {
  url: URL;
  headers: Record<string, string>;
}

/** A fake Squarespace API: routes by path (+ cursor), records every call. */
const fakeApi = (overrides: Record<string, (call: Call) => Response | undefined> = {}) => {
  const calls: Call[] = [];
  const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
  const fetchImpl = (async (input: any, init?: any) => {
    const call = { url: new URL(String(input)), headers: init?.headers ?? {} };
    calls.push(call);
    const override = overrides[call.url.pathname]?.(call);
    if (override) return override;
    switch (call.url.pathname) {
      case "/v2/commerce/products":
        return json(call.url.searchParams.get("cursor") === CURSOR ? fixture("products-page-2.json") : fixture("products-page-1.json"));
      case "/1.0/commerce/store_pages":
        return json(fixture("store-pages.json"));
      case "/1.0/commerce/inventory":
        return json(fixture("inventory.json"));
      default:
        return json({ type: "INVALID_REQUEST_ERROR", message: "not found" }, 404);
    }
  }) as typeof fetch;
  const sleeps: number[] = [];
  const sleep = async (ms: number) => {
    sleeps.push(ms);
  };
  return { calls, sleeps, options: { fetch: fetchImpl, sleep }, json };
};

test("reads every product across pages with the documented headers", async () => {
  const api = fakeApi();
  const progress: CommerceApiProgress[] = [];
  const result = await readProductsFromApi("key_123", SITE, (p) => progress.push(p), api.options);

  assert.deepEqual(result.products.map((p) => p.handle), ["linen-apron", "winter-candle", "pottery-workshop", "gift-card", "glaze-recipes"]);
  const productCalls = api.calls.filter((c) => c.url.pathname === "/v2/commerce/products");
  assert.equal(productCalls.length, 2);
  assert.equal(productCalls[0].url.searchParams.get("cursor"), null);
  assert.equal(productCalls[1].url.searchParams.get("cursor"), CURSOR);
  for (const call of api.calls) {
    assert.equal(call.url.origin, "https://api.squarespace.com");
    assert.equal(call.headers.Authorization, "Bearer key_123");
    assert.equal(call.headers["User-Agent"], "HopoverBot/1.0 (+https://hopover.vercel.app)");
  }
  assert.ok(progress.some((p) => p.step === "products" && p.read === 5));
  assert.ok(progress.some((p) => p.step === "inventory" && p.read === 4));
});

test("maps a physical product: options, prices, sale, stock from inventory, weight, images", async () => {
  const { products } = await readProductsFromApi("k", SITE, undefined, fakeApi().options);
  const apron = products[0];
  assert.equal(apron.sourceId, "6650a1f2c4e1a23b5d7e9f01");
  assert.equal(apron.sourceUrl, "https://studio-example.squarespace.com/shop/p/linen-apron");
  assert.equal(apron.title, "Linen Apron");
  assert.equal(apron.kind, "physical");
  assert.match(apron.descriptionHtml, /<strong>two pockets<\/strong>/);
  assert.deepEqual(apron.optionNames, ["Colour", "Size"]);
  assert.deepEqual(apron.tags, ["linen", "kitchen"]);
  assert.deepEqual(apron.seo, { title: "Linen Apron | Studio", description: "A stonewashed linen apron." });
  assert.equal(apron.hidden, undefined);
  // Ordered by orderIndex; filename alt dropped.
  assert.deepEqual(apron.images, [
    { url: "https://images.squarespace-cdn.com/content/v1/abc/apron-natural.jpg", alt: "Natural linen apron" },
    { url: "https://images.squarespace-cdn.com/content/v1/abc/apron-rust.jpg", alt: undefined },
  ]);
  const [natural, rust] = apron.variants;
  assert.deepEqual(natural, {
    sku: "APR-NAT-S",
    options: { Colour: "Natural", Size: "S" },
    price: { amount: 48, currency: "GBP" },
    salePrice: undefined,
    onSale: false,
    soldOut: false,
    stock: 9, // inventory API wins over the product's 12
    unlimitedStock: false,
    weightKg: 0.454,
    imageUrls: ["https://images.squarespace-cdn.com/content/v1/abc/apron-natural.jpg"],
  });
  assert.deepEqual(rust.price, { amount: 48, currency: "GBP" }); // currency as an object
  assert.deepEqual(rust.salePrice, { amount: 39.5, currency: "GBP" });
  assert.equal(rust.onSale, true);
  assert.equal(rust.soldOut, true);
  assert.deepEqual(rust.imageUrls, []);
});

test("keeps hidden products (and disabled store pages) marked, maps every product type", async () => {
  const result = await readProductsFromApi("k", SITE, undefined, fakeApi().options);
  const [, candle, workshop, giftCard, pdf] = result.products;
  assert.equal(candle.hidden, true);
  assert.equal(candle.sourceUrl, "https://studio-example.squarespace.com/shop/p/winter-candle"); // relative url resolved
  assert.deepEqual(candle.optionNames, []);
  assert.deepEqual(candle.tags, []);
  assert.equal(candle.variants[0].weightKg, 0.4);

  assert.equal(workshop.kind, "service");
  assert.equal(workshop.variants[0].unlimitedStock, true);
  assert.equal(workshop.variants[0].soldOut, false);
  assert.equal(workshop.images[0].url, "https://images.squarespace-cdn.com/content/v1/abc/wheel.jpg");

  assert.equal(giftCard.kind, "gift_card");
  assert.deepEqual(giftCard.variants.map((v) => v.price.amount), [25, 50]);
  assert.equal(giftCard.variants[0].unlimitedStock, undefined);

  assert.equal(pdf.kind, "digital");
  assert.equal(pdf.hidden, true); // its store page is disabled
  assert.equal(pdf.variants.length, 1);
  assert.deepEqual(pdf.variants[0].salePrice, { amount: 9, currency: "GBP" });
  assert.equal(pdf.variants[0].onSale, true);

  assert.equal(result.hidden, 2);
  // Several store pages → one collection per store page with products.
  assert.deepEqual(
    result.collections.map((c) => [c.handle, c.title, c.productSourceIds.length]),
    [["shop", "Shop", 3], ["workshops", "Workshops", 1], ["archive", "Archive", 1]],
  );
});

test("works without the Inventory permission: the product's own stock stands", async () => {
  const api = fakeApi({ "/1.0/commerce/inventory": () => new Response("{}", { status: 403 }) });
  const { products } = await readProductsFromApi("k", SITE, undefined, api.options);
  assert.equal(products[0].variants[0].stock, 12);
});

test("backs off on 429 honouring Retry-After, then on 5xx", async () => {
  let products = 0;
  const api = fakeApi({
    "/v2/commerce/products": () => {
      products++;
      if (products === 1) return new Response("{}", { status: 429, headers: { "Retry-After": "7" } });
      if (products === 2) return new Response("{}", { status: 429 });
      if (products === 3) return new Response("{}", { status: 503 });
      return undefined;
    },
  });
  const result = await readProductsFromApi("k", SITE, undefined, api.options);
  assert.equal(result.products.length, 5);
  assert.ok(api.sleeps.includes(7000));
  assert.ok(api.sleeps.includes(60_000)); // documented one-minute cool-down
  assert.ok(api.sleeps.includes(1000));
});

test("retryAfterMs reads seconds and HTTP dates", () => {
  assert.equal(retryAfterMs("3"), 3000);
  assert.equal(retryAfterMs(null), undefined);
  assert.ok((retryAfterMs(new Date(Date.now() + 5000).toUTCString()) ?? 0) > 3000);
});

test("checkApiKey counts products and hidden ones", async () => {
  assert.deepEqual(await checkApiKey("k", fakeApi().options), { ok: true, productsInSource: 5, hiddenProducts: 2 });
});

test("checkApiKey: 401/403 → invalid_api_key, 402/404 → api_not_available", async () => {
  for (const [status, error] of [[401, "invalid_api_key"], [403, "invalid_api_key"], [402, "api_not_available"], [404, "api_not_available"]] as const) {
    const api = fakeApi({ "/v2/commerce/products": () => new Response('{"type":"AUTHORIZATION_ERROR"}', { status }) });
    assert.deepEqual(await checkApiKey("k", api.options), { ok: false, error });
  }
  assert.deepEqual(await checkApiKey("  "), { ok: false, error: "invalid_api_key" });
});

test("checkApiKey throws on a persistent outage instead of blaming the key", async () => {
  const api = fakeApi({ "/v2/commerce/products": () => new Response("{}", { status: 500 }) });
  await assert.rejects(checkApiKey("k", api.options), /upstream_error/);
});
