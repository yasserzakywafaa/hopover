/**
 * Build-time settings shared by vite.config.ts and the server entry
 * (import.meta.env). Node-safe: no browser globals.
 */
type BuildEnv = Record<string, string | undefined>;

/** Same resolution as APP_CONSTANTS.APP_URL, without the trailing slash. */
export const resolveAppUrl = (env: BuildEnv): string =>
  (
    env.REACT_APP_APP_URL ||
    (env.REACT_APP_ENV === "local" || env.REACT_APP_ENV === "development"
      ? "http://localhost:1600"
      : "https://www.hopover.net")
  ).replace(/\/$/, "");

/**
 * API the server reads published blog posts from. None for local builds
 * unless REACT_APP_BLOG_BUILD_API_URL is set.
 */
export const resolveBlogBuildApi = (env: BuildEnv): string =>
  env.REACT_APP_BLOG_BUILD_API_URL ||
  (env.REACT_APP_ENV === "production"
    ? env.REACT_APP_PROD_API_URL || "https://api.hopover.net"
    : env.REACT_APP_ENV === "development"
      ? env.REACT_APP_DEV_API_URL || ""
      : "");

/**
 * Search Console's HTML-tag token. Accepts the token or the whole
 * <meta name="google-site-verification" content="…"> tag pasted as is; a
 * placeholder gives none, so the page stays clean.
 */
export const siteVerificationToken = (value?: string): string | undefined => {
  const token = value?.match(/content=["']([^"']+)["']/)?.[1] ?? value?.trim();
  return token && /^[A-Za-z0-9_-]{20,}$/.test(token) ? token : undefined;
};
