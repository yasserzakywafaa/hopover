/**
 * Squarespace Commerce API source for the paid full move: reads EVERY
 * product (hidden ones too) with exact stock, using a merchant's API key
 * (Settings → Advanced → Developer API Keys; Commerce Advanced plans) with
 * read permission on Products and Inventory.
 *
 * Docs (checked 2026-11-02):
 * - Making requests: https://developers.squarespace.com/commerce-apis/making-requests
 *   Every request needs `Authorization: Bearer <key>` and a `User-Agent`
 *   (requests without one are rejected; generic ones get stricter limits).
 * - Rate limits: https://developers.squarespace.com/commerce-apis/rate-limits
 *   300 requests/minute; over that → 429 with a one-minute cool-down.
 * - Errors: https://developers.squarespace.com/commerce-apis/responses-error-handling
 *   401 bad/missing key, 402 site expired, 403 key lacks the permission,
 *   404 API version not supported, 429 too many requests, 5xx → retry with backoff.
 *   Array fields may be `null` instead of `[]`.
 * - Products API v2 (current; v1.0/v1.1 are legacy):
 *   https://developers.squarespace.com/commerce-apis/products-overview
 *   https://developers.squarespace.com/commerce-apis/retrieve-all-products
 *   `GET https://api.squarespace.com/v2/commerce/products?cursor=…` (no `type`
 *   filter → all types). Up to 50 per page, ordered by `modifiedOn`.
 *   Response `{ products: Product[], pagination: { hasNextPage, nextPageCursor, nextPageUrl } }`.
 *   Product: `id`, `type` (PHYSICAL | SERVICE | GIFT_CARD | DIGITAL), `storePageId`,
 *   `name`, `description` (HTML), `url`, `urlSlug`, `isVisible`, `tags[]`,
 *   `seoOptions { title, description }`, `images[] { id, url, altText, orderIndex }`,
 *   `variantAttributes[]` (PHYSICAL/SERVICE), `variants[]`,
 *   DIGITAL only: `pricing { basePrice, salePrice, onSale }` (no variants), `digitalGood`.
 *   Variant: `id`, `sku`, `attributes { name: value }`, `image { url }`,
 *   `pricing { basePrice { currency, value }, salePrice { … }, onSale }`
 *   (GIFT_CARD: `basePrice` only), `stock { quantity, unlimited }` (PHYSICAL/SERVICE),
 *   `shippingMeasurements { weight { unit: KILOGRAM | POUND, value }, dimensions { … } }`.
 *   `currency` is documented as an ISO 4217 string ("USD") in examples and as
 *   `{ currencyCode, … }` in the schema: both are accepted.
 *   NOT available from the API: store-page categories ("Categories used by a
 *   Store Page to group products"). A product is not for sale when it is
 *   hidden (`isVisible: false`) OR its store page is disabled.
 * - Store pages (Website API, readable with the Products permission):
 *   https://developers.squarespace.com/commerce-apis/websites
 *   `GET https://api.squarespace.com/1.0/commerce/store_pages?cursor=…` →
 *   `{ storePages: [{ id, title, urlSlug, isEnabled }], pagination }`.
 * - Inventory API 1.0: https://developers.squarespace.com/commerce-apis/inventory-overview
 *   https://developers.squarespace.com/commerce-apis/inventory
 *   `GET https://api.squarespace.com/1.0/commerce/inventory?cursor=…` →
 *   `{ inventory: [{ variantId, sku, descriptor, quantity, isUnlimited }], pagination }`
 *   (physical and service variants only). Used to overwrite variant stock;
 *   skipped when the key lacks the Inventory permission (the Products API
 *   already carries `stock`).
 */
import { Money, ProductKind, SnapshotCollection, SnapshotImage, SnapshotProduct, SnapshotVariant } from "../../snapshot";
import { originalImageUrl, realAlt } from "./html";

import { handleFromUrl } from "./products";

export const COMMERCE_API_BASE = "https://api.squarespace.com";
export const COMMERCE_API_USER_AGENT = "HopoverBot/1.0 (+https://hopover.vercel.app)";

const PRODUCTS_PATH = "/v2/commerce/products";
const STORE_PAGES_PATH = "/1.0/commerce/store_pages";
const INVENTORY_PATH = "/1.0/commerce/inventory";

/** Stay under 300 requests/minute: at most one request every 250 ms. */
const MIN_INTERVAL_MS = 250;
/** The documented cool-down after a 429 when no Retry-After is sent. */
const RATE_LIMIT_COOLDOWN_MS = 60_000;
const MAX_RATE_LIMIT_RETRIES = 4;
const MAX_SERVER_RETRIES = 3;
const REQUEST_TIMEOUT_MS = 30_000;
/** Guard against a cursor that never ends (10,000 products = 200 pages). */
const MAX_PAGES = 1_000;

export type CommerceApiErrorCode = "invalid_api_key" | "api_not_available" | "rate_limited" | "upstream_error";

export class CommerceApiError extends Error {
  constructor(public readonly code: CommerceApiErrorCode, public readonly status?: number, detail?: string) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = "CommerceApiError";
  }
}

export interface CommerceApiProgress {
  step: "store_pages" | "products" | "inventory";
  /** Items read so far in this step. */
  read: number;
}

/** Test seams: the real `fetch` and `setTimeout` by default. */
export interface CommerceApiOptions {
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

export type CheckApiKeyResult =
  | { ok: true; productsInSource: number; hiddenProducts: number }
  | { ok: false; error: "invalid_api_key" | "api_not_available" };

export interface FullProductsSource {
  products: SnapshotProduct[];
  collections: SnapshotCollection[];
  /** Products not for sale on the source (see `SnapshotProduct.hidden`). */
  hidden: number;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Seconds or an HTTP date → milliseconds; undefined when absent or unreadable. */
export const retryAfterMs = (header: string | null): number | undefined => {
  if (!header) return undefined;
  const seconds = Number(header.trim());
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(header);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
};

const errorForStatus = (status: number, body: string): CommerceApiError => {
  const detail = body.slice(0, 300);
  if (status === 401 || status === 403) return new CommerceApiError("invalid_api_key", status, detail);
  if (status === 402 || status === 404) return new CommerceApiError("api_not_available", status, detail);
  return new CommerceApiError("upstream_error", status, detail);
};

/** One API client per run: paces requests, retries 429 (Retry-After) and 5xx. */
const client = (apiKey: string, options: CommerceApiOptions = {}) => {
  const doFetch = options.fetch ?? fetch;
  const sleep = options.sleep ?? defaultSleep;
  let lastRequestAt = 0;

  const get = async (path: string, query: Record<string, string | undefined> = {}): Promise<any> => {
    const url = new URL(path, COMMERCE_API_BASE);
    for (const [key, value] of Object.entries(query)) if (value) url.searchParams.set(key, value);
    let rateLimited = 0;
    let failures = 0;
    for (;;) {
      const wait = lastRequestAt + MIN_INTERVAL_MS - Date.now();
      if (wait > 0) await sleep(wait);
      lastRequestAt = Date.now();
      let response: Response;
      try {
        response = await doFetch(url.toString(), {
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "User-Agent": COMMERCE_API_USER_AGENT,
            Accept: "application/json",
          },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch (error) {
        if (++failures > MAX_SERVER_RETRIES) throw new CommerceApiError("upstream_error", undefined, String(error));
        await sleep(1000 * 2 ** (failures - 1));
        continue;
      }
      if (response.ok) return response.json();
      const body = await response.text().catch(() => "");
      if (response.status === 429) {
        if (++rateLimited > MAX_RATE_LIMIT_RETRIES) throw new CommerceApiError("rate_limited", 429, body.slice(0, 300));
        await sleep(retryAfterMs(response.headers.get("retry-after")) ?? RATE_LIMIT_COOLDOWN_MS);
        continue;
      }
      if (response.status >= 500 && ++failures <= MAX_SERVER_RETRIES) {
        await sleep(1000 * 2 ** (failures - 1));
        continue;
      }
      throw errorForStatus(response.status, body);
    }
  };

  /** Follows `pagination.nextPageCursor` until `hasNextPage` is false. */
  const all = async <T>(path: string, field: string, onPage?: (items: T[]) => void): Promise<T[]> => {
    const out: T[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < MAX_PAGES; page++) {
      const json = await get(path, { cursor });
      const items: T[] = Array.isArray(json?.[field]) ? json[field] : [];
      out.push(...items);
      onPage?.(out);
      const next = json?.pagination?.hasNextPage ? json.pagination.nextPageCursor : undefined;
      if (!next || next === cursor) break;
      cursor = next;
    }
    return out;
  };

  return { get, all };
};

interface ApiStorePage {
  id: string;
  title?: string;
  urlSlug?: string;
  isEnabled?: boolean;
}

interface ApiInventoryItem {
  variantId: string;
  quantity?: number;
  isUnlimited?: boolean;
}

/** Store pages; [] when the key cannot read them (they only refine `hidden` and collections). */
const readStorePages = async (api: ReturnType<typeof client>, onProgress?: (p: CommerceApiProgress) => void) => {
  try {
    return await api.all<ApiStorePage>(STORE_PAGES_PATH, "storePages", (items) => onProgress?.({ step: "store_pages", read: items.length }));
  } catch (error) {
    if (error instanceof CommerceApiError && (error.code === "invalid_api_key" || error.code === "api_not_available")) return [];
    throw error;
  }
};

const isHidden = (product: Record<string, any>, pages: Map<string, ApiStorePage>) =>
  product.isVisible === false || pages.get(product.storePageId)?.isEnabled === false;

const KIND: Record<string, ProductKind> = { PHYSICAL: "physical", SERVICE: "service", GIFT_CARD: "gift_card", DIGITAL: "digital" };
const POUND_IN_KG = 0.45359237;

const currencyCode = (currency: unknown, fallback: string): string => {
  if (typeof currency === "string" && currency) return currency.toUpperCase();
  if (currency && typeof currency === "object" && typeof (currency as any).currencyCode === "string") return (currency as any).currencyCode;
  return fallback;
};

const toMoney = (amount: any, fallbackCurrency: string): Money | undefined => {
  if (!amount || amount.value === undefined || amount.value === null) return undefined;
  const value = Number(amount.value);
  return Number.isFinite(value) ? { amount: value, currency: currencyCode(amount.currency, fallbackCurrency) } : undefined;
};

const weightKg = (weight: any): number | undefined => {
  const value = Number(weight?.value ?? 0);
  if (!(value > 0)) return undefined;
  const kg = String(weight?.unit ?? "KILOGRAM").toUpperCase() === "POUND" ? value * POUND_IN_KG : value;
  return Math.round(kg * 1000) / 1000;
};

/** Maps one Products API v2 product to the snapshot (stock from `variant.stock`). */
export const productFromApi = (
  product: Record<string, any>,
  siteUrl: string,
  storePages: Map<string, ApiStorePage> = new Map(),
): SnapshotProduct => {
  const page = storePages.get(product.storePageId);
  const fallbackPath = page?.urlSlug && product.urlSlug ? `/${page.urlSlug}/${product.urlSlug}` : `/${product.urlSlug ?? product.id}`;
  const sourceUrl = new URL(product.url || fallbackPath, siteUrl).toString();
  const rawVariants: Record<string, any>[] = Array.isArray(product.variants) ? product.variants : [];
  const fallbackCurrency = currencyCode(
    rawVariants[0]?.pricing?.basePrice?.currency ?? product.pricing?.basePrice?.currency,
    "USD",
  );

  const images: SnapshotImage[] = (Array.isArray(product.images) ? [...product.images] : [])
    .filter((image: any) => image?.url)
    .sort((a: any, b: any) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0))
    .map((image: any) => ({ url: originalImageUrl(image.url), alt: realAlt(image.altText) }));

  const declared: string[] = Array.isArray(product.variantAttributes) ? product.variantAttributes : [];
  const optionNames = (declared.length ? declared : [...new Set(rawVariants.flatMap((v) => Object.keys(v.attributes ?? {})))]).slice(0, 3);

  const variants: SnapshotVariant[] = rawVariants.map((v) => {
    const price = toMoney(v.pricing?.basePrice, fallbackCurrency) ?? { amount: 0, currency: fallbackCurrency };
    const onSale = Boolean(v.pricing?.onSale);
    const unlimited = Boolean(v.stock?.unlimited);
    const stock = typeof v.stock?.quantity === "number" ? v.stock.quantity : undefined;
    const options: Record<string, string> = {};
    for (const name of optionNames) if (v.attributes?.[name] !== undefined) options[name] = String(v.attributes[name]);
    return {
      sku: v.sku || undefined,
      options,
      price,
      salePrice: onSale ? toMoney(v.pricing?.salePrice, fallbackCurrency) : undefined,
      onSale,
      soldOut: !unlimited && stock !== undefined && stock <= 0,
      stock,
      unlimitedStock: v.stock ? unlimited : undefined,
      weightKg: weightKg(v.shippingMeasurements?.weight),
      imageUrls: v.image?.url ? [originalImageUrl(v.image.url)] : [],
    };
  });

  // DIGITAL products have no variants: pricing sits on the product.
  if (!variants.length) {
    const onSale = Boolean(product.pricing?.onSale);
    variants.push({
      options: {},
      price: toMoney(product.pricing?.basePrice, fallbackCurrency) ?? { amount: 0, currency: fallbackCurrency },
      salePrice: onSale ? toMoney(product.pricing?.salePrice, fallbackCurrency) : undefined,
      onSale,
      soldOut: false,
      imageUrls: [],
    });
  }

  const hidden = isHidden(product, storePages);
  return {
    sourceId: String(product.id),
    sourceUrl,
    handle: product.urlSlug ? String(product.urlSlug).toLowerCase() : handleFromUrl(sourceUrl),
    title: String(product.name ?? "").trim() || "Untitled product",
    descriptionHtml: product.description ?? "",
    kind: KIND[String(product.type ?? "").toUpperCase()] ?? "physical",
    images,
    variants,
    optionNames,
    // The API does not expose categories: `mergeFullProducts` keeps the public read's.
    categories: [],
    tags: Array.isArray(product.tags) ? product.tags.filter(Boolean) : [],
    reviews: [],
    seo: { title: product.seoOptions?.title || undefined, description: product.seoOptions?.description || undefined },
    ...(hidden ? { hidden: true } : {}),
  };
};

/**
 * One collection per store page when the site has several (the same rule as
 * the public read: handle = the store page's slug). The API has no categories.
 */
const storePageCollections = (
  products: SnapshotProduct[],
  rawProducts: Record<string, any>[],
  pages: ApiStorePage[],
  siteUrl: string,
): SnapshotCollection[] => {
  const withProducts = pages.filter((page) => page.urlSlug && rawProducts.some((p) => p.storePageId === page.id));
  if (withProducts.length < 2) return [];
  return withProducts.map((page) => ({
    sourceUrl: new URL(`/${page.urlSlug}`, siteUrl).toString(),
    handle: String(page.urlSlug).toLowerCase(),
    title: page.title || String(page.urlSlug),
    productSourceIds: rawProducts.filter((p) => p.storePageId === page.id).map((p) => String(p.id)).filter((id) => products.some((product) => product.sourceId === id)),
  }));
};

/**
 * Validates a merchant's key by reading the whole product list (no total is
 * exposed, so counting means paging). 401/403 → invalid_api_key (wrong key
 * or no Products permission); 402/404 → api_not_available (site expired or
 * API not offered). Rate limits and Squarespace outages throw CommerceApiError.
 */
export const checkApiKey = async (apiKey: string, options: CommerceApiOptions = {}): Promise<CheckApiKeyResult> => {
  if (!apiKey?.trim()) return { ok: false, error: "invalid_api_key" };
  const api = client(apiKey.trim(), options);
  try {
    const products = await api.all<Record<string, any>>(PRODUCTS_PATH, "products");
    const pages = new Map((await readStorePages(api)).map((page) => [page.id, page]));
    return {
      ok: true,
      productsInSource: products.length,
      hiddenProducts: products.filter((product) => isHidden(product, pages)).length,
    };
  } catch (error) {
    if (error instanceof CommerceApiError && (error.code === "invalid_api_key" || error.code === "api_not_available")) {
      return { ok: false, error: error.code };
    }
    throw error;
  }
};

/**
 * Reads every product (all types, hidden ones kept and marked), store pages
 * and inventory. `siteUrl` makes product URLs absolute when the API returns
 * them relative. Throws CommerceApiError.
 */
export const readProductsFromApi = async (
  apiKey: string,
  siteUrl: string,
  onProgress?: (progress: CommerceApiProgress) => void,
  options: CommerceApiOptions = {},
): Promise<FullProductsSource> => {
  const api = client(apiKey.trim(), options);
  const pages = await readStorePages(api, onProgress);
  const pageById = new Map(pages.map((page) => [page.id, page]));
  const raw = await api.all<Record<string, any>>(PRODUCTS_PATH, "products", (items) => onProgress?.({ step: "products", read: items.length }));

  // Same product twice (a cursor is dynamic: edits during the read move items).
  const seen = new Set<string>();
  const unique = raw.filter((product) => product?.id && !seen.has(product.id) && seen.add(product.id));
  const products = unique.map((product) => productFromApi(product, siteUrl, pageById));

  let inventory: ApiInventoryItem[] = [];
  try {
    inventory = await api.all<ApiInventoryItem>(INVENTORY_PATH, "inventory", (items) => onProgress?.({ step: "inventory", read: items.length }));
  } catch (error) {
    // No Inventory permission: the Products API's own `stock` stands.
    if (!(error instanceof CommerceApiError && error.code === "invalid_api_key")) throw error;
  }
  const stockById = new Map(inventory.map((item) => [item.variantId, item]));
  unique.forEach((product, index) => {
    (product.variants ?? []).forEach((v: any, i: number) => {
      const item = stockById.get(v.id);
      const variant = products[index].variants[i];
      if (!item || !variant) return;
      const unlimited = Boolean(item.isUnlimited);
      variant.unlimitedStock = unlimited;
      variant.stock = typeof item.quantity === "number" ? item.quantity : variant.stock;
      variant.soldOut = !unlimited && variant.stock !== undefined && variant.stock <= 0;
    });
  });

  return {
    products,
    collections: storePageCollections(products, unique, pages, siteUrl),
    hidden: products.filter((product) => product.hidden).length,
  };
};
