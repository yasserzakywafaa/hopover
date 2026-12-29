import { applyPageTemplates, connect, moveCollections, movePages, moveProducts, moveTheme } from "../mover/mover";
import { createLinkMapper, emptyMovedIds } from "../mover/links";

/** Theme links: same-site URLs become Shopify paths, other sites stay as they are. */
const mapLinkHref = (snapshot: Parameters<typeof createLinkMapper>[0]) => {
  const map = createLinkMapper(snapshot);
  return (url: string) => map(url).href;
};
import { StoreDisconnectedError, merchantToken } from "../../shopify/merchantTokens";
import { devStores, getAccessToken, isShopifyConfigured, useTokenSource } from "../../shopify/shopifyClient";
import { storefrontPassword } from "../../shopify/storefrontPassword";
import { isTransientShopifyError } from "../../shopify/themeCli";
import { decryptSecret } from "../../security/secretBox";
import { ensureContactPage, ensureFeaturedCollection } from "../mover/collections";

import { PipelineStep } from "../types";
import { getJson } from "../../storage/objectStore";
import { cleanupOldThemes } from "../mover/cleanup";
import { loadSnapshot } from "../designer/designer";
import { moveBlogs } from "../mover/blog";
import { moveMenus } from "../mover/menus";
import { moveRedirects } from "../mover/redirects";
import { holdPreviewStore, leasePreviewStore, markStoreWiped } from "../../shopify/previewPool";
import { markPreviewsReplaced, pushLive, updateMove } from "../../moves/moveService";
import { wipePreviewStore } from "../mover/wipe";

/** A preview waits this long for a free pool store before a person is asked to look. */
const POOL_WAIT_LIMIT_MS = 6 * 3_600_000;

/**
 * Mover (brief §4): writes the snapshot and the Dawn theme into a Shopify
 * development store from the pool. Each phase is idempotent (upsert by
 * handle), so a retry after a crash or deploy is safe.
 */
export const moverStep: PipelineStep = {
  name: "mover",
  run: async ({ move, log, progress: report }) => {
    if (!isShopifyConfigured()) return { outcome: "blocked", reason: "SHOPIFY_CLIENT_ID / SHOPIFY_CLIENT_SECRET not set" };
    const full = move.phase === "full";
    if (!move.snapshotKey) return { outcome: "blocked", reason: "No snapshot from the Reader" };
    if (!full && !devStores().length) return { outcome: "blocked", reason: "SHOPIFY_DEV_STORES is empty: create a dev store and add its domain" };

    // Preview: lease a store from the pool (one preview per store). Full move: the merchant's own store.
    let shop: string | undefined;
    let needsWipe = false;
    if (full) {
      shop = move.target?.shop;
    } else {
      const lease = await leasePreviewStore(move._id);
      if ("wait" in lease) {
        const since = move.poolWaitSince ?? new Date();
        if (Date.now() - since.getTime() > POOL_WAIT_LIMIT_MS) {
          return { outcome: "blocked", reason: `No preview store free for ${POOL_WAIT_LIMIT_MS / 3_600_000} h: add dev stores to SHOPIFY_DEV_STORES` };
        }
        if (!move.poolWaitSince) await updateMove(move._id, { poolWaitSince: since });
        return { outcome: "wait", reason: "Every preview store is busy", retryInSeconds: 60, label: "waitingForStore" };
      }
      shop = lease.shop;
      needsWipe = lease.needsWipe;
      if (lease.evicted) log("took over a preview store", { shop, from: lease.evicted.toHexString() });
    }
    if (!shop) return { outcome: "blocked", reason: "The merchant's Shopify store is not connected" };
    if (full && move.target?.via === "oauth") {
      useTokenSource(shop, merchantToken);
      // Lost access stops the move here, before any work (see the orchestrator).
      await getAccessToken(shop);
    }
    const snapshot = await loadSnapshot(move.snapshotKey);
    const prefix = `moves/${move._id.toHexString()}`;
    const n = snapshot.products.length;
    const total = n + 7;

    // Every progress report also keeps the pool store busy (at most once a minute).
    let heldAt = 0;
    const progress = async (done: number, t: number, label?: string) => {
      if (!full && Date.now() - heldAt > 60_000) {
        heldAt = Date.now();
        if (!(await holdPreviewStore(shop!, move._id))) throw new Error(`Lost the preview store ${shop} to another move`);
      }
      await report(done, t, label);
    };

    // Live feed for the status page; never fails the move.
    const live = async (items: Parameters<typeof pushLive>[1]) => {
      await pushLive(move._id, items).catch(() => undefined);
    };
    const siteTitle = snapshot.site.title || "Your store";

    await progress(0, total, "shopifyConnect");
    const ctx = await connect(shop, log);
    if (ctx.missing.length) {
      return { outcome: "blocked", reason: `The Shopify app is missing scopes: ${ctx.missing.join(", ")}. Add them in the Dev Dashboard (new version), then approve them on ${shop}.` };
    }

    if (needsWipe) {
      await progress(0, total, "shopifyWipe");
      const replaced = await markPreviewsReplaced(shop, move._id);
      if (replaced.modifiedCount) log("older previews on this store marked as replaced", { count: replaced.modifiedCount });
      await wipePreviewStore(shop, log);
      await markStoreWiped(shop, move._id);
    }

    await live([{ kind: "store", title: siteTitle }]);
    const productIds = await moveProducts(shop, snapshot, ctx, log, (done, _t, label) => progress(1 + done, total, label), (product) =>
      live([{ kind: "product", title: product.title, imageUrl: product.images[0]?.url, price: product.variants[0]?.salePrice ?? product.variants[0]?.price }]),
    );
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
    if (snapshot.collections.length) await live(snapshot.collections.slice(0, 6).map((c) => ({ kind: "collection" as const, title: c.title })));
    log("featured collection", { handle: featured.handle, fallback: featured.fallback });

    // Drop this step's own notes from an earlier run so a retry does not repeat them.
    const notes = (move.designNotes ?? []).filter((note) => !/^(Blog: |Menus: |Redirects: |(Contact page|Blog|Menus|Redirects|Old theme cleanup) failed: )/.test(note));
    // Blog, menus, contact page and redirects are worth having but must not cost the move: note failures and go on.
    const optional = async (what: string, run: () => Promise<void>) => {
      try {
        await run();
      } catch (error) {
        if (error instanceof StoreDisconnectedError) throw error;
        log(`${what} failed`, { error: (error as Error).message });
        notes.push(`${what} failed: ${(error as Error).message}`);
      }
    };
    // Design next, so the store opens while pages, blog, menus and redirects fill in.
    await progress(n + 2, total, "shopifyTheme");
    // Only our own pool stores fill up with Hopover themes.
    if (!full) {
      await optional("Old theme cleanup", async () => {
        await cleanupOldThemes(shop, log);
      });
    }
    let themeId: string | undefined;
    try {
      themeId = await moveTheme(shop, prefix, move._id.toHexString(), `Hopover · ${snapshot.site.title || "store"}`, log, () =>
        progress(n + 2, total, "shopifyTheme"),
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
    } catch (error) {
      if (error instanceof StoreDisconnectedError) throw error;
      // Products are in; a theme failure (e.g. missing theme-write exemption) needs a person, but keep what worked.
      const message = (error as Error).message;
      log("theme failed", { error: message });
      // Shopify down for a moment even after the CLI's own retries: let the step retry (same store, idempotent) instead of calling a person.
      if (isTransientShopifyError(error)) throw error;
      return { outcome: "blocked", reason: `Products and collections are in ${shop}, but the theme failed: ${message}` };
    }
    await live([{ kind: "theme", title: siteTitle }]);
    const password = storefrontPassword(shop);
    // Preview: the store opens now; the status page says it is still filling up.
    if (!full) await updateMove(move._id, { shopify: { storeDomain: shop, previewPassword: password, themeId }, previewOpenedAt: new Date() });

    await progress(n + 3, total, "shopifyPages");
    for (const [handle, id] of await movePages(shop, snapshot, log)) ids.pages.set(handle, id);
    // The home page is not news on the feed (its title is usually just the shop name).
    const pageTitles = snapshot.pages.filter((p) => p.role !== "blog_post" && p.role !== "home" && p.title && p.title !== snapshot.site.title).map((p) => p.title);
    if (pageTitles.length) await live(pageTitles.slice(0, 8).map((title) => ({ kind: "page" as const, title })));
    await optional("Contact page", async () => {
      ids.pages.set("contact", await ensureContactPage(shop, snapshot, log));
    });

    await progress(n + 4, total, "shopifyBlog");
    await optional("Blog", async () => {
      const blog = await moveBlogs(shop, snapshot, log, () => progress(n + 4, total, "shopifyBlog"));
      blog.blogs.forEach((id, handle) => ids.blogs.set(handle, id));
      blog.articles.forEach((id, key) => ids.articles.set(key, id));
      if (blog.articles.size) await live([{ kind: "blog", title: `${blog.articles.size}` }]);
      if (blog.blogs.size) notes.push(`Blog: ${blog.articles.size} article${blog.articles.size === 1 ? "" : "s"} in ${blog.blogs.size} blog${blog.blogs.size === 1 ? "" : "s"}.`);
    });

    await progress(n + 5, total, "shopifyMenus");
    const unmappedNav = new Set<string>();
    await optional("Menus", async () => {
      const mapNav = createLinkMapper(snapshot, { onUnmapped: (url) => unmappedNav.add(url) });
      const menus = await moveMenus(shop, snapshot, mapNav, ids, log);
      if (unmappedNav.size) log("menu links with no Shopify page (sent to /)", { urls: [...unmappedNav] });
      notes.push(`Menus: ${menus.menus} (${menus.items} links${unmappedNav.size ? `, ${unmappedNav.size} pointing home because nothing was moved there` : ""}).`);
    });

    await progress(n + 6, total, "shopifyRedirects");
    await optional("Redirects", async () => {
      const r = await moveRedirects(shop, snapshot, createLinkMapper(snapshot), log);
      notes.push(`Redirects: ${r.created} created, ${r.existing} already there; ${r.unmapped} old URL${r.unmapped === 1 ? "" : "s"} with no Shopify page (not redirected).`);
    });

    // Page templates need the pages; a failure here is a theme problem: a person looks.
    try {
      await applyPageTemplates(shop, prefix, snapshot, log);
    } catch (error) {
      if (error instanceof StoreDisconnectedError) throw error;
      const message = (error as Error).message;
      log("page templates failed", { error: message });
      return { outcome: "blocked", reason: `Store is filled, but page templates failed on ${shop}: ${message}` };
    }

    if (full) {
      return { outcome: "done", set: { target: { ...move.target!, themeId }, designNotes: notes } };
    }

    if (!password) notes.push(`No storefront password set for ${shop} in SHOPIFY_DEV_STORE_PASSWORDS: the merchant sees no password.`);
    return {
      outcome: "done",
      set: {
        shopify: { storeDomain: shop, previewPassword: password, themeId },
        designNotes: notes,
        previewReplacedAt: undefined,
        poolWaitSince: undefined,
      },
    };
  },
};
