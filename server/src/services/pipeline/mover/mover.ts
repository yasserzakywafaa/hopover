import { COLLECTION_REF, IMAGE_REF } from "../designer/dawnTheme";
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

export const productInput = (product: SnapshotProduct, locationId?: string) => {
  // Shopify needs at least one option; a single-variant product uses Title / Default Title.
  const optionNames = product.optionNames.length ? product.optionNames.slice(0, 3) : ["Title"];
  const variants = (product.variants.length ? product.variants : [{ options: {}, price: { amount: 0, currency: "USD" }, onSale: false, soldOut: false, imageUrls: [] } as any])
    .slice(0, 100)
    .map((v: SnapshotProduct["variants"][number]) => {
      const optionValues = optionNames.map((name) => ({
        optionName: name,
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
    productOptions: optionNames.map((name) => ({ name, values: [...(values.get(name) ?? [])].map((value) => ({ name: value })) })),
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
) => {
  const ids = new Map<string, string>(); // sourceId → Shopify product id
  const products = snapshot.products.filter((p) => p.kind !== "gift_card");
  for (const [index, product] of products.entries()) {
    await progress(index, products.length, `shopifyProducts:${index + 1}/${products.length}`);
    const data = await shopifyGql(shop, PRODUCT_SET, { input: productInput(product, ctx.locationId), identifier: { handle: product.handle } });
    assertNoUserErrors(`productSet ${product.handle}`, data.productSet.userErrors);
    const id = data.productSet.product.id as string;
    ids.set(product.sourceId, id);
    if (ctx.onlineStoreId) {
      const pub = await shopifyGql(shop, PUBLISH, { id, input: [{ publicationId: ctx.onlineStoreId }] });
      assertNoUserErrors(`publish ${product.handle}`, pub.publishablePublish.userErrors);
    }
  }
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
        { input: { title: collection.title, handle: collection.handle, products: members } },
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
  for (const url of urls) {
    try {
      const created = await shopifyGql(
        shop,
        `mutation ($files: [FileCreateInput!]!) { fileCreate(files: $files) { files { id } userErrors { field message } } }`,
        { files: [{ originalSource: publicUrl(url, moveId), contentType: "IMAGE" }] },
      );
      assertNoUserErrors("fileCreate", created.fileCreate.userErrors);
      const id = created.fileCreate.files[0].id;
      for (let i = 0; i < 20; i++) {
        const node = await shopifyGql(shop, `query ($id: ID!) { node(id: $id) { ... on MediaImage { fileStatus image { url } } } }`, { id });
        if (node.node?.fileStatus === "READY" && node.node.image?.url) {
          const file = new URL(node.node.image.url).pathname.split("/").pop();
          map.set(url, `shopify://shop_images/${file}`);
          break;
        }
        if (node.node?.fileStatus === "FAILED") break;
        await sleep(1500);
      }
    } catch (error) {
      log("theme image skipped", { url, error: (error as Error).message });
    }
  }
  return map;
};

export const resolveRefs = (value: unknown, images: Map<string, string>): unknown => {
  if (typeof value === "string") {
    if (value.startsWith(IMAGE_REF)) return images.get(value.slice(IMAGE_REF.length)) ?? "";
    if (value.startsWith(COLLECTION_REF)) return value.slice(COLLECTION_REF.length);
    return value;
  }
  if (Array.isArray(value)) return value.map((v) => resolveRefs(v, images));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolveRefs(v, images)]));
  return value;
};

/** Theme files with image and collection placeholders resolved (images uploaded to Shopify Files). */
const buildThemeFiles = async (shop: string, prefix: string, moveId: string, log: Log) => {
  const manifest = await getJson<{ files: string[]; images: string[] }>(`${prefix}/theme/manifest.json`);
  const images = await uploadThemeImages(shop, manifest.images, moveId, log);
  const files: Record<string, string> = {};
  for (const path of manifest.files) {
    files[path] = JSON.stringify(resolveRefs(await getJson(`${prefix}/theme/${path}`), images), null, 2);
  }
  return { files, images: images.size };
};

export const moveTheme = async (shop: string, prefix: string, moveId: string, themeName: string, log: Log, heartbeat?: () => Promise<void>) => {
  const { files, images } = await buildThemeFiles(shop, prefix, moveId, log);

  // Preferred: Theme Access password + Shopify CLI (no exemption needed).
  const password = themeAccessPassword(shop);
  if (password) {
    const themeId = await pushThemeWithCli(shop, password, themeName.slice(0, 50), files, heartbeat);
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
  const published = await shopifyGql(shop, `mutation ($id: ID!) { themePublish(id: $id) { theme { id } userErrors { field message } } }`, { id: themeId });
  assertNoUserErrors("themePublish", published.themePublish.userErrors);
  log("theme published", { themeId, via: "admin-api", files: Object.keys(files).length, images });
  return themeId;
};
