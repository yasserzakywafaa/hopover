import { LinkMapper, MovedIds } from "./links";
import { assertNoUserErrors, shopifyGql } from "../../shopify/shopifyClient";

import { Snapshot, SnapshotNavLink } from "../snapshot";

type Log = (message: string, extra?: Record<string, unknown>) => void;

export interface MenuItemInput {
  title: string;
  type: string;
  url?: string;
  resourceId?: string;
  items?: MenuItemInput[];
}

/** Shopify menus nest at most 3 levels. */
const MAX_DEPTH = 3;

/** A URL Shopify accepts for an HTTP item ("tel:(757) 677-6700" → "tel:7576776700"), or null to drop the item. */
export const menuUrl = (href: string): string | null => {
  if (!href || href === "#") return "/";
  if (/^tel:/i.test(href)) return `tel:${href.slice(4).replace(/[^\d+]/g, "")}`;
  if (/^mailto:/i.test(href)) return href.replace(/\s/g, "");
  if (/^(javascript|data):/i.test(href)) return null;
  try {
    return new URL(href, "https://x.invalid") && encodeURI(decodeURI(href));
  } catch {
    return null;
  }
};

/** Snapshot nav links → Shopify menu items (typed with resource ids when we moved the target). Pure. */
export const menuItems = (links: SnapshotNavLink[], mapLink: LinkMapper, ids: MovedIds, depth = 1): MenuItemInput[] =>
  links
    .map((link) => ({ link, target: mapLink(link.url) }))
    .filter(({ link, target }) => link.label?.trim() && menuUrl(target.href) !== null)
    .map(({ link, target }) => {
      const http = { type: "HTTP", url: menuUrl(target.href) ?? "/" };
      const resource = (type: string, id?: string) => (id ? { type, resourceId: id } : http);
      const typed =
        target.kind === "home" ? { type: "FRONTPAGE", url: "/" }
        : target.kind === "catalog" ? { type: "CATALOG", url: "/collections/all" }
        : target.kind === "collection" ? resource("COLLECTION", ids.collections.get(target.handle!))
        : target.kind === "product" ? resource("PRODUCT", ids.products.get(target.handle!))
        : target.kind === "page" || target.kind === "contact" ? resource("PAGE", ids.pages.get(target.handle!))
        : target.kind === "blog" ? resource("BLOG", ids.blogs.get(target.handle!))
        : target.kind === "article" ? resource("ARTICLE", ids.articles.get(`${target.blogHandle}/${target.handle}`))
        : http;
      const children = depth < MAX_DEPTH && link.children?.length ? menuItems(link.children, mapLink, ids, depth + 1) : [];
      return { title: link.label.trim().slice(0, 255), ...typed, ...(children.length && { items: children }) };
    });

const countItems = (items: MenuItemInput[]): number => items.reduce((n, item) => n + 1 + countItems(item.items ?? []), 0);

const MENU_FIELDS = `id handle title items { title type url resourceId }`;

/** Replaces (or creates) one menu by handle. `keep` picks existing top-level items to carry over. */
const upsertMenu = async (shop: string, handle: string, title: string, items: MenuItemInput[], keep?: (item: any) => boolean) => {
  const data = await shopifyGql(shop, `{ menus(first: 50) { nodes { ${MENU_FIELDS} } } }`);
  const existing = data.menus.nodes.find((m: { handle: string }) => m.handle === handle);
  const kept = existing && keep ? existing.items.filter(keep).map((i: any) => ({ title: i.title, type: i.type, ...(i.url && { url: i.url }), ...(i.resourceId && { resourceId: i.resourceId }) })) : [];
  const all = [...items, ...kept.filter((k: MenuItemInput) => !items.some((i) => i.url === k.url || (k.resourceId && i.resourceId === k.resourceId)))];
  if (existing) {
    const updated = await shopifyGql(
      shop,
      `mutation ($id: ID!, $title: String!, $handle: String, $items: [MenuItemUpdateInput!]!) {
         menuUpdate(id: $id, title: $title, handle: $handle, items: $items) { menu { id } userErrors { field message } }
       }`,
      { id: existing.id, title: existing.title || title, handle, items: all },
    );
    assertNoUserErrors(`menuUpdate ${handle}`, updated.menuUpdate.userErrors);
  } else {
    const created = await shopifyGql(
      shop,
      `mutation ($title: String!, $handle: String!, $items: [MenuItemCreateInput!]!) {
         menuCreate(title: $title, handle: $handle, items: $items) { menu { id } userErrors { field message } }
       }`,
      { title, handle, items: all },
    );
    assertNoUserErrors(`menuCreate ${handle}`, created.menuCreate.userErrors);
  }
  return countItems(all);
};

/** Shopify's legal links (e.g. "Your Privacy Choices") stay in the footer. */
const isLegalItem = (item: { type: string; url?: string }) => item.type === "SHOP_POLICY" || /\/pages\/data-sharing-opt-out/.test(item.url ?? "");

/** main-menu from the header nav, footer from the footer nav. Returns how many menus were written. */
export const moveMenus = async (shop: string, snapshot: Snapshot, mapLink: LinkMapper, ids: MovedIds, log: Log) => {
  let menus = 0;
  const counts: Record<string, number> = {};
  if (snapshot.navigation.header.length) {
    counts["main-menu"] = await upsertMenu(shop, "main-menu", "Main menu", menuItems(snapshot.navigation.header, mapLink, ids));
    menus++;
  }
  if (snapshot.navigation.footer.length) {
    counts.footer = await upsertMenu(shop, "footer", "Footer menu", menuItems(snapshot.navigation.footer, mapLink, ids), isLegalItem);
    menus++;
  }
  log("menus moved", counts);
  return { menus, items: Object.values(counts).reduce((a, b) => a + b, 0) };
};
