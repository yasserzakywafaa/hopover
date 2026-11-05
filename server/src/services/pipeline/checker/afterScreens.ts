import { BrowserContext, Page, chromium } from "playwright-core";
import {
  DESKTOP,
  MAX_SHOT_HEIGHT,
  MOBILE,
  browserUserAgent,
  open,
  screenshot,
} from "../designer/capture";
import { StorefrontFacts, inspectStorefront } from "./storefront";

import { Snapshot } from "../snapshot";
import { putObject } from "../../storage/objectStore";

/** Shopify sometimes serves a temporary error page right after a theme is published. */
const SHOPIFY_ERROR_PAGE = /There was a problem loading this website|Something went wrong|502 Bad Gateway|Service Unavailable/i;

const openStorefront = async (page: Page, url: string, log: (message: string, extra?: Record<string, unknown>) => void) => {
  for (let attempt = 1; attempt <= 5; attempt++) {
    await open(page, url);
    const body = (await page.evaluate("document.body ? document.body.innerText.slice(0, 500) : ''").catch(() => "")) as string;
    const hasTheme = (await page.evaluate("!!document.querySelector('.shopify-section')").catch(() => false)) as boolean;
    if (hasTheme || !SHOPIFY_ERROR_PAGE.test(body)) return;
    log("shopify storefront not ready, retrying", { url, attempt });
    await page.waitForTimeout(10_000 * attempt);
  }
};

/** Shopify paths that match the Designer's captured roles. */
export const shopifyPathsFor = (snapshot: Snapshot, roles: string[]): Record<string, string> => {
  const paths: Record<string, string> = {};
  const product = snapshot.products[0];
  const about = snapshot.pages.find((p) => p.role === "about");
  for (const role of roles) {
    if (role === "home") paths.home = "/";
    if (role === "shop") paths.shop = "/collections/all";
    if (role === "product" && product) paths.product = `/products/${product.handle}`;
    if (role === "about" && about) paths.about = `/pages/${about.handle}`;
  }
  return paths;
};

/** Storage key of a "before" (Squarespace) screenshot, stored by the Designer. */
export const beforeScreenKey = (prefix: string, role: string, device: "desktop" | "mobile") =>
  `${prefix}/screens/${role}-${device}.jpg`;

/** Storage key of an "after" (Shopify) screenshot, next to the Squarespace one. */
export const afterScreenKey = (prefix: string, role: string, device: "desktop" | "mobile") =>
  `${prefix}/screens/${role}-${device}-after.jpg`;

/**
 * Dawn reveals sections on scroll (`.scroll-trigger` + animations), so a
 * full-page shot shows lower sections faded or shifted. Turn every
 * animation and transition off and force those sections visible.
 */
export const STILL_CSS = `
*, *::before, *::after { transition: none !important; animation: none !important; scroll-behavior: auto !important; }
.scroll-trigger, .scroll-trigger.animate--fade-in, .scroll-trigger.animate--slide-in,
.scroll-trigger--offscreen { opacity: 1 !important; transform: none !important; animation: none !important; }
`;

/**
 * Makes a Shopify page ready for a full-page shot: no animations, lazy
 * images loaded (eager + one slow scroll to the bottom), back at the top.
 */
export const stillPage = async (page: Page) => {
  await page.addStyleTag({ content: STILL_CSS }).catch(() => undefined);
  await page.evaluate(`(async () => {
    document.querySelectorAll('img[loading="lazy"]').forEach((img) => { img.loading = "eager"; });
    const step = Math.max(400, innerHeight * 0.8);
    for (let y = 0; y < Math.min(document.documentElement.scrollHeight, 20000); y += step) {
      scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 100));
    }
    await Promise.race([
      Promise.all([...document.images].filter((img) => !img.complete).map((img) => new Promise((r) => { img.onload = img.onerror = r; }))),
      new Promise((r) => setTimeout(r, 4000)),
    ]);
    scrollTo(0, 0);
  })()`);
  await page.waitForTimeout(400);
};

/** Hard limit for one Shopify page (open, settle, read, screenshot, upload). */
export const PAGE_TIMEOUT_MS = 120_000;

/**
 * Rejects when `work` takes longer than `ms`. Playwright's evaluate() and a
 * stuck browser have no timeout of their own, so without this a hang leaves
 * the step silent until its job lock expires (and the retry hangs too).
 */
export const withTimeout = async <T>(work: Promise<T>, ms: number, what: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${what} timed out after ${Math.round(ms / 1000)}s`)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
};

/** Dev and client-transfer stores sit behind a storefront password: enter it once per context. */
export const unlockStorefront = async (context: BrowserContext, origin: string, password: string) => {
  const page = await context.newPage();
  await page.goto(`${origin}/password`, { waitUntil: "domcontentloaded" });
  const field = page.locator('input[type="password"]').first();
  if (await field.isVisible().catch(() => false)) {
    await field.fill(password);
    await Promise.all([page.waitForLoadState("domcontentloaded"), field.press("Enter")]);
  }
  await page.close();
};

export interface AfterCapture {
  /** Roles that were captured. */
  roles: string[];
  /** What each Shopify page shows (read on desktop), for the Checker's storefront checks. */
  facts: Record<string, StorefrontFacts>;
}

/**
 * Screenshots the Shopify preview at the same widths as the Designer, so the
 * status page can show before/after, and reads each desktop page's DOM for
 * the storefront checks.
 */
export const captureAfterScreens = async (
  storeDomain: string,
  password: string,
  paths: Record<string, string>,
  storagePrefix: string,
  log: (message: string, extra?: Record<string, unknown>) => void = () => undefined,
  /** Called after each page with the number of pages done. */
  onPage?: (done: number) => void | Promise<void>,
): Promise<AfterCapture> => {
  const origin = `https://${storeDomain}`;
  log("opening the shopify preview", { pages: Object.keys(paths).length });
  const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"], timeout: 60_000 });
  try {
    const desktop = await browser.newContext({ viewport: DESKTOP, userAgent: browserUserAgent(false) });
    const mobile = await browser.newContext({ viewport: MOBILE, userAgent: browserUserAgent(true), isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    for (const context of [desktop, mobile]) await withTimeout(unlockStorefront(context, origin, password), 60_000, "storefront unlock");

    const roles: string[] = [];
    const facts: Record<string, StorefrontFacts> = {};
    for (const [role, path] of Object.entries(paths)) {
      let captured = 0;
      for (const [device, context] of [["desktop", desktop], ["mobile", mobile]] as const) {
        const page = await context.newPage();
        try {
          await withTimeout(
            (async () => {
              await openStorefront(page, `${origin}${path}`, log);
              await stillPage(page);
              if (device === "desktop") {
                facts[role] = await inspectStorefront(page).catch((error) => {
                  log(`could not read shopify ${role}`, { error: String(error) });
                  return undefined as unknown as StorefrontFacts;
                });
                if (!facts[role]) delete facts[role];
              }
              await putObject(afterScreenKey(storagePrefix, role, device), await screenshot(page, MAX_SHOT_HEIGHT[device]), "image/jpeg");
            })(),
            PAGE_TIMEOUT_MS,
            `shopify ${role} (${device})`,
          );
          captured++;
        } catch (error) {
          // One slow page must not stall the preview: skip it, keep the rest.
          log(`skipped shopify ${role} (${device})`, { error: String(error) });
        } finally {
          await withTimeout(page.close(), 15_000, "page close").catch(() => undefined);
        }
      }
      // The before/after slider needs both widths of a page.
      if (captured === 2) {
        roles.push(role);
        log(`captured shopify ${role}`);
      }
      await onPage?.(roles.length);
    }
    return { roles, facts };
  } finally {
    await withTimeout(browser.close(), 15_000, "browser close").catch(() => undefined);
  }
};
