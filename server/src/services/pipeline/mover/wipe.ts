import { assertNoUserErrors, shopifyGql } from "../../shopify/shopifyClient";

import { cleanupOldThemes } from "./cleanup";

type Log = (message: string, extra?: Record<string, unknown>) => void;

/** Shopify's own menus: emptied, never deleted. */
const DEFAULT_MENUS = new Set(["main-menu", "footer"]);

/**
 * Deletes every node a list query returns, page by page, until none are left.
 * Deleted nodes drop out of the next page; an id seen twice means Shopify did
 * not delete it, so stop instead of looping.
 */
const deleteAll = async (
  shop: string,
  what: string,
  list: string,
  pick: (data: any) => { id: string }[],
  remove: (ids: string[]) => Promise<void>,
): Promise<number> => {
  const seen = new Set<string>();
  for (;;) {
    const ids = pick(await shopifyGql(shop, list)).map((n) => n.id).filter((id) => !seen.has(id));
    if (!ids.length) return seen.size;
    ids.forEach((id) => seen.add(id));
    await remove(ids);
    if (seen.size > 20_000) throw new Error(`${what}: still not empty after 20,000 deletes`);
  }
};

const one = (mutation: string, field: string, what: string, variable: (id: string) => Record<string, unknown>) => async (shop: string, ids: string[]) => {
  for (const id of ids) {
    const data = await shopifyGql(shop, mutation, variable(id));
    assertNoUserErrors(`${what} ${id}`, data[field].userErrors);
  }
};

/**
 * A pool store goes from one preview to the next: remove the previous
 * store's products, collections, pages, blogs, menus, redirects, files and
 * unpublished Hopover themes, so the new preview shows only its own store.
 */
export const wipePreviewStore = async (shop: string, log: Log) => {
  const counts: Record<string, number> = {};

  counts.products = await deleteAll(shop, "products", `{ products(first: 100) { nodes { id } } }`, (d) => d.products.nodes, (ids) =>
    one(`mutation ($id: ID!) { productDelete(input: { id: $id }) { deletedProductId userErrors { field message } } }`, "productDelete", "productDelete", (id) => ({ id }))(shop, ids),
  );
  counts.collections = await deleteAll(shop, "collections", `{ collections(first: 100) { nodes { id } } }`, (d) => d.collections.nodes, (ids) =>
    one(`mutation ($id: ID!) { collectionDelete(input: { id: $id }) { deletedCollectionId userErrors { field message } } }`, "collectionDelete", "collectionDelete", (id) => ({ id }))(shop, ids),
  );
  counts.pages = await deleteAll(shop, "pages", `{ pages(first: 100) { nodes { id } } }`, (d) => d.pages.nodes, (ids) =>
    one(`mutation ($id: ID!) { pageDelete(id: $id) { deletedPageId userErrors { field message } } }`, "pageDelete", "pageDelete", (id) => ({ id }))(shop, ids),
  );
  // Deleting a blog deletes its articles.
  counts.blogs = await deleteAll(shop, "blogs", `{ blogs(first: 100) { nodes { id } } }`, (d) => d.blogs.nodes, (ids) =>
    one(`mutation ($id: ID!) { blogDelete(id: $id) { deletedBlogId userErrors { field message } } }`, "blogDelete", "blogDelete", (id) => ({ id }))(shop, ids),
  );

  const menus = await shopifyGql(shop, `{ menus(first: 100) { nodes { id handle title } } }`);
  counts.menus = 0;
  for (const menu of menus.menus.nodes as { id: string; handle: string; title: string }[]) {
    if (DEFAULT_MENUS.has(menu.handle)) {
      const data = await shopifyGql(
        shop,
        `mutation ($id: ID!, $title: String!, $items: [MenuItemUpdateInput!]!) { menuUpdate(id: $id, title: $title, items: $items) { menu { id } userErrors { field message } } }`,
        { id: menu.id, title: menu.title, items: [] },
      );
      assertNoUserErrors(`menuUpdate ${menu.handle}`, data.menuUpdate.userErrors);
    } else {
      const data = await shopifyGql(shop, `mutation ($id: ID!) { menuDelete(id: $id) { deletedMenuId userErrors { field message } } }`, { id: menu.id });
      assertNoUserErrors(`menuDelete ${menu.handle}`, data.menuDelete.userErrors);
      counts.menus++;
    }
  }

  const redirects = await shopifyGql(shop, `mutation { urlRedirectBulkDeleteAll { job { id } userErrors { field message } } }`);
  assertNoUserErrors("urlRedirectBulkDeleteAll", redirects.urlRedirectBulkDeleteAll.userErrors);

  counts.files = await deleteAll(shop, "files", `{ files(first: 100) { nodes { id } } }`, (d) => d.files.nodes, async (ids) => {
    const data = await shopifyGql(shop, `mutation ($ids: [ID!]!) { fileDelete(fileIds: $ids) { deletedFileIds userErrors { field message } } }`, { ids });
    assertNoUserErrors("fileDelete", data.fileDelete.userErrors);
  });

  counts.themes = await cleanupOldThemes(shop, log, 0);
  log("preview store wiped", counts);
  return counts;
};
