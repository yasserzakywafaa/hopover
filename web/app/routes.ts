import { type RouteConfig, index, route } from "@react-router/dev/routes";

/**
 * "/" redirects to the visitor's locale; /sitemap.xml, /llms.txt and
 * /robots.txt are generated; every other path renders the existing app, whose
 * declarative <Routes> (src/application/AppContent.tsx) still do the matching.
 */
export default [
  index("routes/localeRedirect.tsx"),
  route("sitemap.xml", "routes/sitemap.xml.ts"),
  route("llms.txt", "routes/llms.txt.ts"),
  route("robots.txt", "routes/robots.txt.ts"),
  route("*", "routes/app.tsx"),
] satisfies RouteConfig;
