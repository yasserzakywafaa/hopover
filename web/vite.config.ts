import { Plugin, defineConfig, loadEnv } from "vite";

import { createRequire } from "node:module";
import fs from "node:fs";
import path from "path";
import prerender from "vite-plugin-prerender";
import { INDEXABLE_SEGMENTS, prerenderPaths } from "./src/application/routes";
import { NICHES, nicheSegment } from "./src/Pages/Niche/niches";
import { normalizeMeasurementId } from "./src/shared/utils/measurementId";
import { localeConfig, localizedPath } from "./src/i18n/localeConfig";
import react from "@vitejs/plugin-react";

const require = createRequire(import.meta.url);
const { sanitizePrerenderedHtml } = require("./scripts/sanitize-prerender-html.js");

/** Mirrors APP_CONSTANTS.APP_URL resolution for build-time sitemap generation. */
const resolveAppUrl = (env: Record<string, string>): string => {
  const isDev =
    env.REACT_APP_ENV === "local" || env.REACT_APP_ENV === "development";
  return env.REACT_APP_APP_URL || (isDev ? "http://localhost:1600" : "https://www.hopover.net");
};


/**
 * Search Console's HTML-tag token. Accepts the token or the whole
 * <meta name="google-site-verification" content="…"> tag pasted as is.
 */
const siteVerificationToken = (value?: string): string | undefined => {
  const token = value?.match(/content=["']([^"']+)["']/)?.[1] ?? value?.trim();
  return token && /^[A-Za-z0-9_-]{20,}$/.test(token) ? token : undefined;
};

/** The site's host with and without www, e.g. ["www.hopover.net", "hopover.net"]. */
const productionHosts = (origin: string): string[] => {
  const host = new URL(origin).hostname.replace(/^www\./, "");
  return [`www.${host}`, host];
};

/**
 * Head tags that depend on Vercel env vars, added only when the value is real
 * (a placeholder leaves the page clean instead of loading a broken tag):
 * - REACT_APP_GOOGLE_SITE_VERIFICATION → Search Console verification meta
 * - REACT_APP_GOOGLE_ANALYTICS_ID (production only) → GA4. The loader skips
 *   the prerender browser, so the static HTML never carries a second copy, and
 *   page views are sent by the app (send_page_view: false) so /m/ tokens are redacted.
 */
function seoTagsPlugin(env: Record<string, string>, siteUrl: string): Plugin {
  const verification = siteVerificationToken(env.REACT_APP_GOOGLE_SITE_VERIFICATION);
  const measurementId = normalizeMeasurementId(env.REACT_APP_GOOGLE_ANALYTICS_ID);
  const isProduction = env.REACT_APP_ENV === "production";
  const gaId = isProduction ? measurementId : undefined;
  const gaStatus = gaId
    ? gaId
    : !env.REACT_APP_GOOGLE_ANALYTICS_ID
      ? "off (REACT_APP_GOOGLE_ANALYTICS_ID is not set)"
      : !measurementId
        ? "off (REACT_APP_GOOGLE_ANALYTICS_ID is not a G- measurement ID)"
        : `off (REACT_APP_ENV is "${env.REACT_APP_ENV ?? ""}", not "production")`;
  const origin = siteUrl.replace(/\/$/, "");

  const tags: { tag: string; attrs?: Record<string, string>; children?: string; injectTo: "head" }[] = [];
  if (verification)
    tags.push({ tag: "meta", attrs: { name: "google-site-verification", content: verification }, injectTo: "head" });
  if (gaId)
    tags.push({
      tag: "script",
      attrs: { nonce: "%NONCE_PLACEHOLDER%" },
      injectTo: "head",
      // Real visitors only: production host, no crawlers or automated browsers (Lighthouse,
      // PageSpeed, Playwright, uptime monitors), no team devices. Open any page once with
      // ?internal=1 to stop counting that browser; ?internal=0 undoes it.
      children: `(function () {
  if (window.__PRERENDER_INJECTED || document.querySelector("script[data-ga4]")) return;
  var hosts = ${JSON.stringify(productionHosts(origin))};
  var params = new URLSearchParams(location.search);
  var flag = params.get("internal");
  var internal = flag === "1";
  try {
    if (flag === "1") localStorage.setItem("swisslii_internal", "1");
    else if (flag === "0") localStorage.removeItem("swisslii_internal");
    else internal = localStorage.getItem("swisslii_internal") === "1";
  } catch (e) {}
  // Drop the flag from the address bar, so a shared link never opts its recipient out.
  if (flag !== null) {
    params.delete("internal");
    var query = params.toString();
    history.replaceState(history.state, "", location.pathname + (query ? "?" + query : "") + location.hash);
  }
  var bot = navigator.webdriver === true ||
    /googlebot|bingbot|adsbot|applebot|twitterbot|linkedinbot|duckduckbot|yandex(bot|images)|baiduspider|slackbot|discordbot|telegrambot|petalbot|semrushbot|ahrefsbot|mj12bot|dotbot|bytespider|gptbot|claudebot|perplexitybot|compatible;[^)]*bot|crawl|spider|slurp|headless|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|playwright|puppeteer|phantomjs|prerender|externalhit/i.test(navigator.userAgent || "");
  if (hosts.indexOf(location.hostname) === -1 || bot || internal) return;
  var s = document.createElement("script");
  s.async = true;
  s.src = "https://www.googletagmanager.com/gtag/js?id=${gaId}";
  s.setAttribute("data-ga4", "");
  var nonce = document.querySelector('meta[name="csp-nonce"]');
  if (nonce) s.nonce = nonce.getAttribute("content");
  document.head.appendChild(s);
  window.gtag("js", new Date());
  window.gtag("config", "${gaId}", { send_page_view: false });
})();`,
    });

  return {
    name: "seo-head-tags",
    transformIndexHtml: {
      order: "pre",
      handler(html: string) {
        console.log(`[seo] Site ${origin} · Search Console tag: ${verification ? "on" : "off (no token)"} · GA4: ${gaStatus}`);
        // __APP_URL__ in index.html (canonical, og:url/image, JSON-LD) becomes the site origin.
        return { html: html.replace(/__APP_URL__/g, origin), tags };
      },
    },
    // Same for robots.txt (its Sitemap line).
    closeBundle() {
      const robots = path.join(__dirname, "dist", "robots.txt");
      if (fs.existsSync(robots)) fs.writeFileSync(robots, fs.readFileSync(robots, "utf8").replace(/__APP_URL__/g, origin));
    },
  };
}

interface BuildBlogPost {
  language: string;
  slug: string;
  title: string;
  excerpt: string;
  updatedAt: string;
}

/**
 * Published blog posts, with bodies, read from the API once per build: each gets
 * a prerendered page and a sitemap entry. The API is skipped for local builds
 * unless REACT_APP_BLOG_BUILD_API_URL is set; if it can't be reached the build
 * goes on without posts (their pages still load from the API in the browser).
 */
async function fetchBlogPosts(env: Record<string, string>): Promise<BuildBlogPost[]> {
  const api =
    env.REACT_APP_BLOG_BUILD_API_URL ||
    (env.REACT_APP_ENV === "production" ? env.REACT_APP_PROD_API_URL || "https://api.hopover.net" : env.REACT_APP_ENV === "development" ? env.REACT_APP_DEV_API_URL : "");
  if (!api) {
    console.log("[blog] No API for this build: no posts prerendered");
    return [];
  }
  try {
    const response = await fetch(`${api.replace(/\/$/, "")}/api/v1/blog/posts?limit=500&includeBody=1`, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { posts } = (await response.json()) as { posts: BuildBlogPost[] };
    const safe = posts.filter((post) => /^[a-z]{2}$/.test(post.language) && /^[a-z0-9-]{1,80}$/.test(post.slug));
    console.log(`[blog] ${safe.length} published post(s) to prerender`);
    return safe;
  } catch (error) {
    console.warn(`[blog] Couldn't load posts from ${api} (${(error as Error).message}); building without them`);
    return [];
  }
}

const blogPostPath = (post: BuildBlogPost) => `/${post.language}/blog/${post.slug}`;

const readJson = (file: string) => JSON.parse(fs.readFileSync(path.join(__dirname, file), "utf8"));

/**
 * Writes dist/sitemap.xml (referenced by public/robots.txt), with hreflang
 * alternates per URL, and dist/llms.txt: a plain-text brief of Hopover for
 * answer engines (ChatGPT, Perplexity, Claude, Gemini), built from the English
 * copy so it never drifts from the site.
 */
function seoFilesPlugin(siteUrl: string, posts: BuildBlogPost[]): Plugin {
  const origin = siteUrl.replace(/\/$/, "");
  const { supportedLocales, defaultLocale } = localeConfig;
  const url = (segment: string, locale: string) => `${origin}${localizedPath(segment, locale)}`;

  const sitemap = () => {
    const lastmod = new Date().toISOString().slice(0, 10);
    const entries = INDEXABLE_SEGMENTS.flatMap((segment) =>
      supportedLocales.map((locale) => {
        const priority = segment === "" ? "1.0" : segment.includes("/") ? "0.8" : "0.6";
        const alternates = [
          ...supportedLocales.map((alt) => `    <xhtml:link rel="alternate" hreflang="${alt}" href="${url(segment, alt)}"/>`),
          `    <xhtml:link rel="alternate" hreflang="x-default" href="${url(segment, defaultLocale)}"/>`,
        ].join("\n");
        return `  <url>\n    <loc>${url(segment, locale)}</loc>\n${alternates}\n    <lastmod>${lastmod}</lastmod>\n    <priority>${priority}</priority>\n  </url>`;
      }),
    );
    // A post exists in one language: its own URL only, no hreflang alternates.
    entries.push(
      ...posts.map(
        (post) => `  <url>\n    <loc>${origin}${blogPostPath(post)}</loc>\n    <lastmod>${post.updatedAt.slice(0, 10)}</lastmod>\n    <priority>0.7</priority>\n  </url>`,
      ),
    );
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join("\n")}\n</urlset>\n`;
  };

  const llms = () => {
    const page = readJson("src/i18n/locales/en/page.json");
    const f = page.features;
    const strip = (text: string) => text.replace(/<\/?accent>/g, "");
    const lines: string[] = [
      "# Hopover",
      "",
      `> ${strip(f.hero.title)} ${f.hero.subtitle}`,
      "",
      "Hopover (a product of Swissli, Swiss Lab of Intelligence) moves Squarespace stores to Shopify, including the design: colours, fonts, logo, header, footer and page layouts, plus products, variants, images with alt text, reviews, collections, pages, blog posts and 301 redirects. A free, private preview store is built from the public site in about 5 minutes (up to 8 products, 8 pages and 3 blog posts); the merchant pays only for the full move. No Squarespace login or API key is needed.",
      "",
      "## How it works",
      ...f.steps.items.map((step: { title: string; body: string }, i: number) => `${i + 1}. ${step.title}: ${step.body}`),
      "",
      "## Pricing (fixed, USD)",
      "- Free preview: $0, private Shopify preview store, about 5 minutes.",
      ...page.pricing.plans.map((plan: { name: string; price: string; limit: string; time: string; summary: string }) => `- ${plan.name}: ${plan.price}, ${plan.limit.toLowerCase()}, ${plan.time.toLowerCase()}. ${plan.summary}`),
      "",
      "## What moves",
      ...f.moves.rows.map((row: { item: string; switch: string; standard: string }) => `- ${row.item}: Switch ${f.moves.legend[row.switch]?.toLowerCase() ?? row.switch}; Standard ${f.moves.legend[row.standard]?.toLowerCase() ?? row.standard}.`),
      `- ${f.moves.notMoved}`,
      "",
      "## Compared with other options",
      ...f.compare.rows.map((row: Record<string, string>) => `- ${row.option}: ${row.price}, ${row.time}, moves the design: ${row.design}, preview before paying: ${row.preview}.`),
      "",
      "## FAQ",
      ...f.faq.items.flatMap((item: { q: string; a: string }) => [`### ${item.q}`, item.a, ""]),
      "## Squarespace to Shopify for specific kinds of stores",
      ...NICHES.map((niche) => `- [${page.niches[niche].link}](${url(nicheSegment(niche), "en")}): ${page.niches[niche].seoDescription}`),
      "",
      "## Pages",
      `- [Home: start a free preview](${url("", "en")})`,
      `- [Pricing](${url("pricing", "en")})`,
      `- [Contact](${url("contact", "en")})`,
      `- [Blog](${url("blog", "en")})`,
      `- Also in German (${url("", "de")}) and French (${url("", "fr")}).`,
      "",
      ...(posts.length
        ? ["## Blog posts", ...posts.map((post) => `- [${post.title}](${origin}${blogPostPath(post)}) (${post.language}): ${post.excerpt}`), ""]
        : []),
    ];
    return lines.join("\n");
  };

  return {
    name: "generate-seo-files",
    apply: "build",
    closeBundle() {
      const dist = path.join(__dirname, "dist");
      fs.mkdirSync(dist, { recursive: true });
      fs.writeFileSync(path.join(dist, "sitemap.xml"), sitemap(), "utf8");
      fs.writeFileSync(path.join(dist, "llms.txt"), llms(), "utf8");
      console.log(`[seo] Wrote sitemap.xml (${INDEXABLE_SEGMENTS.length * supportedLocales.length + posts.length} URLs) and llms.txt`);
    },
  };
}

/**
 * vite-plugin-prerender depends on puppeteer@1.x; we override puppeteer to
 * puppeteer-core@24 (package.json resolutions) so Node 22+ can drive Chrome over CDP.
 */
function resolveLocalChromeExecutable(): string {
  const fromEnv = process.env.PUPPETEER_EXECUTABLE_PATH;
  if (fromEnv && fs.existsSync(fromEnv)) {
    return fromEnv;
  }

  const candidates: string[] = [];
  if (process.platform === "darwin") {
    candidates.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
    );
  } else if (process.platform === "win32") {
    const pf = process.env.PROGRAMFILES ?? "C:\\Program Files";
    const pf86 = process.env["PROGRAMFILES(X86)"] ?? "C:\\Program Files (x86)";
    candidates.push(
      `${pf}\\Google\\Chrome\\Application\\chrome.exe`,
      `${pf86}\\Google\\Chrome\\Application\\chrome.exe`,
    );
  }

  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return p;
    }
  }

  throw new Error(
    `[prerender] No Chrome/Chromium found for ${process.platform}. Install Google Chrome or set PUPPETEER_EXECUTABLE_PATH. Checked: ${candidates.join(", ")}`,
  );
}

async function getPuppeteerOptions(): Promise<Record<string, unknown>> {
  const extraArgs = ["--disable-dev-shm-usage"];

  if (process.platform === "linux") {
    const fromEnv = process.env.PUPPETEER_EXECUTABLE_PATH;
    if (fromEnv && fs.existsSync(fromEnv)) {
      return {
        executablePath: fromEnv,
        args: ["--no-sandbox", "--disable-setuid-sandbox", ...extraArgs],
        headless: "shell",
      };
    }
    const { default: chromium } = await import("@sparticuz/chromium");
    return {
      executablePath: await chromium.executablePath(),
      args: [...chromium.args, ...extraArgs],
      headless: "shell",
    };
  }

  return {
    executablePath: resolveLocalChromeExecutable(),
    args: ["--no-sandbox", "--disable-setuid-sandbox", ...extraArgs],
    headless: "shell",
  };
}

// https://vitejs.dev/config/
export default defineConfig(async ({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), "REACT_APP_");
  const puppeteerOptions = await getPuppeteerOptions();
  const siteUrl = resolveAppUrl(env);
  const blogPosts = command === "build" ? await fetchBlogPosts(env) : [];

  return {
    plugins: [
      react({
        jsxImportSource: "@emotion/react",
      }),
      seoTagsPlugin(env, siteUrl),
      seoFilesPlugin(siteUrl, blogPosts),
      prerender({
        staticDir: path.join(__dirname, "dist"),
        routes: [...prerenderPaths, ...blogPosts.map(blogPostPath)],
        renderer: new prerender.PuppeteerRenderer({
          viewport: { width: 1280, height: 800 },
          renderAfterTime: 5000,
          maxConcurrentRoutes: 1,
          skipThirdPartyRequests: true, // blocks js.stripe.com, GA, etc.
          // The prerender browser can't call the API (third-party requests are
          // blocked), so the blog pages read the posts from here.
          inject: { isPrerendering: true, blog: { posts: blogPosts } },
          ...puppeteerOptions,
        }),
        postProcess(renderedRoute) {
          renderedRoute.html = renderedRoute.html.replace(
            /http:\/\/localhost:\d+\//g,
            "/",
          );

          const localeMatch = renderedRoute.route.match(/^\/([a-z]{2})(?:\/|$)/);
          if (localeMatch) {
            const locale = localeMatch[1];
            const dir = locale === "ar" ? "rtl" : "ltr";
            renderedRoute.html = renderedRoute.html.replace(
              /<html lang="[^"]*">/,
              `<html lang="${locale}" dir="${dir}">`,
            );
          }

          // Belt and braces: no Google tag script may be baked into static HTML.
          renderedRoute.html = renderedRoute.html.replace(
            /<script[^>]*googletagmanager\.com[^>]*><\/script>/g,
            "",
          );

          renderedRoute.html = sanitizePrerenderedHtml(renderedRoute.html);
          return renderedRoute;
        },
      }),
    ],
    optimizeDeps: {
      include: ["@emotion/styled", "@emotion/react"],
    },
    server: {
      port: Number(env.REACT_APP_PORT || 1600),
    },
    build: {
      outDir: "dist",
    },
    envPrefix: "REACT_APP_",
    resolve: {
      alias: {
        src: path.resolve(__dirname, "src"),
      },
    },
  };
});
