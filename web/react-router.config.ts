import type { Config } from "@react-router/dev/config";
import { vercelPreset } from "@vercel/react-router/vite";

import { prerenderPaths } from "./src/application/routes";

/**
 * The public pages and robots.txt are prerendered; the blog, sitemap.xml and
 * llms.txt are rendered on request (CDN-cached), so a new post is live
 * without a redeploy.
 */
export default {
  appDirectory: "app",
  buildDirectory: "build",
  ssr: true,
  presets: [vercelPreset()],
  prerender: () => [
    ...prerenderPaths.filter((path) => !/\/blog$/.test(path)),
    "/robots.txt",
  ],
} satisfies Config;
