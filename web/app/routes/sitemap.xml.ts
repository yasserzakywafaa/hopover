import {
  SITEMAP_CACHE_CONTROL,
  blogPostPath,
  buildSitemapXml,
  fetchBlogPosts,
  type SitemapEntry,
} from "@yasserzakywafaa/client-core/web/framework";
import { resolveAppUrl, resolveBlogBuildApi } from "src/application/shared/buildEnv";
import { INDEXABLE_SEGMENTS } from "src/application/routes";
import { localeConfig, localizedPath } from "src/i18n/localeConfig";

/**
 * /sitemap.xml: every indexable page in each language, with hreflang
 * alternates, and every published post. Rendered on request and cached at
 * the CDN, so a new post shows up without a redeploy. Not cached when the
 * blog API couldn't be reached, so it never sticks without posts.
 */
export async function loader() {
  const origin = resolveAppUrl(import.meta.env);
  const { supportedLocales, defaultLocale } = localeConfig;
  const { posts, ok } = await fetchBlogPosts(resolveBlogBuildApi(import.meta.env), {
    maxAgeMs: 60_000,
  });

  const entries: SitemapEntry[] = [
    ...INDEXABLE_SEGMENTS.flatMap((segment) => {
      const alternates = [
        ...supportedLocales.map((locale) => ({
          hreflang: locale,
          href: `${origin}${localizedPath(segment, locale)}`,
        })),
        { hreflang: "x-default", href: `${origin}${localizedPath(segment, defaultLocale)}` },
      ];
      const priority = segment === "" ? "1.0" : segment.includes("/") ? "0.8" : "0.6";
      return supportedLocales.map((locale) => ({
        path: localizedPath(segment, locale),
        priority,
        alternates,
      }));
    }),
    // A post exists in one language: its own URL only, no hreflang alternates.
    ...posts.map((post) => ({
      path: blogPostPath(post),
      priority: "0.7",
      lastmod: post.updatedAt,
    })),
  ];

  return new Response(buildSitemapXml(origin, entries), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": ok ? SITEMAP_CACHE_CONTROL : "no-store",
    },
  });
}
