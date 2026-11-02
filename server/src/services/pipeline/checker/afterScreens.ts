import {
  DESKTOP,
  MAX_SHOT_HEIGHT,
  MOBILE,
  browserUserAgent,
  open,
  screenshot,
} from "../designer/capture";

import { Snapshot } from "../snapshot";
import { chromium } from "playwright-core";
import { putObject } from "../../storage/objectStore";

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

/** Storage key of an "after" (Shopify) screenshot, next to the Squarespace one. */
export const afterScreenKey = (prefix: string, role: string, device: "desktop" | "mobile") =>
  `${prefix}/screens/${role}-${device}-after.jpg`;

/**
 * Screenshots the Shopify preview at the same widths as the Designer, so the
 * status page can show before/after. Dev and client-transfer stores sit
 * behind a storefront password: enter it once per browser context.
 * Returns the roles that were captured.
 */
export const captureAfterScreens = async (
  storeDomain: string,
  password: string,
  paths: Record<string, string>,
  storagePrefix: string,
  log: (message: string, extra?: Record<string, unknown>) => void = () => undefined,
): Promise<string[]> => {
  const origin = `https://${storeDomain}`;
  const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  try {
    const desktop = await browser.newContext({ viewport: DESKTOP, userAgent: browserUserAgent(false) });
    const mobile = await browser.newContext({ viewport: MOBILE, userAgent: browserUserAgent(true), isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

    for (const context of [desktop, mobile]) {
      const page = await context.newPage();
      await page.goto(`${origin}/password`, { waitUntil: "domcontentloaded" });
      const field = page.locator('input[type="password"]').first();
      if (await field.isVisible().catch(() => false)) {
        await field.fill(password);
        await Promise.all([page.waitForLoadState("domcontentloaded"), field.press("Enter")]);
      }
      await page.close();
    }

    const captured: string[] = [];
    for (const [role, path] of Object.entries(paths)) {
      for (const [device, context] of [["desktop", desktop], ["mobile", mobile]] as const) {
        const page = await context.newPage();
        await open(page, `${origin}${path}`);
        await putObject(afterScreenKey(storagePrefix, role, device), await screenshot(page, MAX_SHOT_HEIGHT[device]), "image/jpeg");
        await page.close();
      }
      captured.push(role);
      log(`captured shopify ${role}`);
    }
    return captured;
  } finally {
    await browser.close();
  }
};
