/**
 * The storefront password shown to the merchant with their preview link.
 *
 * Each pool store can have its own:
 *   SHOPIFY_DEV_STORE_PASSWORDS="a.myshopify.com=pw-a,b.myshopify.com=pw-b"
 * A store not listed (or listed with a placeholder) falls back to the single
 * SHOPIFY_DEV_STORE_PASSWORD. Passwords must not contain a comma.
 */

/** "REPLACE_ME", "TODO" and empty count as not set, so a placeholder is never shown to a merchant. */
export const isPlaceholderPassword = (value: string | undefined): boolean => {
  const v = value?.trim() ?? "";
  return !v || /^(replace[_-]?me|todo|changeme|placeholder|xxx+)$/i.test(v);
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

export const storefrontPassword = (shop: string, env: NodeJS.ProcessEnv = process.env): string => {
  const own = parseStorePasswords(env.SHOPIFY_DEV_STORE_PASSWORDS).get(shop.trim().toLowerCase());
  if (own) return own;
  const shared = env.SHOPIFY_DEV_STORE_PASSWORD;
  return isPlaceholderPassword(shared) ? "" : shared!.trim();
};
