import { COLLECTION_REF, FEATURED_COLLECTION, IMAGE_REF, PageTemplate } from "../designer/dawnTheme";
import { ShopifyError, assertNoUserErrors, getAccessToken, shopifyGql } from "../../shopify/shopifyClient";
import { Snapshot, SnapshotProduct } from "../snapshot";

import CONFIG from "../../../config";
import { OBJECT_URL_PREFIX } from "../designer/capture";
import { getJson } from "../../storage/objectStore";
import { isContactPage } from "./links";
import { pushThemeWithCli, themeAccessPassword } from "../../shopify/themeCli";

type Log = (message: string, extra?: Record<string, unknown>) => void;
type Progress = (done: number, total: number, label?: string) => Promise<void>;

/** Scopes the Mover needs (Dev Dashboard → app → Versions → Scopes). */
export const REQUIRED_SCOPES = [
  "write_products",
  "write_inventory",
  "read_locations",
  "write_publications",
  "write_files",
  "write_content",
  "write_themes",
  "write_online_store_navigation", // menus + URL redirects
];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------- 1. Connect ----------

export const connect = async (shop: string, log: Log) => {
  const { scopes } = await getAccessToken(shop);
  const data = await shopifyGql(
    shop,
    `{ shop { name myshopifyDomain currencyCode }
       locations(first: 1) { nodes { id name } }
       publications(first: 20) { nodes { id name } } }`,
  );
  const missing = REQUIRED_SCOPES.filter((s) => !scopes.includes(s) && !(s.startsWith("read_") && scopes.includes(s.replace("read_", "write_"))));
  log("connected", { shop: data.shop.myshopifyDomain, name: data.shop.name, currency: data.shop.currencyCode, scopes });
  const onlineStore = data.publications.nodes.find((p: any) => /online store/i.test(p.name));
  return {
    missing,
    currency: data.shop.currencyCode as string,
    locationId: data.locations.nodes[0]?.id as string | undefined,
    onlineStoreId: onlineStore?.id as string | undefined,
  };
};

// ---------- 2. Products ----------

const PRODUCT_SET = `mutation ($input: ProductSetInput!, $identifier: ProductSetIdentifiers) {
  productSet(input: $input, identifier: $identifier, synchronous: true) {
    product { id handle }
    userErrors { field message code }
  }
}`;

const PUBLISH = `mutation ($id: ID!, $input: [PublicationInput!]!) {
  publishablePublish(id: $id, input: $input) { userErrors { field message } }
}`;

/** Shopify rejects option names containing " / " (it uses that to join option values). */
export const optionLabel = (name: string) => name.replace(/\s*\/\s*/g, " - ").trim().slice(0, 255) || "Option";

export const productInput = (product: SnapshotProduct, locationId?: string) => {
  // Shopify needs at least one option; a single-variant product uses Title / Default Title.
  const optionNames = product.optionNames.length ? product.optionNames.slice(0, 3) : ["Title"];
  const variants = (product.variants.length ? product.variants : [{ options: {}, price: { amount: 0, currency: "USD" }, onSale: false, soldOut: false, imageUrls: [] } as any])
    .slice(0, 100)
    .map((v: SnapshotProduct["variants"][number]) => {
      const optionValues = optionNames.map((name) => ({
        optionName: optionLabel(name),
        name: name === "Title" && !product.optionNames.length ? "Default Title" : String(v.options[name] ?? "Default"),
      }));
      const price = v.onSale && v.salePrice ? v.salePrice.amount : v.price.amount;
      return {
        optionValues,
        price: String(price),
        ...(v.onSale && v.salePrice && { compareAtPrice: String(v.price.amount) }),
        inventoryItem: {
          ...(v.sku && { sku: v.sku }),
          tracked: !v.unlimitedStock && v.stock !== undefined,
          ...(v.weightKg && { measurement: { weight: { value: v.weightKg, unit: "KILOGRAMS" } } }),
        },
        ...(locationId && !v.unlimitedStock && v.stock !== undefined && {
          inventoryQuantities: [{ locationId, name: "available", quantity: Math.max(0, Math.round(v.stock)) }],
        }),
      };
    });
  const values = new Map<string, Set<string>>();
  for (const variant of variants) for (const ov of variant.optionValues) values.set(ov.optionName, (values.get(ov.optionName) ?? new Set()).add(ov.name));

  return {
    title: product.title,
    handle: product.handle,
    descriptionHtml: product.descriptionHtml,
    status: "ACTIVE",
    tags: product.tags.slice(0, 250),
    ...(product.seo.title || product.seo.description ? { seo: { title: product.seo.title, description: product.seo.description } } : {}),
    productOptions: optionNames.map((name) => ({ name: optionLabel(name), values: [...(values.get(optionLabel(name)) ?? [])].map((value) => ({ name: value })) })),
    variants,
    files: product.images.slice(0, 20).map((image) => ({ originalSource: image.url, alt: image.alt ?? "", contentType: "IMAGE" })),
  };
};

export const moveProducts = async (
  shop: string,
  snapshot: Snapshot,
  ctx: { locationId?: string; onlineStoreId?: string },
  log: Log,
  progress: Progress,
  onMoved?: (product: Snapshot["products"][number]) => Promise<unknown> | void,
  /** Products written at once; Shopify's cost limits are fine with a few in flight. */
  concurrency = 3,
) => {
  const ids = new Map<string, string>(); // sourceId → Shopify product id
  const products = snapshot.products.filter((p) => p.kind !== "gift_card");
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < products.length) {
      const product = products[next++];
      const data = await shopifyGql(shop, PRODUCT_SET, { input: productInput(product, ctx.locationId), identifier: { handle: product.handle } });
      assertNoUserErrors(`productSet ${product.handle}`, data.productSet.userErrors);
      const id = data.productSet.product.id as string;
      ids.set(product.sourceId, id);
      if (ctx.onlineStoreId) {
        const pub = await shopifyGql(shop, PUBLISH, { id, input: [{ publicationId: ctx.onlineStoreId }] });
        assertNoUserErrors(`publish ${product.handle}`, pub.publishablePublish.userErrors);
      }
      done++;
      await progress(done, products.length, `shopifyProducts:${done}/${products.length}`);
      await onMoved?.(product);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, products.length) }, worker));
  log("products moved", { count: ids.size });
  return ids;
};

// ---------- 3. Collections ----------

/** Returns collection handle → Shopify id. */
export const moveCollections = async (shop: string, snapshot: Snapshot, productIds: Map<string, string>, onlineStoreId: string | undefined, log: Log) => {
  const ids = new Map<string, string>();
  for (const collection of snapshot.collections) {
    const members = collection.productSourceIds.map((id) => productIds.get(id)).filter(Boolean) as string[];
    const found = await shopifyGql(shop, `query ($q: String!) { collections(first: 1, query: $q) { nodes { id } } }`, { q: `handle:${collection.handle}` });
    let id = found.collections.nodes[0]?.id as string | undefined;
    if (!id) {
      const created = await shopifyGql(
        shop,
        `mutation ($input: CollectionInput!) { collectionCreate(input: $input) { collection { id } userErrors { field message } } }`,
        // Manual order: the products appear as they did on the old site.
        { input: { title: collection.title, handle: collection.handle, products: members, sortOrder: "MANUAL" } },
      );
      assertNoUserErrors(`collectionCreate ${collection.handle}`, created.collectionCreate.userErrors);
      id = created.collectionCreate.collection.id as string;
    } else if (members.length) {
      const added = await shopifyGql(
        shop,
        `mutation ($id: ID!, $productIds: [ID!]!) { collectionAddProducts(id: $id, productIds: $productIds) { userErrors { field message } } }`,
        { id, productIds: members },
      );
      // "already in collection" is fine on a re-run.
      if (added.collectionAddProducts.userErrors?.length) log("collectionAddProducts notice", { errors: added.collectionAddProducts.userErrors });
    }
    if (members.length > 1) {
      // Keep the source order (Shopify does not take it from the create list).
      const sorted = await shopifyGql(
        shop,
        `mutation ($input: CollectionInput!) { collectionUpdate(input: $input) { userErrors { field message } } }`,
        { input: { id, sortOrder: "MANUAL" } },
      );
      if (sorted.collectionUpdate.userErrors?.length) log("collection sort notice", { errors: sorted.collectionUpdate.userErrors });
      const reordered = await shopifyGql(
        shop,
        `mutation ($id: ID!, $moves: [MoveInput!]!) { collectionReorderProducts(id: $id, moves: $moves) { job { id } userErrors { field message } } }`,
        { id, moves: members.map((productId, i) => ({ id: productId, newPosition: String(i) })) },
      );
      if (reordered.collectionReorderProducts.userErrors?.length) log("collection reorder notice", { errors: reordered.collectionReorderProducts.userErrors });
    }
    if (onlineStoreId) await shopifyGql(shop, PUBLISH, { id, input: [{ publicationId: onlineStoreId }] });
    ids.set(collection.handle, id);
  }
  log("collections moved", { count: ids.size });
  return ids;
};

// ---------- 4. Pages ----------

/** Returns page handle → Shopify id. */
export const movePages = async (shop: string, snapshot: Snapshot, log: Log) => {
  // Home and shop become the theme's index and collection templates; blog posts become
  // articles (blog.ts) and the contact page gets Dawn's contact template (collections.ts); the rest are pages.
  const pages = snapshot.pages.filter((p) => p.role !== "home" && p.role !== "shop" && p.role !== "blog_post" && p.role !== "product" && !isContactPage(p));
  const ids = new Map<string, string>();
  for (const page of pages) {
    const found = await shopifyGql(shop, `query ($q: String!) { pages(first: 1, query: $q) { nodes { id } } }`, { q: `handle:${page.handle}` });
    const input = { title: page.title, handle: page.handle, body: page.bodyHtml, isPublished: true };
    const existing = found.pages.nodes[0]?.id;
    const data = existing
      ? await shopifyGql(shop, `mutation ($id: ID!, $page: PageUpdateInput!) { pageUpdate(id: $id, page: $page) { page { id } userErrors { field message } } }`, { id: existing, page: input })
      : await shopifyGql(shop, `mutation ($page: PageCreateInput!) { pageCreate(page: $page) { page { id } userErrors { field message } } }`, { page: input });
    const result = data.pageUpdate ?? data.pageCreate;
    assertNoUserErrors(`page ${page.handle}`, result.userErrors);
    ids.set(page.handle, result.page.id as string);
  }
  log("pages moved", { count: pages.length });
  return ids;
};

// ---------- 5. Theme ----------

/** Public URL Shopify can fetch for an image ref (object:// = our own storage). */
const publicUrl = (url: string, moveId: string) =>
  url.startsWith(OBJECT_URL_PREFIX) ? `${CONFIG.SERVER_URL}/api/v1/assets/moves/${moveId}/logo.png` : url;

/** Uploads images to Shopify Files and returns source URL → "shopify://shop_images/<file>". */
const uploadThemeImages = async (shop: string, urls: string[], moveId: string, log: Log) => {
  const map = new Map<string, string>();
  const uploadOne = async (url: string) => {
    try {
      const created = await shopifyGql(
        shop,
        `mutation ($files: [FileCreateInput!]!) { fileCreate(files: $files) { files { id } userErrors { field message } } }`,
        { files: [{ originalSource: publicUrl(url, moveId), contentType: "IMAGE" }] },
      );
      assertNoUserErrors("fileCreate", created.fileCreate.userErrors);
      const id = created.fileCreate.files[0].id;
      for (let i = 0; i < 30; i++) {
        const node = await shopifyGql(shop, `query ($id: ID!) { node(id: $id) { ... on MediaImage { fileStatus image { url } } } }`, { id });
        if (node.node?.fileStatus === "READY" && node.node.image?.url) {
          const file = new URL(node.node.image.url).pathname.split("/").pop();
          map.set(url, `shopify://shop_images/${file}`);
          return;
        }
        if (node.node?.fileStatus === "FAILED") throw new Error("Shopify could not process the image");
        await sleep(1500);
      }
      throw new Error("timed out waiting for Shopify to process the image");
    } catch (error) {
      log("theme image skipped", { url, error: (error as Error).message });
    }
  };
  // A few at a time: Shopify processes uploads in parallel, the API cost stays low.
  const queue = [...urls];
  await Promise.all(
    Array.from({ length: Math.min(4, queue.length) }, async () => {
      for (let url = queue.shift(); url; url = queue.shift()) await uploadOne(url);
    }),
  );
  return map;
};

export const resolveRefs = (value: unknown, images: Map<string, string>, featuredHandle = "", mapUrl?: (url: string) => string): unknown => {
  if (typeof value === "string") {
    // Button and column links pointing at the old site → their Shopify path.
    if (mapUrl && /^https?:\/\//.test(value)) return mapUrl(value);
    if (value.startsWith(IMAGE_REF)) return images.get(value.slice(IMAGE_REF.length)) ?? "";
    if (value.startsWith(COLLECTION_REF)) {
      const handle = value.slice(COLLECTION_REF.length);
      return handle === FEATURED_COLLECTION ? featuredHandle : handle;
    }
    return value;
  }
  if (Array.isArray(value)) return value.map((v) => resolveRefs(v, images, featuredHandle, mapUrl));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolveRefs(v, images, featuredHandle, mapUrl)]));
  return value;
};

interface ThemeManifest {
  files: string[];
  images: string[];
  pageTemplates?: PageTemplate[];
}

/** Theme files with image and collection placeholders resolved (images uploaded to Shopify Files). */
const buildThemeFiles = async (shop: string, prefix: string, moveId: string, log: Log, featuredHandle: string, mapUrl?: (url: string) => string) => {
  const manifest = await getJson<ThemeManifest>(`${prefix}/theme/manifest.json`);
  const images = await uploadThemeImages(shop, manifest.images, moveId, log);
  const files: Record<string, string> = {};
  for (const path of manifest.files) {
    const content = await getJson<unknown>(`${prefix}/theme/${path}`);
    // JSON files are objects with refs to resolve; CSS and other assets are stored as plain strings.
    files[path] = path.endsWith(".json") ? JSON.stringify(resolveRefs(content, images, featuredHandle, mapUrl), null, 2) : String(content);
  }
  return { files, images: images.size };
};

/** Pages the Designer captured get their own template (templates/page.<suffix>.json). */
export const applyPageTemplates = async (shop: string, prefix: string, snapshot: Snapshot, log: Log) => {
  const manifest = await getJson<ThemeManifest>(`${prefix}/theme/manifest.json`);
  let count = 0;
  for (const template of manifest.pageTemplates ?? []) {
    const page = snapshot.pages.find((p) => p.sourceUrl.replace(/\/$/, "") === template.sourceUrl.replace(/\/$/, ""));
    if (!page || page.role === "home" || page.role === "shop") continue;
    const found = await shopifyGql(shop, `query ($q: String!) { pages(first: 1, query: $q) { nodes { id } } }`, { q: `handle:${page.handle}` });
    const id = found.pages.nodes[0]?.id;
    if (!id) continue;
    const data = await shopifyGql(
      shop,
      `mutation ($id: ID!, $page: PageUpdateInput!) { pageUpdate(id: $id, page: $page) { userErrors { field message } } }`,
      { id, page: { templateSuffix: template.suffix } },
    );
    assertNoUserErrors(`page template ${page.handle}`, data.pageUpdate.userErrors);
    count++;
  }
  log("page templates applied", { count });
  return count;
};

export const moveTheme = async (
  shop: string,
  prefix: string,
  moveId: string,
  themeName: string,
  log: Log,
  heartbeat?: () => Promise<void>,
  featuredHandle = "",
  mapUrl?: (url: string) => string,
  /** Merchant stores: their own Theme Access password (never our pool's), and no publish. */
  options: { publish?: boolean; themeAccessPassword?: string | null } = {},
) => {
  const publish = options.publish ?? true;
  const { files, images } = await buildThemeFiles(shop, prefix, moveId, log, featuredHandle, mapUrl);

  // Preferred: Theme Access password + Shopify CLI (no exemption needed).
  const password = options.themeAccessPassword === undefined ? themeAccessPassword(shop) : options.themeAccessPassword || undefined;
  if (password) {
    const themeId = await pushThemeWithCli(shop, password, themeName.slice(0, 50), files, heartbeat, publish);
    log("theme published", { themeId, via: "theme-access", files: Object.keys(files).length, images });
    return themeId;
  }

  // Fallback: Admin API (needs Shopify's theme-write exemption for this app).
  const created = await shopifyGql(
    shop,
    `mutation ($source: URL!, $name: String!) { themeCreate(source: $source, name: $name, role: UNPUBLISHED) { theme { id } userErrors { field message code } } }`,
    { source: `${CONFIG.SERVER_URL}/api/v1/assets/dawn.zip`, name: themeName.slice(0, 50) },
  );
  assertNoUserErrors("themeCreate", created.themeCreate.userErrors);
  const themeId = created.themeCreate.theme.id as string;
  for (let i = 0; i < 60; i++) {
    const t = await shopifyGql(shop, `query ($id: ID!) { theme(id: $id) { processing processingFailed } }`, { id: themeId });
    if (t.theme.processingFailed) throw new ShopifyError("Shopify could not process the Dawn theme ZIP");
    if (!t.theme.processing) break;
    await sleep(3000);
  }
  const upsert = await shopifyGql(
    shop,
    `mutation ($themeId: ID!, $files: [OnlineStoreThemeFilesUpsertFileInput!]!) {
       themeFilesUpsert(themeId: $themeId, files: $files) { upsertedThemeFiles { filename } userErrors { filename code message } }
     }`,
    { themeId, files: Object.entries(files).map(([filename, value]) => ({ filename, body: { type: "TEXT", value } })) },
  );
  assertNoUserErrors("themeFilesUpsert", upsert.themeFilesUpsert.userErrors);
  if (publish) {
    const published = await shopifyGql(shop, `mutation ($id: ID!) { themePublish(id: $id) { theme { id } userErrors { field message } } }`, { id: themeId });
    assertNoUserErrors("themePublish", published.themePublish.userErrors);
  }
  log("theme published", { themeId, via: "admin-api", files: Object.keys(files).length, images });
  return themeId;
};
