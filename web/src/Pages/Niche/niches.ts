/**
 * Niche landing pages: same structure as the home page, with copy for one kind
 * of Squarespace shop (i18n `niches.<slug>`). Add a slug here plus its copy in
 * en/de/fr and the page, prerender, sitemap, hreflang and llms.txt follow.
 */
export const NICHES = [
  "handmade",
  "jewelry",
  "clothing",
  "bags",
  "home-decor",
  "art-prints",
  "beauty",
  "ceramics",
] as const;

export type Niche = (typeof NICHES)[number];

/** URL segment under the locale, e.g. "squarespace-to-shopify/handmade". */
export const NICHE_BASE = "squarespace-to-shopify";
export const nicheSegment = (niche: Niche) => `${NICHE_BASE}/${niche}` as const;

export const isNiche = (value: string | undefined): value is Niche =>
  Boolean(value) && (NICHES as readonly string[]).includes(value as string);
