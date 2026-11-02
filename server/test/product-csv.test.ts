import { CsvError, parseCsvRows, parsePrice, parseProductCsv } from "../src/services/pipeline/sources/squarespace/productCsv";
import assert from "node:assert/strict";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const exportCsv = readFileSync(join(__dirname, "fixtures", "squarespace-csv", "products-export.csv"), "utf8");

test("CSV rows: quotes, escaped quotes, newlines in fields, CRLF", () => {
  assert.deepEqual(parseCsvRows('a,"b, c","say ""hi""\nthere"\r\n1,,3\r\n'), [
    ["a", "b, c", 'say "hi"\nthere'],
    ["1", "", "3"],
  ]);
  assert.throws(() => parseCsvRows('a,"open'), CsvError);
});

test("prices with currency symbols and separators", () => {
  assert.equal(parsePrice("£39.50"), 39.5);
  assert.equal(parsePrice("1,048.00"), 1048);
  assert.equal(parsePrice("12,50 €"), 12.5);
  assert.equal(parsePrice(""), undefined);
});

test("parses a Squarespace export: products, variants, hidden, unlimited stock", () => {
  const { products, collections, hidden } = parseProductCsv(exportCsv, { currency: "gbp", weightUnit: "lb", siteUrl: "https://studio-example.com" });
  assert.deepEqual(products.map((p) => p.handle), ["linen-apron", "winter-candle", "pottery-workshop"]);
  assert.equal(hidden, 1);

  const [apron, candle, workshop] = products;
  assert.equal(apron.sourceId, "6650a1f2c4e1a23b5d7e9f01");
  assert.equal(apron.sourceUrl, "https://studio-example.com/shop/linen-apron");
  assert.equal(apron.title, "Linen Apron");
  assert.equal(apron.kind, "physical");
  assert.equal(apron.descriptionHtml, '<p>Stonewashed linen, "pre-washed".</p>\n<p>Two pockets, adjustable strap.</p>');
  assert.deepEqual(apron.images.map((i) => i.url), [
    "https://images.squarespace-cdn.com/content/v1/abc/apron-natural.jpg",
    "https://images.squarespace-cdn.com/content/v1/abc/apron-rust.jpg",
  ]);
  assert.deepEqual(apron.optionNames, ["Colour", "Size"]);
  assert.deepEqual(apron.categories, ["Aprons", "Gifts"]);
  assert.deepEqual(apron.tags, ["linen"]);
  assert.equal(apron.hidden, undefined);
  assert.equal(apron.variants.length, 3);
  assert.deepEqual(apron.variants[0], {
    sku: "APR-NAT-S",
    options: { Colour: "Natural", Size: "S" },
    price: { amount: 48, currency: "GBP" },
    salePrice: undefined,
    onSale: false,
    soldOut: false,
    stock: 12,
    unlimitedStock: false,
    weightKg: 0.454,
    imageUrls: [],
  });
  assert.deepEqual(apron.variants[1].salePrice, { amount: 39.5, currency: "GBP" });
  assert.equal(apron.variants[1].onSale, true);
  assert.equal(apron.variants[1].soldOut, true);
  assert.equal(apron.variants[2].price.amount, 1048);

  assert.equal(candle.hidden, true);
  assert.equal(candle.descriptionHtml, "<p>Scheduled for December.</p>");
  assert.deepEqual(candle.tags, ["candles", "seasonal"]);
  assert.deepEqual(candle.variants.map((v) => [v.sku, v.options.Size, v.stock]), [["CND-WIN-S", "Small", 40], ["CND-WIN-L", "Large", 15]]);

  assert.equal(workshop.kind, "service");
  assert.equal(workshop.variants.length, 1);
  assert.equal(workshop.variants[0].unlimitedStock, true);
  assert.equal(workshop.variants[0].stock, undefined);
  assert.equal(workshop.variants[0].soldOut, false);

  assert.deepEqual(
    collections.map((c) => [c.handle, c.title, c.sourceUrl, c.productSourceIds]),
    [
      ["aprons", "Aprons", "https://studio-example.com/textiles/aprons", ["6650a1f2c4e1a23b5d7e9f01"]],
      ["gifts", "Gifts", "https://studio-example.com/gifts", ["6650a1f2c4e1a23b5d7e9f01", "6650a1f2c4e1a23b5d7e9f02"]],
    ],
  );
});

test("tolerant headers: any case, unknown columns, no product id, semicolons", () => {
  const csv = [
    "TITLE;product url;Unknown Thing;price;STOCK;visible;option name 1;option value 1",
    "Mug;mug;x;$12;5;yes;Colour;Blue",
    ";;;12;unlimited;;Colour;Green",
    "Plate;;;20;;No;;",
  ].join("\n");
  const { products, hidden } = parseProductCsv(csv);
  assert.equal(products.length, 2);
  assert.equal(products[0].sourceUrl, "/mug");
  assert.deepEqual(products[0].variants.map((v) => [v.options.Colour, v.unlimitedStock]), [["Blue", false], ["Green", true]]);
  assert.equal(products[0].variants[0].price.currency, "USD");
  assert.equal(products[1].handle, "plate");
  assert.equal(products[1].hidden, true);
  assert.equal(hidden, 1);
});

test("keeps at most 3 options (Shopify's limit)", () => {
  const header = "Title,Product URL,Price," + [1, 2, 3, 4].map((n) => `Option Name ${n},Option Value ${n}`).join(",");
  const { products } = parseProductCsv(`${header}\nTee,tee,10,A,1,B,2,C,3,D,4\n`);
  assert.deepEqual(products[0].optionNames, ["A", "B", "C"]);
  assert.deepEqual(products[0].variants[0].options, { A: "1", B: "2", C: "3" });
});

test("rejects files that are not a product export", () => {
  for (const bad of ["", "just one line", "Order ID,Email\n1,a@b.c", "Title,Price\n,\n"]) {
    assert.throws(() => parseProductCsv(bad), (error: unknown) => error instanceof CsvError && error.code === "invalid_csv");
  }
});
