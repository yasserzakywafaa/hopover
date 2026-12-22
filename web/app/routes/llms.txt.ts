import {
  SITEMAP_CACHE_CONTROL,
  fetchBlogPosts,
} from "@yasserzakywafaa/client-core/web/framework";
import { resolveAppUrl, resolveBlogBuildApi } from "src/application/shared/buildEnv";
import { buildLlmsTxt } from "src/application/seo/llmsTxt";

/** /llms.txt, rendered on request (like the sitemap) so new posts are listed. */
export async function loader() {
  const { posts, ok } = await fetchBlogPosts(resolveBlogBuildApi(import.meta.env), {
    maxAgeMs: 60_000,
  });
  return new Response(buildLlmsTxt(resolveAppUrl(import.meta.env), posts), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": ok ? SITEMAP_CACHE_CONTROL : "no-store",
    },
  });
}
