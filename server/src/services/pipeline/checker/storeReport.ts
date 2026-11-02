import { FullMoveReport } from "../../../models/types";
import { Snapshot } from "../snapshot";
import { createLinkMapper } from "../mover/links";
import { selectRedirects } from "../mover/redirects";
import { shopifyGql } from "../../shopify/shopifyClient";

type Log = (message: string, extra?: Record<string, unknown>) => void;

const numericId = (gid: string) => gid.replace(/\D/g, "");

/** Counts that Shopify can report; a field this API version lacks is skipped, not fatal. */
const count = async (shop: string, field: string, log: Log): Promise<number | undefined> => {
  try {
    const data = await shopifyGql(shop, `{ ${field} { count } }`);
    return data[field]?.count;
  } catch (error) {
    log("count unavailable", { field, error: (error as Error).message.slice(0, 160) });
    return undefined;
  }
};

/**
 * Full move Checker: re-reads the merchant's store and compares it with the
 * snapshot (every product by handle, pages, blog posts, menus, redirects).
 * The merchant's storefront is password-protected on a new store, so this
 * checks data, not pixels; the design was judged on the preview.
 */
export const buildStoreReport = async (
  shop: string,
  snapshot: Snapshot,
  themeId: string | undefined,
  productsInSource: number | undefined,
  log: Log,
): Promise<FullMoveReport> => {
  const mismatches: string[] = [];

  // Products by handle, 25 per request.
  // Gift cards are not moved on purpose (Shopify has its own); they are in the "not moved" notes.
  const handles = snapshot.products.filter((p) => p.kind !== "gift_card").map((p) => p.handle);
  let moved = 0;
  for (let i = 0; i < handles.length; i += 25) {
    const batch = handles.slice(i, i + 25);
    const query = `{ ${batch.map((h, j) => `p${j}: productByIdentifier(identifier: { handle: ${JSON.stringify(h)} }) { id }`).join(" ")} }`;
    const data = await shopifyGql(shop, query);
    batch.forEach((h, j) => {
      if (data[`p${j}`]?.id) moved++;
      else mismatches.push(`Product "${h}" is not in the store`);
    });
  }

  const pagesWanted = snapshot.pages.filter((p) => p.role !== "home" && p.role !== "shop" && p.role !== "blog_post" && p.role !== "product").length;
  const postsWanted = snapshot.pages.filter((p) => p.role === "blog_post").length;
  const pages = (await count(shop, "pagesCount", log)) ?? 0;
  const collections = (await count(shop, "collectionsCount", log)) ?? 0;
  const redirectsInStore = (await count(shop, "urlRedirectsCount", log)) ?? 0;

  let articles = 0;
  try {
    const data = await shopifyGql(shop, `{ articles(first: 250) { nodes { id } } }`);
    articles = data.articles.nodes.length;
  } catch (error) {
    log("articles unavailable", { error: (error as Error).message.slice(0, 160) });
  }
  let menus = 0;
  try {
    const data = await shopifyGql(shop, `{ menus(first: 25) { nodes { handle items { id } } } }`);
    menus = data.menus.nodes.filter((m: { handle: string; items: unknown[] }) => ["main-menu", "footer"].includes(m.handle) && m.items.length).length;
  } catch (error) {
    log("menus unavailable", { error: (error as Error).message.slice(0, 160) });
  }

  if (pages < pagesWanted) mismatches.push(`${pagesWanted - pages} page(s) missing`);
  if (articles < postsWanted) mismatches.push(`${postsWanted - articles} blog post(s) missing`);
  if (snapshot.navigation.header.length && menus === 0) mismatches.push("The main menu is empty");

  const plan = selectRedirects(snapshot, createLinkMapper(snapshot));
  if (redirectsInStore < plan.redirects.length) mismatches.push(`${plan.redirects.length - redirectsInStore} redirect(s) missing`);

  return {
    products: {
      inSource: productsInSource ?? snapshot.stats.productsFound ?? snapshot.products.length,
      moved,
      hidden: snapshot.products.filter((p) => (p as { hidden?: boolean }).hidden).length,
    },
    collections,
    pages,
    articles,
    menus,
    redirects: { created: Math.min(redirectsInStore, plan.redirects.length), existing: Math.max(0, redirectsInStore - plan.redirects.length), unmapped: plan.unmapped.length },
    theme: themeId
      ? {
          id: themeId,
          published: false,
          editorUrl: `https://${shop}/admin/themes/${numericId(themeId)}/editor`,
          previewUrl: `https://${shop}/?preview_theme_id=${numericId(themeId)}`,
        }
      : undefined,
    mismatches,
  };
};
