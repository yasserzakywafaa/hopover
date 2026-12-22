import { resolveAppUrl } from "src/application/shared/buildEnv";
import robots from "../document/robots.txt?raw";

/** /robots.txt with the site's origin in its Sitemap line (prerendered). */
export function loader() {
  return new Response(robots.replace(/__APP_URL__/g, resolveAppUrl(import.meta.env)), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
