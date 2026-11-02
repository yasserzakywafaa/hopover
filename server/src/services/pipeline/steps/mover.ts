import { applyPageTemplates, connect, moveCollections, movePages, moveProducts, moveTheme } from "../mover/mover";
import { createLinkMapper, emptyMovedIds } from "../mover/links";

/** Theme links: same-site URLs become Shopify paths, other sites stay as they are. */
const mapLinkHref = (snapshot: Parameters<typeof createLinkMapper>[0]) => {
  const map = createLinkMapper(snapshot);
  return (url: string) => map(url).href;
};
import { devStores, isShopifyConfigured, useStoreToken } from "../../shopify/shopifyClient";
import { decryptSecret } from "../../security/secretBox";
import { ensureContactPage, ensureFeaturedCollection } from "../mover/collections";

import { PipelineStep } from "../types";
import { getJson } from "../../storage/objectStore";
import { cleanupOldThemes } from "../mover/cleanup";
import { loadSnapshot } from "../designer/designer";
import { moveBlogs } from "../mover/blog";
import { moveMenus } from "../mover/menus";
import { moveRedirects } from "../mover/redirects";

/**
 * Mover (brief §4): writes the snapshot and the Dawn theme into a Shopify
 * development store from the pool. Each phase is idempotent (upsert by
 * handle), so a retry after a crash or deploy is safe.
 */
export const moverStep: PipelineStep = {
  name: "mover",
  run: async ({ move, log, progress }) => {
    if (!isShopifyConfigured()) return { outcome: "blocked", reason: "SHOPIFY_CLIENT_ID / SHOPIFY_CLIENT_SECRET not set" };
    const full = move.phase === "full";
    // Preview: the dev store pool (one store for now). Full move: the merchant's own store.
    const shop = full ? move.target?.shop : move.shopify?.storeDomain ?? devStores()[0];
    if (!shop) return { outcome: "blocked", reason: full ? "The merchant's Shopify store is not connected" : "SHOPIFY_DEV_STORES is empty: create a dev store and add its domain" };
    if (full && move.target?.via === "oauth") {
      if (!move.target.accessTokenEnc) return { outcome: "blocked", reason: `No access token for ${shop}: the merchant should connect the store again` };
      useStoreToken(shop, decryptSecret(move.target.accessTokenEnc), move.target.scopes);
    }
    if (!move.snapshotKey) return { outcome: "blocked", reason: "No snapshot from the Reader" };

    const snapshot = await loadSnapshot(move.snapshotKey);
    const prefix = `moves/${move._id.toHexString()}`;
    const n = snapshot.products.length;
    const total = n + 7;

    await progress(0, total, "shopifyConnect");
    const ctx = await connect(shop, log);
    if (ctx.missing.length) {
      return { outcome: "blocked", reason: `The Shopify app is missing scopes: ${ctx.missing.join(", ")}. Add them in the Dev Dashboard (new version), then approve them on ${shop}.` };
    }

    const productIds = await moveProducts(shop, snapshot, ctx, log, (done, _t, label) => progress(1 + done, total, label));
    const ids = emptyMovedIds();
    for (const product of snapshot.products) {
      const id = productIds.get(product.sourceId);
      if (id) ids.products.set(product.handle, id);
    }

    await progress(n + 1, total, "shopifyCollections");
    for (const [handle, id] of await moveCollections(shop, snapshot, productIds, ctx.onlineStoreId, log)) ids.collections.set(handle, id);
    const manifest = await getJson<{ homeGrid?: { title: string; productUrls: string[] } }>(`${prefix}/theme/manifest.json`).catch(() => undefined);
    const featured = await ensureFeaturedCollection(shop, snapshot, productIds, ctx.onlineStoreId, log, manifest?.homeGrid);
    if (featured.id) ids.collections.set(featured.handle, featured.id);
    log("featured collection", { handle: featured.handle, fallback: featured.fallback });

    await progress(n + 2, total, "shopifyPages");
    for (const [handle, id] of await movePages(shop, snapshot, log)) ids.pages.set(handle, id);
    // Drop this step's own notes from an earlier run so a retry does not repeat them.
    const notes = (move.designNotes ?? []).filter((note) => !/^(Blog: |Menus: |Redirects: |(Contact page|Blog|Menus|Redirects|Old theme cleanup) failed: )/.test(note));
    // Blog, menus, contact page and redirects are worth having but must not cost the move: note failures and go on.
    const optional = async (what: string, run: () => Promise<void>) => {
      try {
        await run();
      } catch (error) {
        log(`${what} failed`, { error: (error as Error).message });
        notes.push(`${what} failed: ${(error as Error).message}`);
      }
    };
    await optional("Contact page", async () => {
      ids.pages.set("contact", await ensureContactPage(shop, snapshot, log));
    });

    await progress(n + 3, total, "shopifyBlog");
    await optional("Blog", async () => {
      const blog = await moveBlogs(shop, snapshot, log, () => progress(n + 3, total, "shopifyBlog"));
      blog.blogs.forEach((id, handle) => ids.blogs.set(handle, id));
      blog.articles.forEach((id, key) => ids.articles.set(key, id));
      if (blog.blogs.size) notes.push(`Blog: ${blog.articles.size} article${blog.articles.size === 1 ? "" : "s"} in ${blog.blogs.size} blog${blog.blogs.size === 1 ? "" : "s"}.`);
    });

    await progress(n + 4, total, "shopifyMenus");
    const unmappedNav = new Set<string>();
    await optional("Menus", async () => {
      const mapNav = createLinkMapper(snapshot, { onUnmapped: (url) => unmappedNav.add(url) });
      const menus = await moveMenus(shop, snapshot, mapNav, ids, log);
      if (unmappedNav.size) log("menu links with no Shopify page (sent to /)", { urls: [...unmappedNav] });
      notes.push(`Menus: ${menus.menus} (${menus.items} links${unmappedNav.size ? `, ${unmappedNav.size} pointing home because nothing was moved there` : ""}).`);
    });

    await progress(n + 5, total, "shopifyRedirects");
    await optional("Redirects", async () => {
      const r = await moveRedirects(shop, snapshot, createLinkMapper(snapshot), log);
      notes.push(`Redirects: ${r.created} created, ${r.existing} already there; ${r.unmapped} old URL${r.unmapped === 1 ? "" : "s"} with no Shopify page (not redirected).`);
    });

    await progress(n + 6, total, "shopifyTheme");
    // Only our own pool stores fill up with Hopover themes.
    if (!full) {
      await optional("Old theme cleanup", async () => {
        await cleanupOldThemes(shop, log);
      });
    }
    let themeId: string | undefined;
    try {
      themeId = await moveTheme(shop, prefix, move._id.toHexString(), `Hopover · ${snapshot.site.title || "store"}`, log, () =>
        progress(n + 6, total, "shopifyTheme"),
        featured.handle,
        mapLinkHref(snapshot),
        // Merchant store: only their own Theme Access password. A pool store standing in (tests) uses the pool's.
        full
          ? {
              publish: false,
              ...(move.target?.via === "oauth"
                ? { themeAccessPassword: move.target.themeAccessPasswordEnc ? decryptSecret(move.target.themeAccessPasswordEnc) : null }
                : {}),
            }
          : {},
      );
      await applyPageTemplates(shop, prefix, snapshot, log);
    } catch (error) {
      // Products are in; a theme failure (e.g. missing theme-write exemption) needs a person, but keep what worked.
      const message = (error as Error).message;
      log("theme failed", { error: message });
      return { outcome: "blocked", reason: `Products, collections and pages are in ${shop}, but the theme failed: ${message}` };
    }

    if (full) {
      return { outcome: "done", set: { target: { ...move.target!, themeId }, designNotes: notes } };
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
