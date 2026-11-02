import { applyPageTemplates, connect, moveCollections, movePages, moveProducts, moveTheme } from "../mover/mover";
import { devStores, isShopifyConfigured } from "../../shopify/shopifyClient";

import { PipelineStep } from "../types";
import { loadSnapshot } from "../designer/designer";

/**
 * Mover (brief §4): writes the snapshot and the Dawn theme into a Shopify
 * development store from the pool. Each phase is idempotent (upsert by
 * handle), so a retry after a crash or deploy is safe.
 */
export const moverStep: PipelineStep = {
  name: "mover",
  run: async ({ move, log, progress }) => {
    if (!isShopifyConfigured()) return { outcome: "blocked", reason: "SHOPIFY_CLIENT_ID / SHOPIFY_CLIENT_SECRET not set" };
    // Pool of one for now: every test move reuses the first dev store.
    const shop = move.shopify?.storeDomain ?? devStores()[0];
    if (!shop) return { outcome: "blocked", reason: "SHOPIFY_DEV_STORES is empty: create a dev store and add its domain" };
    if (!move.snapshotKey) return { outcome: "blocked", reason: "No snapshot from the Reader" };

    const snapshot = await loadSnapshot(move.snapshotKey);
    const prefix = `moves/${move._id.toHexString()}`;
    const total = snapshot.products.length + 4;

    await progress(0, total, "shopifyConnect");
    const ctx = await connect(shop, log);
    if (ctx.missing.length) {
      return { outcome: "blocked", reason: `The Shopify app is missing scopes: ${ctx.missing.join(", ")}. Add them in the Dev Dashboard (new version), then approve them on ${shop}.` };
    }

    const productIds = await moveProducts(shop, snapshot, ctx, log, (done, _t, label) => progress(1 + done, total, label));
    await progress(snapshot.products.length + 1, total, "shopifyCollections");
    await moveCollections(shop, snapshot, productIds, ctx.onlineStoreId, log);
    await progress(snapshot.products.length + 2, total, "shopifyPages");
    await movePages(shop, snapshot, log);

    await progress(snapshot.products.length + 3, total, "shopifyTheme");
    const notes = [...(move.designNotes ?? [])];
    let themeId: string | undefined;
    try {
      themeId = await moveTheme(shop, prefix, move._id.toHexString(), `Hopover · ${snapshot.site.title || "store"}`, log, () =>
        progress(snapshot.products.length + 3, total, "shopifyTheme"),
        snapshot.collections[0]?.handle ?? "",
      );
      await applyPageTemplates(shop, prefix, snapshot, log);
    } catch (error) {
      // Products are in; a theme failure (e.g. missing theme-write exemption) needs a person, but keep what worked.
      const message = (error as Error).message;
      log("theme failed", { error: message });
      return { outcome: "blocked", reason: `Products, collections and pages are in ${shop}, but the theme failed: ${message}` };
    }

    const password = process.env.SHOPIFY_DEV_STORE_PASSWORD ?? "";
    if (!password) notes.push("SHOPIFY_DEV_STORE_PASSWORD is not set: the merchant sees no storefront password.");
    return {
      outcome: "done",
      set: {
        shopify: { storeDomain: shop, previewPassword: password, themeId },
        designNotes: notes,
      },
    };
  },
};
