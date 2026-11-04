/**
 * Per-store secrets for the preview pool, one entry per store:
 *   SHOPIFY_DEV_STORE_PASSWORDS="a.myshopify.com=pw-a,b.myshopify.com=pw-b"     (storefront, shown to the merchant)
 *   SHOPIFY_THEME_ACCESS_PASSWORDS="a.myshopify.com=shptka_…,b.myshopify.com=shptka_…"
 * Store names match case-insensitively. Passwords must not contain a comma.
 */

/** "REPLACE_ME", "TODO" and empty count as not set, so a placeholder is never used. */
export const isPlaceholderPassword = (value: string | undefined): boolean => {
  const v = value?.trim() ?? "";
  return !v || /^(shptka_)?(replace[_-]?me|todo|changeme|placeholder|xxx+)$/i.test(v);
};

/** Parses "domain=password,domain=password". Only the first "=" splits, so a password may contain "=". */
export const parseStorePasswords = (raw: string | undefined): Map<string, string> => {
  const map = new Map<string, string>();
  for (const pair of (raw ?? "").split(",")) {
    const at = pair.indexOf("=");
    if (at < 1) continue;
    const domain = pair.slice(0, at).trim().toLowerCase();
    const password = pair.slice(at + 1).trim();
    if (domain && !isPlaceholderPassword(password)) map.set(domain, password);
  }
  return map;
};

/** Every store named in a password list, placeholders included (to spot names that match no pool store). */
export const storesNamedIn = (raw: string | undefined): string[] =>
  (raw ?? "")
    .split(",")
    .map((pair) => pair.slice(0, Math.max(pair.indexOf("="), 0)).trim().toLowerCase())
    .filter(Boolean);

export const storefrontPassword = (shop: string, env: NodeJS.ProcessEnv = process.env): string =>
  parseStorePasswords(env.SHOPIFY_DEV_STORE_PASSWORDS).get(shop.trim().toLowerCase()) ?? "";
