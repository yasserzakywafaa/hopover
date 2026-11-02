/**
 * Squarespace product CSV export (Products panel → Export all; every plan,
 * hidden products included) → snapshot products for the paid full move.
 *
 * Format (Squarespace "Importing products from a .csv",
 * https://support.squarespace.com/hc/articles/115000378108, and Shopify's
 * "Migrating from Squarespace" column table,
 * https://help.shopify.com/manual/migrating-to-shopify/migrating-from-squarespace):
 * - File `SquarespaceProductDownload.csv`, physical and service products only
 *   (no download / gift-card products), up to 10,000 products.
 * - One row per variant. The first row of a product carries the product
 *   fields (Product Type, Product Page, Product URL, Title, Description,
 *   Categories, Tags, Visible, Hosted Image URLs); following rows carry
 *   only variant fields (SKU, Option Name/Value N, Price, Sale Price,
 *   On Sale, Stock, Weight, Length, Width, Height).
 * - Headers used here (matched case-insensitively, `[Non Editable]` and
 *   other bracketed notes ignored, unknown columns ignored):
 *   `Product ID [Non Editable]`, `Variant ID [Non Editable]`,
 *   `Product Type [Non Editable]` (Physical | Service), `Product Page`
 *   (store page slug), `Product URL` (slug), `Title`, `Description`, `SKU`,
 *   `Option Name 1..6`, `Option Value 1..6`, `Price`, `Sale Price`,
 *   `On Sale` (Yes/No), `Stock` (number or "unlimited"), `Categories`
 *   (comma-separated URL paths, e.g. "/clothing/blouses"), `Tags`
 *   (comma-separated), `Weight` (store unit), `Visible` (Yes/No),
 *   `Hosted Image URLs` (separated by spaces or line breaks).
 * - Not in the file: currency, weight unit, image alt text, variant images,
 *   reviews (pass `currency` / `weightUnit`; `mergeFullProducts` keeps the
 *   public read's alt text and reviews).
 */
import { ProductKind, SnapshotCollection, SnapshotProduct, SnapshotVariant } from "../../snapshot";
import { originalImageUrl, slugify } from "./html";

import type { FullProductsSource } from "./commerceApi";

export class CsvError extends Error {
  constructor(public readonly code: "invalid_csv", public readonly detail: string) {
    super(`${code}: ${detail}`);
    this.name = "CsvError";
  }
}

export interface ProductCsvOptions {
  /** ISO 4217; the export has no currency column. Default "USD". */
  currency?: string;
  /** The store's measurement standard (the export uses it for Weight). Default "kg". */
  weightUnit?: "kg" | "lb";
  /** Makes `sourceUrl` absolute (e.g. "https://shop.example.com"); otherwise it is a path. */
  siteUrl?: string;
}

/** RFC 4180 parser: quoted fields with commas, quotes ("") and newlines; CRLF/LF/CR. */
export const parseCsvRows = (input: string, delimiter = ","): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let i = 0;
  const endField = () => {
    row.push(field);
    field = "";
  };
  const endRow = () => {
    endField();
    rows.push(row);
    row = [];
  };
  while (i < input.length) {
    const c = input[i];
    if (quoted) {
      if (c === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        quoted = false;
      } else field += c;
      i++;
      continue;
    }
    if (c === '"' && field.trim() === "") {
      field = "";
      quoted = true;
    } else if (c === delimiter) endField();
    else if (c === "\r" || c === "\n") {
      endRow();
      if (c === "\r" && input[i + 1] === "\n") i++;
    } else field += c;
    i++;
  }
  if (quoted) throw new CsvError("invalid_csv", "unterminated quoted field");
  if (field !== "" || row.length) endRow();
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
};

/** "Product ID [Non Editable]" → "product id". */
const normalizeHeader = (header: string) =>
  header
    .replace(/\[[^\]]*\]|\([^)]*\)/g, " ")
    .replace(/[^a-z0-9]+/gi, " ")
    .trim()
    .toLowerCase();

const yes = (value: string) => /^(yes|y|true|1|visible)$/i.test(value.trim());
const no = (value: string) => /^(no|n|false|0|hidden)$/i.test(value.trim());

/** "$1,234.50", "1.234,50 €", "29" → number; undefined when empty or unreadable. */
export const parsePrice = (raw: string): number | undefined => {
  let value = raw.replace(/[^\d.,-]/g, "");
  if (!value || !/\d/.test(value)) return undefined;
  const lastComma = value.lastIndexOf(",");
  const lastDot = value.lastIndexOf(".");
  if (lastComma > lastDot) {
    // Comma is the decimal separator when followed by 1–2 digits ("12,50"), else a thousands one.
    value = /,\d{1,2}$/.test(value) ? value.replace(/\./g, "").replace(",", ".") : value.replace(/,/g, "");
  } else value = value.replace(/,/g, "");
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
};

const KIND: Record<string, ProductKind> = {
  physical: "physical",
  service: "service",
  digital: "digital",
  download: "digital",
  "gift card": "gift_card",
  giftcard: "gift_card",
  gift_card: "gift_card",
};

const humanize = (slug: string) =>
  slug
    .split("-")
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");

const splitList = (value: string) =>
  value
    .split(/[,\n]/)
    .map((item) => item.trim())
    .filter(Boolean);

/** A category cell entry: "/clothing/blouses" → { handle: "blouses", title: "Blouses" }; a plain title is slugified. */
interface CsvCategory {
  handle: string;
  title: string;
  /** Category path as exported ("/clothing/blouses"), or "/<handle>" for a plain title. */
  path: string;
}

const categoryOf = (entry: string): CsvCategory | undefined => {
  if (entry.includes("/")) {
    const last = entry.split("/").filter(Boolean).pop();
    if (!last) return undefined;
    let slug = last;
    try {
      slug = decodeURIComponent(last);
    } catch {
      // keep as is
    }
    const handle = slugify(slug);
    return handle ? { handle, title: humanize(handle), path: "/" + entry.split("/").filter(Boolean).join("/") } : undefined;
  }
  const handle = slugify(entry);
  return handle ? { handle, title: entry, path: `/${handle}` } : undefined;
};

const detectDelimiter = (firstLine: string) => {
  const counts = [",", ";", "\t"].map((d) => [d, firstLine.split(d).length - 1] as const);
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][1] > 0 ? counts[0][0] : ",";
};

/**
 * Parses a Squarespace product CSV export. Hidden products are kept and
 * marked `hidden: true`. Collections come from the Categories column
 * (handle = slug of the category's last path segment). Throws
 * `CsvError("invalid_csv", detail)` when the file is not a product export.
 */
export const parseProductCsv = (csvText: string, options: ProductCsvOptions = {}): FullProductsSource => {
  if (typeof csvText !== "string" || !csvText.trim()) throw new CsvError("invalid_csv", "empty file");
  const text = csvText.replace(/^﻿/, "");
  const firstLine = text.slice(0, text.search(/\r|\n/) === -1 ? undefined : text.search(/\r|\n/));
  const rows = parseCsvRows(text, detectDelimiter(firstLine));
  if (rows.length < 2) throw new CsvError("invalid_csv", "no product rows");

  const headers = rows[0].map(normalizeHeader);
  const col = (...names: string[]) => {
    for (const name of names) {
      const index = headers.indexOf(name);
      if (index !== -1) return index;
    }
    return -1;
  };
  const columns = {
    productId: col("product id"),
    variantId: col("variant id"),
    type: col("product type"),
    page: col("product page"),
    url: col("product url", "url", "url slug"),
    title: col("title", "product title", "name"),
    description: col("description"),
    sku: col("sku"),
    price: col("price"),
    salePrice: col("sale price"),
    onSale: col("on sale"),
    stock: col("stock", "inventory", "quantity"),
    categories: col("categories", "category"),
    tags: col("tags"),
    weight: col("weight"),
    visible: col("visible", "visibility"),
    images: col("hosted image urls", "image urls", "images"),
  };
  if (columns.title === -1 || (columns.price === -1 && columns.sku === -1)) {
    throw new CsvError("invalid_csv", "missing Title and Price/SKU columns: not a Squarespace product export");
  }
  const optionColumns: { name: number; value: number }[] = [];
  for (let n = 1; n <= 10; n++) {
    const name = col(`option name ${n}`);
    const value = col(`option value ${n}`);
    if (name !== -1 && value !== -1) optionColumns.push({ name, value });
  }

  const currency = (options.currency || "USD").toUpperCase();
  const toKg = options.weightUnit === "lb" ? 0.45359237 : 1;
  const cell = (row: string[], index: number) => (index === -1 ? "" : (row[index] ?? "").trim());
  const rawCell = (row: string[], index: number) => (index === -1 ? "" : row[index] ?? "");

  const products: SnapshotProduct[] = [];
  const categoriesByProduct = new Map<SnapshotProduct, CsvCategory[]>();
  let current: SnapshotProduct | undefined;
  let currentId = "";

  rows.slice(1).forEach((row, index) => {
    const productId = cell(row, columns.productId);
    const title = cell(row, columns.title);
    const slug = cell(row, columns.url);
    const startsProduct = productId ? productId !== currentId || !current : Boolean(title || slug) || !current;
    if (startsProduct) {
      if (!title && !slug) throw new CsvError("invalid_csv", `row ${index + 2}: a product row needs a Title or Product URL`);
      const handle = slugify(slug.split("/").filter(Boolean).pop() ?? "") || slugify(title) || `product-${index + 1}`;
      const page = cell(row, columns.page).replace(/^\/+|\/+$/g, "");
      const path = page ? `/${page}/${handle}` : `/${handle}`;
      const visible = cell(row, columns.visible);
      const description = rawCell(row, columns.description).trim();
      current = {
        sourceId: productId || handle,
        sourceUrl: options.siteUrl ? new URL(path, options.siteUrl).toString() : path,
        handle,
        title: title || humanize(handle),
        descriptionHtml: !description || /<[a-z][^>]*>/i.test(description) ? description : description.split(/\n\s*\n/).map((p) => `<p>${p.trim().replace(/\n/g, "<br>")}</p>`).join(""),
        kind: KIND[cell(row, columns.type).toLowerCase()] ?? "physical",
        images: [...new Set(rawCell(row, columns.images).split(/[\s,]+/).filter((url) => /^https?:\/\//i.test(url)))].map((url) => ({ url: originalImageUrl(url) })),
        variants: [],
        optionNames: [],
        categories: [],
        tags: [...new Set(splitList(rawCell(row, columns.tags)))],
        reviews: [],
        seo: {},
        ...(visible && no(visible) ? { hidden: true } : {}),
      };
      currentId = productId;
      const categories = splitList(rawCell(row, columns.categories))
        .map(categoryOf)
        .filter((c): c is CsvCategory => Boolean(c));
      const unique = [...new Map(categories.map((c) => [c.handle, c])).values()];
      current.categories = unique.map((c) => c.title);
      categoriesByProduct.set(current, unique);
      products.push(current);
    }
    const product = current!;

    const variantOptions: Record<string, string> = {};
    for (const { name, value } of optionColumns) {
      const optionName = cell(row, name);
      const optionValue = cell(row, value);
      if (!optionName || !optionValue) continue;
      if (!product.optionNames.includes(optionName)) {
        if (product.optionNames.length >= 3) continue; // Shopify allows 3 options.
        product.optionNames.push(optionName);
      }
      variantOptions[optionName] = optionValue;
    }

    const stockCell = cell(row, columns.stock);
    const unlimited = /^unlimited$|^∞$/i.test(stockCell);
    const stockNumber = unlimited || !stockCell ? undefined : parsePrice(stockCell);
    const stock = stockNumber === undefined ? undefined : Math.max(0, Math.round(stockNumber));
    const price = parsePrice(cell(row, columns.price));
    const salePrice = parsePrice(cell(row, columns.salePrice));
    const onSale = yes(cell(row, columns.onSale)) && salePrice !== undefined;
    const weight = parsePrice(cell(row, columns.weight));
    const sku = cell(row, columns.sku);
    // A product row with no variant data at all (e.g. options only on later rows) adds no variant.
    if (!startsProduct || price !== undefined || sku || Object.keys(variantOptions).length || stockCell) {
      const variant: SnapshotVariant = {
        sku: sku || undefined,
        options: variantOptions,
        price: { amount: price ?? product.variants[0]?.price.amount ?? 0, currency },
        salePrice: onSale ? { amount: salePrice!, currency } : undefined,
        onSale,
        soldOut: !unlimited && stock === 0,
        stock,
        unlimitedStock: stockCell ? unlimited : undefined,
        weightKg: weight && weight > 0 ? Math.round(weight * toKg * 1000) / 1000 : undefined,
        imageUrls: [],
      };
      product.variants.push(variant);
    }
  });

  for (const product of products) {
    if (!product.variants.length) product.variants.push({ options: {}, price: { amount: 0, currency }, onSale: false, soldOut: false, imageUrls: [] });
  }
  if (!products.length) throw new CsvError("invalid_csv", "no products found");

  const collections = new Map<string, SnapshotCollection>();
  for (const product of products) {
    for (const category of categoriesByProduct.get(product) ?? []) {
      const existing = collections.get(category.handle);
      if (existing) {
        if (!existing.productSourceIds.includes(product.sourceId)) existing.productSourceIds.push(product.sourceId);
      } else {
        const path = category.path;
        collections.set(category.handle, {
          sourceUrl: options.siteUrl ? new URL(path, options.siteUrl).toString() : path,
          handle: category.handle,
          title: category.title,
          productSourceIds: [product.sourceId],
        });
      }
    }
  }

  return { products, collections: [...collections.values()], hidden: products.filter((p) => p.hidden).length };
};
