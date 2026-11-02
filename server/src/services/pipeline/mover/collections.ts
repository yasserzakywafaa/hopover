import { CONTACT_HANDLE, isContactPage } from "./links";
import { assertNoUserErrors, shopifyGql } from "../../shopify/shopifyClient";

import { Snapshot } from "../snapshot";
import { moveCollections } from "./mover";

type Log = (message: string, extra?: Record<string, unknown>) => void;

export const FEATURED_HANDLE = "featured";

/**
 * A collection the theme can always point "Featured products" at. When the
 * source had collections, the biggest one; otherwise a manual "featured"
 * collection with every moved product (idempotent by handle, published to the Online Store).
 */
export const ensureFeaturedCollection = async (
  shop: string,
  snapshot: Snapshot,
  productIds: Map<string, string>,
  onlineStoreId: string | undefined,
  log: Log,
  homeGrid?: { title: string; productUrls: string[] },
): Promise<{ handle: string; id?: string; fallback: boolean }> => {
  // The home page's own grid ("Best Sellers"): the same products, in the same order.
  const path = (url: string) => {
    try {
      return new URL(url).pathname.replace(/\/$/, "");
    } catch {
      return url;
    }
  };
  const gridIds = (homeGrid?.productUrls ?? [])
    .map((url) => snapshot.products.find((p) => path(p.sourceUrl) === path(url))?.sourceId)
    .filter((id): id is string => !!id && productIds.has(id));
  if (homeGrid && gridIds.length) {
    const handle = homeGrid.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || FEATURED_HANDLE;
    const grid = { sourceUrl: "", handle, title: homeGrid.title, productSourceIds: gridIds };
    const ids = await moveCollections(shop, { ...snapshot, collections: [grid] }, productIds, onlineStoreId, log);
    return { handle, id: ids.get(handle), fallback: false };
  }
  if (snapshot.collections.length) {
    const biggest = [...snapshot.collections].sort((a, b) => b.productSourceIds.length - a.productSourceIds.length)[0];
    return { handle: biggest.handle, fallback: false };
  }
  const title = snapshot.pages.find((p) => p.role === "shop")?.title?.trim() || "Featured";
  const featured = { sourceUrl: "", handle: FEATURED_HANDLE, title, productSourceIds: [...productIds.keys()] };
  const ids = await moveCollections(shop, { ...snapshot, collections: [featured] }, productIds, onlineStoreId, log);
  return { handle: FEATURED_HANDLE, id: ids.get(FEATURED_HANDLE), fallback: true };
};

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Body for the contact page: the source's contact page, else the site's contact details. Pure. */
export const contactBody = (snapshot: Snapshot) => {
  const page = snapshot.pages.find(isContactPage);
  if (page?.bodyHtml?.trim()) return page.bodyHtml;
  const c = snapshot.site.contact ?? {};
  return [
    c.address && `<p>${escapeHtml(c.address).replace(/\n/g, "<br>")}</p>`,
    c.phone && `<p><a href="tel:${escapeHtml(c.phone.replace(/[^\d+]/g, ""))}">${escapeHtml(c.phone)}</a></p>`,
    c.email && `<p><a href="mailto:${escapeHtml(c.email)}">${escapeHtml(c.email)}</a></p>`,
  ]
    .filter(Boolean)
    .join("\n");
};

/** /pages/contact with Dawn's contact template (form). Upsert by handle; returns the page id. */
export const ensureContactPage = async (shop: string, snapshot: Snapshot, log: Log) => {
  const source = snapshot.pages.find(isContactPage);
  const input = { title: source?.title || "Contact", handle: CONTACT_HANDLE, body: contactBody(snapshot), templateSuffix: "contact", isPublished: true };
  const found = await shopifyGql(shop, `query ($q: String!) { pages(first: 5, query: $q) { nodes { id handle } } }`, { q: `handle:${CONTACT_HANDLE}` });
  const existing = found.pages.nodes.find((p: { handle: string }) => p.handle === CONTACT_HANDLE)?.id as string | undefined;
  const data = existing
    ? await shopifyGql(shop, `mutation ($id: ID!, $page: PageUpdateInput!) { pageUpdate(id: $id, page: $page) { page { id } userErrors { field message } } }`, { id: existing, page: input })
    : await shopifyGql(shop, `mutation ($page: PageCreateInput!) { pageCreate(page: $page) { page { id } userErrors { field message } } }`, { page: input });
  const result = data.pageUpdate ?? data.pageCreate;
  assertNoUserErrors("contact page", result.userErrors);
  log("contact page ready", { id: result.page.id });
  return result.page.id as string;
};
