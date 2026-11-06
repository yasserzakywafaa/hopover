import APP_CONSTANTS from "./app_constants";

const getPublicURL = (): string => {
  const { IS_LOCAL, IS_DEV, IS_PROD, DEV_SERVER_PORT, DEV_API_URL, PROD_API_URL } =
    APP_CONSTANTS;

  if (!IS_LOCAL && IS_DEV && !IS_PROD && DEV_API_URL) return DEV_API_URL;
  // Production API: REACT_APP_PROD_API_URL if set, else our own domain.
  if (!IS_LOCAL && !IS_DEV && IS_PROD) return PROD_API_URL || "https://api.hopover.net";

  return `http://localhost:${DEV_SERVER_PORT || "16000"}`;
};

export const publicApiUrl = getPublicURL();

const END_POINTS = {
  CONTACT: {
    SUPPORT: `${publicApiUrl}/api/v1/contact-support`,
  },
  BLOG: {
    POSTS: (language: string) => `${publicApiUrl}/api/v1/blog/posts?language=${encodeURIComponent(language)}`,
    POST: (language: string, slug: string) => `${publicApiUrl}/api/v1/blog/posts/${encodeURIComponent(language)}/${encodeURIComponent(slug)}`,
  },
  PAYMENTS: {
    CONFIG: `${publicApiUrl}/api/v1/payments/config`,
  },
  MOVES: {
    CREATE: `${publicApiUrl}/api/v1/moves`,
    STATUS: (token: string) =>
      `${publicApiUrl}/api/v1/moves/${encodeURIComponent(token)}`,
    SCREEN: (token: string, role: string, device: "desktop" | "mobile", after = false) =>
      `${publicApiUrl}/api/v1/moves/${encodeURIComponent(token)}/screens/${role}/${device}${after ? "?version=after" : ""}`,
    CHECKOUT: (token: string) => `${publicApiUrl}/api/v1/moves/${encodeURIComponent(token)}/checkout`,
    SOURCE: (token: string) => `${publicApiUrl}/api/v1/moves/${encodeURIComponent(token)}/source`,
    SOURCE_CSV: (token: string) => `${publicApiUrl}/api/v1/moves/${encodeURIComponent(token)}/source/csv`,
    THEME_ACCESS: (token: string) => `${publicApiUrl}/api/v1/moves/${encodeURIComponent(token)}/theme-access`,
    FULL: (token: string) => `${publicApiUrl}/api/v1/moves/${encodeURIComponent(token)}/full`,
    REBUILD_PREVIEW: (token: string) => `${publicApiUrl}/api/v1/moves/${encodeURIComponent(token)}/preview/rebuild`,
  },
  SHOPIFY: {
    /** Browser navigation (not XHR): the server redirects to Shopify's install screen. */
    INSTALL: (token: string, shop: string) =>
      `${publicApiUrl}/api/v1/shopify/install?token=${encodeURIComponent(token)}&shop=${encodeURIComponent(shop)}`,
  },
};

export default END_POINTS;
