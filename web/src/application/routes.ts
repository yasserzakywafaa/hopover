import { NICHES, nicheSegment } from "../Pages/Niche/niches";
import { getPrerenderPaths, parseLocalizedPathname } from "../i18n/localeConfig";

/**
 * Single source of truth for application routes.
 *
 * Public marketing pages are stored as URL SEGMENTS (no locale, no leading
 * slash). Build a navigable path with localizedPath()/useLocalizedPath(), e.g.
 * `localizedPath(routes.contact)` -> "/en/contact". Private move links are
 * absolute (they are not locale-prefixed).
 */
const publicPages = {
  features: "",
  pricing: "pricing",
  /** Launch offer landing page; keeps its URL after the offer ends (copy switches). */
  freeMigration: "free-migration",
  contact: "contact",
  blog: "blog",
  privacyPolicy: "privacy-policy",
  termsAndConditions: "terms-and-conditions",
} as const;

/** Niche landing pages ("squarespace-to-shopify/handmade", …): indexable, same layout as the home page. */
export const nicheSegments = NICHES.map(nicheSegment);

export type PublicPageSegment =
  | (typeof publicPages)[keyof typeof publicPages]
  | (typeof nicheSegments)[number];

export const routes = {
  /** Root path redirects to the active locale via LocaleRedirect. */
  root: "/",
  ...publicPages,
  notfound: "/notfound",
  /** One blog post (a segment, like the public pages): localizedPath(routes.blogPost(slug)). */
  blogPost: (slug: string) => `blog/${slug}`,
  /** Private, unguessable move link (status, preview). Not locale-prefixed, noindex. */
  move: {
    base: "/m",
    status: (token: string) => `/m/${token}`,
  },
  /** Staff only. Not locale-prefixed, noindex. */
  auth: {
    login: "/login",
    unauthorized: "/unauthorized",
  },
  dashboard: {
    base: "/dashboard",
    moves: "/dashboard/moves",
    move: (id: string) => `/dashboard/moves/${id}`,
    customers: "/dashboard/customers",
    customer: (email: string) => `/dashboard/customers/${encodeURIComponent(email)}`,
    stores: "/dashboard/preview-stores",
    jobs: "/dashboard/jobs",
    team: "/dashboard/team",
  },
};

/**
 * Every public page gets a /:locale route and is prerendered. Legal pages are
 * prerendered too so their `noindex` is baked into the static HTML, but they
 * are excluded from the sitemap and hreflang (see INDEXABLE_SEGMENTS).
 */
export const ALL_PUBLIC_SEGMENTS: PublicPageSegment[] = [
  ...Object.values(publicPages),
  ...nicheSegments,
];

/** Public pages that should be indexed: listed in the sitemap and hreflang. */
export const INDEXABLE_SEGMENTS: PublicPageSegment[] = [
  routes.features,
  routes.pricing,
  routes.freeMigration,
  routes.contact,
  routes.blog,
  ...nicheSegments,
];

/** Routes prerendered at build time (locales × all public pages). */
export const prerenderPaths: string[] = getPrerenderPaths(ALL_PUBLIC_SEGMENTS);

/** URLs written to the sitemap (locales × indexable public pages). */
export const sitemapPaths: string[] = getPrerenderPaths(INDEXABLE_SEGMENTS);

/**
 * Paths with prerendered or server-rendered HTML: "/" and every locale page
 * (incl. blog posts). Everything else (move links, login, dashboard) is the
 * app shell.
 */
export const isPrerenderedPath = (pathname: string): boolean => {
  const path = pathname.replace(/\/+$/, "") || routes.root;
  return path === routes.root || parseLocalizedPathname(path).locale !== null;
};
