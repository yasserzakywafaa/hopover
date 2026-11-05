import {
  Pixels,
  blockSsim,
  combineScore,
  deltaE,
  edgeSimilarity,
  findPlaceholders,
  firstFamily,
  handleFamily,
  histogramIntersection,
  pageVisualScore,
  paletteHistogram,
} from "../src/services/pipeline/checker/fidelity";
import { CapturedPage, CapturedSection } from "../src/services/pipeline/designer/types";
import { StorefrontFacts, buildChecks } from "../src/services/pipeline/checker/storefront";

import assert from "node:assert/strict";
import { test } from "node:test";

/** w×h image from a colour function. */
const image = (w: number, h: number, color: (x: number, y: number) => [number, number, number]): Pixels => {
  const rgba: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rgba.push(...color(x, y), 255);
  return { width: w, height: h, rgba };
};

test("combine: 60% visual average + 40% checks passed", () => {
  const visual = [{ score: 80 }, { score: 60 }];
  const checks = [{ ok: true }, { ok: true }, { ok: false }, { ok: false }];
  assert.equal(combineScore(visual, checks), Math.round(0.6 * 70 + 0.4 * 50)); // 62
  assert.equal(combineScore(visual, []), 70);
  assert.equal(combineScore([], checks), 50);
  assert.equal(combineScore([], []), 0);
  assert.equal(combineScore([{ score: 100 }], [{ ok: true }]), 100);
});

test("placeholders: Dawn defaults found, real text left alone", () => {
  const page = "Jars of Dust\nButton label\nHandmade pottery\nTalk about your brand\nShare information about your brand with your customers. Describe a product, ...";
  assert.deepEqual(findPlaceholders(page), [
    "Button label",
    "Talk about your brand",
    "Share information about your brand with your customers",
  ]);
  // Short placeholders only count as a whole line.
  assert.deepEqual(findPlaceholders("Our Column of the week\nHeading out to the market"), []);
  assert.deepEqual(findPlaceholders("  IMAGE BANNER  \nTell your brand’s story through images"), [
    "Image banner",
    "Tell your brand's story through images",
  ]);
  assert.deepEqual(findPlaceholders("Shop pottery\nVisit us"), []);
});

test("visual: identical images score 100, different ones much lower", () => {
  const stripes = image(64, 96, (_x, y) => (Math.floor(y / 8) % 2 ? [200, 180, 160] : [40, 40, 40]));
  const flatRed = image(64, 96, () => [220, 30, 30]);
  assert.equal(pageVisualScore(stripes, stripes, 40), 100);
  assert.ok(pageVisualScore(stripes, flatRed, 40) < 30);
  // Same layout in other colours: layout holds, palette drops.
  const recoloured = image(64, 96, (_x, y) => (Math.floor(y / 8) % 2 ? [160, 200, 230] : [10, 60, 20]));
  const score = pageVisualScore(stripes, recoloured, 40);
  assert.ok(score > 50 && score < 100, `recoloured ${score}`);
});

test("visual parts: palette, SSIM and edges are 0–1", () => {
  const a = image(16, 16, (x) => (x < 8 ? [0, 0, 0] : [255, 255, 255]));
  const b = image(16, 16, (_x, y) => (y < 8 ? [0, 0, 0] : [255, 255, 255]));
  assert.equal(histogramIntersection(paletteHistogram(a), paletteHistogram(b)), 1); // same colours, other layout
  const gray = (p: Pixels) => Array.from({ length: p.width * p.height }, (_, i) => p.rgba[i * 4]);
  assert.equal(blockSsim(gray(a), gray(a), 16, 16), 1);
  assert.ok(edgeSimilarity(gray(a), gray(b), 16, 16) < 0.2); // vertical vs horizontal edge
  assert.equal(edgeSimilarity(gray(a), gray(a), 16, 16), 1);
});

test("colours and fonts helpers", () => {
  assert.ok(deltaE("rgb(227, 224, 216)", "#e3e0d8") < 0.01);
  assert.ok(deltaE("rgb(255, 255, 255)", "rgb(227, 224, 216)") > 6);
  assert.equal(deltaE("rgba(0, 0, 0, 0)", "#ffffff"), Infinity);
  assert.equal(firstFamily('"EB Garamond", serif'), handleFamily("eb_garamond_n6"));
  assert.equal(firstFamily("Assistant, sans-serif"), "assistant");
});

const section = (over: Partial<CapturedSection>): CapturedSection => ({
  index: 0, top: 0, height: 500, background: "rgb(255, 255, 255)", headings: [], paragraphs: [], buttons: [], images: [],
  hasEmailForm: false, hasAccordion: false, productLinks: 0, hasVideo: false, textAlign: "left", columns: 1, kind: "rich_text", ...over,
});

const home: CapturedPage = {
  role: "home",
  url: "https://example.com/",
  title: "Example",
  colors: {
    background: "rgb(227, 224, 216)", text: "rgb(0,0,0)", heading: "rgb(0,0,0)", link: "rgb(0,0,0)",
    headerBackground: "rgb(227, 224, 216)", headerText: "rgb(0,0,0)", footerBackground: "rgb(0,0,0)", footerText: "rgb(255,255,255)",
  },
  fonts: { heading: { family: "adobe-garamond-pro", weight: 600 }, body: { family: "Roboto Condensed", weight: 300 } },
  header: { logoUrl: "https://img/logo.png", logoPosition: "left", navPosition: "right", sticky: false, heightPx: 90 },
  footer: { text: "", links: [], socialLinks: [] },
  sections: [
    section({ kind: "image_banner", hasBackgroundMedia: true, buttons: [{ label: "SHOP NOW", href: "/shop" }, { label: "Facebook0", href: "x" }] }),
    section({ kind: "product_grid", productLinks: 4 }),
  ],
  usesAdobeFonts: true,
  screenshots: { desktop: "", mobile: "" },
};

const facts = (over: Partial<StorefrontFacts>): StorefrontFacts => ({
  text: "",
  hasLogoImage: true,
  headerTitle: "",
  bodyBackground: "rgb(227, 224, 216)",
  fontVars: { heading: '"EB Garamond", serif', body: '"Roboto Condensed", sans-serif' },
  computedFonts: { heading: "", body: "" },
  menuLabels: ["Home", "Shop", "About"],
  firstSection: { id: "shopify-section-template--1__image_banner", banner: true, hasImage: true },
  productCards: 4,
  buttonLabels: ["Shop now"],
  ...over,
});

const nav = { navigation: { header: [{ label: "Home", url: "/" }, { label: "Shop", url: "/shop" }, { label: "About", url: "/about" }], footer: [] } };

test("checks: a faithful storefront passes everything", () => {
  const checks = buildChecks({ facts: { home: facts({}) }, design: [home], snapshot: nav });
  assert.deepEqual(checks.map((c) => c.key), ["logo", "colors", "fonts", "menu", "hero", "placeholders", "products", "buttons"]);
  assert.ok(checks.every((c) => c.ok), JSON.stringify(checks.filter((c) => !c.ok)));
});

test("checks: an untouched Dawn storefront fails", () => {
  const dawn = facts({
    text: "My Store\nImage banner\nButton label",
    hasLogoImage: false,
    headerTitle: "My Store",
    bodyBackground: "rgb(255, 255, 255)",
    fontVars: { heading: "Assistant, sans-serif", body: "Assistant, sans-serif" },
    menuLabels: ["Home", "Catalog", "Contact"],
    firstSection: { id: "shopify-section-template--1__rich_text", banner: false, hasImage: false },
    productCards: 0,
    buttonLabels: ["Button label"],
  });
  const checks = buildChecks({ facts: { home: dawn }, design: [home], snapshot: nav });
  assert.ok(checks.every((c) => !c.ok), JSON.stringify(checks.filter((c) => c.ok)));
  assert.match(checks.find((c) => c.key === "placeholders")!.detail, /Button label/);
});

test("checks: hero and products are left out when the source has none", () => {
  const plain = { ...home, sections: [section({ kind: "rich_text" })] };
  const keys = buildChecks({ facts: { home: facts({}) }, design: [plain], snapshot: nav }).map((c) => c.key);
  assert.equal(keys.includes("hero"), false);
  assert.equal(keys.includes("products"), false);
  assert.equal(keys.includes("buttons"), false);
});

test("withTimeout passes a fast result through and rejects a hung one by name", async () => {
  const { withTimeout } = await import("../src/services/pipeline/checker/afterScreens");
  assert.equal(await withTimeout(Promise.resolve("ok"), 1000, "fast"), "ok");
  await assert.rejects(withTimeout(new Promise(() => undefined), 20, "shopify home (desktop)"), /shopify home \(desktop\) timed out/);
  await assert.rejects(withTimeout(Promise.reject(new Error("boom")), 1000, "x"), /boom/);
});
