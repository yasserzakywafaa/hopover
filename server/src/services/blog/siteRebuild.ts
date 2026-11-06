import axios from "axios";

/**
 * The website is prerendered at build time, so a published post only gets its
 * own static page (and a sitemap entry) after the next Vercel build. A change to
 * a published post triggers that build through a Vercel Deploy Hook
 * (VERCEL_DEPLOY_HOOK_URL). Changes are batched: one build a few minutes after
 * the last one. Until then the page still works; it loads the post from the API.
 */
const DELAY_MS = Number(process.env.SITE_REBUILD_DELAY_MS ?? 3 * 60_000);
let timer: NodeJS.Timeout | undefined;
const reasons = new Set<string>();

export const scheduleSiteRebuild = (reason: string): void => {
  const hook = process.env.VERCEL_DEPLOY_HOOK_URL;
  if (!hook) {
    console.info(`ℹ️  Blog: no VERCEL_DEPLOY_HOOK_URL, the site isn't rebuilt (${reason})`);
    return;
  }
  reasons.add(reason);
  if (timer) clearTimeout(timer);
  timer = setTimeout(async () => {
    timer = undefined;
    const why = [...reasons].join(", ");
    reasons.clear();
    try {
      await axios.post(hook, undefined, { timeout: 15_000 });
      console.info(`🚀 Blog: site rebuild started (${why})`);
    } catch (error) {
      console.error(`❌ Blog: site rebuild failed (${why}):`, (error as Error).message);
    }
  }, DELAY_MS);
  timer.unref?.();
};
