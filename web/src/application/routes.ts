import { getPrerenderPaths } from "@yasserzakywafaa/client-core/web/i18n";

/**
 * Single source of truth for application routes.
 *
 * Public marketing pages are stored as URL SEGMENTS (no locale, no leading
 * slash). Build a navigable path with localizedPath()/useLocalizedPath(), e.g.
 * `localizedPath(routes.contact)` -> "/en/contact". Auth and dashboard routes
 * are absolute (they are not locale-prefixed).
 */
const publicPages = {
  features: "",
  pricing: "pricing",
  contact: "contact",
  privacyPolicy: "privacy-policy",
  termsAndConditions: "terms-and-conditions",
} as const;

export type PublicPageSegment = (typeof publicPages)[keyof typeof publicPages];

export const routes = {
  /** Root path redirects to the active locale via LocaleRedirect. */
  root: "/",
  ...publicPages,
  logout: "/logout",
  unauthorized: "/unauthorized",
  notfound: "/notfound",
  // Auth (not locale-prefixed; noindex)
  auth: {
    login: "/login",
    register: "/register",
    logout: "/logout",
  },
  // Documentation
  documentation: {
    base: "",
  },
  // Dashboard (locale-agnostic; blocked in robots.txt)
  dashboard: {
    base: "/dashboard",
    user: {
      base: "/dashboard/users",
      profile: "/dashboard/users/profile",
      userById: (userId: string) => `/dashboard/users/${userId}`,
      userProjects: (userId: string) => `/dashboard/users/${userId}/projects`,
    },
    profile: "/dashboard/profile",
    projects: {
      base: "/dashboard/projects",
      create: "/dashboard/projects/create",
      projectById: (projectId: string) => `/dashboard/projects/${projectId}`,
      projectsByUserId: (userId: string) =>
        `/dashboard/users/${userId}/projects/`,
    },
    billing: {
      base: "/dashboard/billing",
      paymentStatus: (sessionId: string) =>
        `/dashboard/billing/payment-status/${sessionId}`,
    },
    admin: {
      base: "/dashboard/admin",
      overview: "/dashboard/admin/overview",
      users: {
        base: "/dashboard/admin/users",
        userById: (userId: string) => `/dashboard/admin/users/${userId}`,
        userProjects: (userId: string) => `/dashboard/users/${userId}/projects`,
      },
      projects: {
        base: "/dashboard/admin/projects",
        create: "/dashboard/admin/projects/create",
        projectById: (projectId: string) =>
          `/dashboard/admin/projects/${projectId}`,
        projectsByUserId: (userId: string) =>
          `/dashboard/admin/users/${userId}/projects/`,
      },
    },
  },
};

/**
 * Every public page gets a /:locale route and is prerendered. Legal pages are
 * prerendered too so their `noindex` is baked into the static HTML, but they
 * are excluded from the sitemap and hreflang (see INDEXABLE_SEGMENTS).
 */
export const ALL_PUBLIC_SEGMENTS: PublicPageSegment[] =
  Object.values(publicPages);

/** Public pages that should be indexed: listed in the sitemap and hreflang. */
export const INDEXABLE_SEGMENTS: PublicPageSegment[] = [
  routes.features,
  routes.pricing,
  routes.contact,
];

/** Routes prerendered at build time (locales × all public pages). */
export const prerenderPaths: string[] = getPrerenderPaths(ALL_PUBLIC_SEGMENTS);

/** URLs written to the sitemap (locales × indexable public pages). */
export const sitemapPaths: string[] = getPrerenderPaths(INDEXABLE_SEGMENTS);
