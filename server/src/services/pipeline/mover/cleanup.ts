import { assertNoUserErrors, shopifyGql } from "../../shopify/shopifyClient";
import { deleteThemesWithCli, themeAccessPassword } from "../../shopify/themeCli";

type Log = (message: string, extra?: Record<string, unknown>) => void;

export const HOPOVER_THEME_PREFIX = "Hopover · ";

/** Pure: which themes to delete (unpublished Hopover themes beyond the newest `keep`). */
export const themesToDelete = (themes: { id: string; name: string; role: string; createdAt: string }[], keep = 3) =>
  themes
    .filter((t) => t.role === "UNPUBLISHED" && t.name.startsWith(HOPOVER_THEME_PREFIX))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(keep);

/**
 * Shopify allows 20 themes per store; every move pushes a new one. Before a
 * push, delete our own unpublished themes except the newest `keep`. Returns how many were deleted.
 */
export const cleanupOldThemes = async (shop: string, log: Log, keep = 3) => {
  const data = await shopifyGql(shop, `{ themes(first: 50, roles: [UNPUBLISHED]) { nodes { id name role createdAt } } }`);
  const doomed = themesToDelete(data.themes.nodes, keep);
  const password = themeAccessPassword(shop);
  if (password && doomed.length) {
    await deleteThemesWithCli(shop, password, doomed.map((t) => t.id));
    log("old themes deleted", { count: doomed.length, via: "theme-access" });
    return doomed.length;
  }
  for (const theme of doomed) {
    const deleted = await shopifyGql(shop, `mutation ($id: ID!) { themeDelete(id: $id) { deletedThemeId userErrors { field message } } }`, { id: theme.id });
    assertNoUserErrors(`themeDelete ${theme.name}`, deleted.themeDelete.userErrors);
  }
  if (doomed.length) log("old themes deleted", { count: doomed.length, ids: doomed.map((t) => t.id) });
  return doomed.length;
};
