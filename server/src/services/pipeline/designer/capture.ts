import { Browser, Page, chromium } from "playwright-core";
import { CapturedPage, DesignCapture } from "./types";

import { EXTRACT_SCRIPT } from "./extractScript";
import { USER_AGENT } from "../http/politeFetch";
import { putObject } from "../../storage/objectStore";

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };
const MAX_SHOT_HEIGHT = { desktop: 9000, mobile: 12000 };
const NAV_TIMEOUT_MS = 45_000;

/** A real browser UA so the site renders normally, plus our bot name so the owner can see who we are. */
const browserUserAgent = (mobile: boolean) =>
  `Mozilla/5.0 (${mobile ? "iPhone; CPU iPhone OS 18_0 like Mac OS X" : "Macintosh; Intel Mac OS X 14_0"}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 ${USER_AGENT}`;

const COOKIE_ACCEPT = [
  ".sqs-cookie-banner-v2-accept",
  ".sqs-cookie-banner-v2-cta",
  "button:has-text('Accept')",
  "button:has-text('Agree')",
  "button:has-text('OK')",
];

const settle = async (page: Page) => {
  for (const selector of COOKIE_ACCEPT) {
    const button = page.locator(selector).first();
    if (await button.isVisible().catch(() => false)) {
      await button.click({ timeout: 2000 }).catch(() => undefined);
      break;
    }
  }
  // Scroll through once so lazy images and scroll-triggered sections load.
  await page.evaluate(`(async () => {
    const step = Math.max(400, innerHeight * 0.8);
    for (let y = 0; y < Math.min(document.body.scrollHeight, 20000); y += step) {
      scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 120));
    }
    scrollTo(0, 0);
  })()`);
  await page.waitForTimeout(800);
};

const open = async (page: Page, url: string) => {
  try {
    await page.goto(url, { waitUntil: "networkidle", timeout: NAV_TIMEOUT_MS });
  } catch {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: NAV_TIMEOUT_MS });
    await page.waitForTimeout(3000);
  }
  await settle(page);
};

const screenshot = async (page: Page, maxHeight: number): Promise<Buffer> => {
  const height = Math.min(maxHeight, (await page.evaluate("document.documentElement.scrollHeight")) as number);
  const width = page.viewportSize()!.width;
  return page.screenshot({ fullPage: true, clip: { x: 0, y: 0, width, height }, type: "jpeg", quality: 70 });
};

export interface CaptureTarget {
  role: string;
  url: string;
}

/** Renders each page at desktop and mobile width, stores screenshots, extracts design data. */
export const captureSite = async (
  sourceUrl: string,
  targets: CaptureTarget[],
  storagePrefix: string,
  log: (message: string, extra?: Record<string, unknown>) => void = () => undefined,
): Promise<DesignCapture> => {
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
    const desktop = await browser.newContext({ viewport: DESKTOP, userAgent: browserUserAgent(false) });
    const mobile = await browser.newContext({ viewport: MOBILE, userAgent: browserUserAgent(true), isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const pages: CapturedPage[] = [];

    for (const target of targets) {
      const started = Date.now();
      const dPage = await desktop.newPage();
      await open(dPage, target.url);
      const extracted = (await dPage.evaluate(EXTRACT_SCRIPT)) as Omit<CapturedPage, "role" | "url" | "screenshots">;
      const desktopKey = `${storagePrefix}/screens/${target.role}-desktop.jpg`;
      await putObject(desktopKey, await screenshot(dPage, MAX_SHOT_HEIGHT.desktop), "image/jpeg");
      await dPage.close();

      const mPage = await mobile.newPage();
      await open(mPage, target.url);
      const mobileKey = `${storagePrefix}/screens/${target.role}-mobile.jpg`;
      await putObject(mobileKey, await screenshot(mPage, MAX_SHOT_HEIGHT.mobile), "image/jpeg");
      await mPage.close();

      pages.push({ ...extracted, role: target.role, url: target.url, screenshots: { desktop: desktopKey, mobile: mobileKey } });
      log(`captured ${target.role}`, { sections: extracted.sections.length, ms: Date.now() - started });
    }

    return { sourceUrl, capturedAt: new Date().toISOString(), pages };
  } finally {
    await browser?.close();
  }
};
